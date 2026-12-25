import { Router } from 'express';
import { z } from 'zod';
import { jalankanKueri, jalankanTransaksi } from '../pengaturan/basisData.js';
import { wajibMasuk, wajibPeran } from '../pengaturan/otorisasi.js';
import { hitungUlangSemuaPrediksiAktif } from './mesinPrediksi.js';

const ruteModelPrediksi = Router();
ruteModelPrediksi.use(wajibMasuk, wajibPeran('admin'));

ruteModelPrediksi.get('/models', async (_permintaan, tanggapan) => {
  const [daftarModel, pengaturan] = await Promise.all([
    jalankanKueri(`SELECT * FROM model_versions ORDER BY is_active DESC, trained_at DESC`),
    jalankanKueri(`SELECT value_json FROM system_settings WHERE key = 'prediction_config'`),
  ]);
  tanggapan.json({
    models: daftarModel.rows,
    config: pengaturan.rows[0]?.value_json ?? { promotion_mode: 'manual' },
  });
});

ruteModelPrediksi.patch('/models/config', async (permintaan, tanggapan) => {
  const skema = z.object({ modePromosi: z.enum(['manual', 'auto']) });
  const { modePromosi } = skema.parse(permintaan.body);

  const hasil = await jalankanKueri(
    `UPDATE system_settings
     SET value_json = jsonb_set(value_json, '{promotion_mode}', to_jsonb($1::text)),
         updated_at = NOW()
     WHERE key = 'prediction_config'
     RETURNING value_json`,
    [modePromosi]
  );

  await jalankanKueri(
    `INSERT INTO audit_logs (actor_id, entity_type, entity_id, action, after_json)
     VALUES ($1, 'system_settings', 'prediction_config', 'ubah_mode_promosi', $2::jsonb)`,
    [permintaan.pengguna.idPengguna, JSON.stringify({ promotion_mode: modePromosi })]
  );

  tanggapan.json(hasil.rows[0]?.value_json);
});

ruteModelPrediksi.post('/models/:id/activate', async (permintaan, tanggapan) => {
  const modelDiaktifkan = await jalankanTransaksi(async (klienBasisData) => {
    const cekModel = await klienBasisData.query(`SELECT * FROM model_versions WHERE id = $1`, [
      permintaan.params.id,
    ]);
    if (!cekModel.rows[0]) {
      throw Object.assign(new Error('Versi model tidak ditemukan.'), { status: 404 });
    }
    await klienBasisData.query(`UPDATE model_versions SET is_active = FALSE WHERE is_active = TRUE`);
    const hasilAktif = await klienBasisData.query(
      `UPDATE model_versions SET is_active = TRUE, is_shadow = FALSE WHERE id = $1 RETURNING *`,
      [permintaan.params.id]
    );
    await klienBasisData.query(
      `INSERT INTO audit_logs (actor_id, entity_type, entity_id, action, after_json)
       VALUES ($1, 'model_versions', $2, 'aktifkan_model', $3::jsonb)`,
      [
        permintaan.pengguna.idPengguna,
        permintaan.params.id,
        JSON.stringify({ version: hasilAktif.rows[0].version }),
      ]
    );
    return hasilAktif.rows[0];
  });

  await hitungUlangSemuaPrediksiAktif();
  tanggapan.json(modelDiaktifkan);
});

ruteModelPrediksi.post('/predictions/recompute', async (_permintaan, tanggapan) => {
  const hasil = await hitungUlangSemuaPrediksiAktif();
  tanggapan.json({ jumlahDiperbarui: hasil.length });
});

export default ruteModelPrediksi;
