import { Router } from 'express';
import { z } from 'zod';
import { jalankanKueri, jalankanTransaksi } from '../pengaturan/basisData.js';
import { wajibMasuk, wajibPeran } from '../pengaturan/otorisasi.js';
import { hitungDanSimpanPrediksiBatch } from '../prediksi/mesinPrediksi.js';

const ruteBatch = Router();
ruteBatch.use(wajibMasuk, wajibPeran('admin'));

ruteBatch.get('/dashboard', async (_permintaan, tanggapan) => {
  const tanggalHariIni = new Date().toISOString().slice(0, 10);
  const [hitunganBatch, daftarAnomaliTerbuka, modelAktif, rekonsiliasiTerakhir] =
    await Promise.all([
      jalankanKueri(
        `SELECT
           COUNT(*) FILTER (WHERE status IN ('inkubasi', 'aktif', 'siap_panen'))::int AS batch_aktif,
           COUNT(*) FILTER (WHERE status = 'siap_panen')::int AS siap_panen,
           COUNT(*) FILTER (WHERE harvest_date = $1)::int AS panen_hari_ini
         FROM batches`,
        [tanggalHariIni]
      ),
      jalankanKueri(
        `SELECT * FROM anomalies WHERE status = 'open' ORDER BY created_at DESC LIMIT 10`
      ),
      jalankanKueri(
        `SELECT * FROM model_versions WHERE is_active = TRUE ORDER BY trained_at DESC LIMIT 1`
      ),
      jalankanKueri(`SELECT * FROM daily_reconciliations ORDER BY log_date DESC LIMIT 1`),
    ]);

  tanggapan.json({
    statistik: hitunganBatch.rows[0],
    anomaliTerbuka: daftarAnomaliTerbuka.rows,
    modelAktif: modelAktif.rows[0] ?? null,
    rekonsiliasiTerakhir: rekonsiliasiTerakhir.rows[0] ?? null,
  });
});

ruteBatch.get('/batches', async (_permintaan, tanggapan) => {
  const hasil = await jalankanKueri(
    `SELECT batch.*,
            kotak.code AS kode_kotak,
            ruang_tetas.name AS nama_ruang_tetas,
            prediksi.predicted_harvest_date,
            prediksi.date_margin_days,
            prediksi.predicted_weight_kg,
            prediksi.weight_low_kg,
            prediksi.weight_high_kg,
            prediksi.data_quality_flag
     FROM batches batch
     JOIN rooms ruang_tetas ON ruang_tetas.id = batch.hatchery_room_id
     LEFT JOIN boxes kotak ON kotak.id = batch.box_id
     LEFT JOIN LATERAL (
       SELECT * FROM batch_predictions catatan
       WHERE catatan.batch_id = batch.id
       ORDER BY catatan.as_of_date DESC
       LIMIT 1
     ) prediksi ON TRUE
     ORDER BY batch.egg_date DESC, batch.created_at DESC
     LIMIT 100`
  );
  tanggapan.json(hasil.rows);
});

const skemaTambahBatch = z.object({
  kodeBatch: z.string().min(2),
  idRuangTetas: z.string().uuid(),
  tanggalTebarTelur: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  beratTelurGram: z.number().positive(),
  catatan: z.string().optional(),
});

ruteBatch.post('/batches', async (permintaan, tanggapan) => {
  const data = skemaTambahBatch.parse(permintaan.body);
  const hasil = await jalankanKueri(
    `INSERT INTO batches (batch_code, hatchery_room_id, egg_date, egg_weight_g, notes, created_by)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING *`,
    [
      data.kodeBatch.trim().toUpperCase(),
      data.idRuangTetas,
      data.tanggalTebarTelur,
      data.beratTelurGram,
      data.catatan ?? null,
      permintaan.pengguna.idPengguna,
    ]
  );
  const prediksi = await hitungDanSimpanPrediksiBatch(hasil.rows[0].id);
  tanggapan.status(201).json({ batch: hasil.rows[0], prediksi });
});

const skemaPindahKotak = z.object({
  idKotak: z.string().uuid(),
  tanggalMenetas: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  kualitasTetas: z.enum(['baik', 'sedang', 'kurang']).default('baik'),
});

ruteBatch.post('/batches/:id/transfer', async (permintaan, tanggapan) => {
  const data = skemaPindahKotak.parse(permintaan.body);
  const petaFaktorTetas = { baik: 1.0, sedang: 0.85, kurang: 0.6 };

  const batchDiperbarui = await jalankanTransaksi(async (klienBasisData) => {
    const cekKotak = await klienBasisData.query(`SELECT status FROM boxes WHERE id = $1`, [
      data.idKotak,
    ]);
    if (!cekKotak.rows[0]) {
      throw Object.assign(new Error('Kotak pembesaran tidak ditemukan.'), { status: 404 });
    }
    if (cekKotak.rows[0].status === 'aktif') {
      throw Object.assign(new Error('Kotak sedang digunakan oleh batch aktif lain.'), {
        status: 409,
      });
    }

    const hasilUbah = await klienBasisData.query(
      `UPDATE batches
       SET box_id = $1,
           hatch_date = $2,
           hatch_quality = $3,
           hatch_factor = $4,
           status = 'aktif'
       WHERE id = $5
       RETURNING *`,
      [
        data.idKotak,
        data.tanggalMenetas,
        data.kualitasTetas,
        petaFaktorTetas[data.kualitasTetas],
        permintaan.params.id,
      ]
    );
    if (!hasilUbah.rows[0]) {
      throw Object.assign(new Error('Batch tidak ditemukan.'), { status: 404 });
    }

    await klienBasisData.query(`UPDATE boxes SET status = 'aktif' WHERE id = $1`, [data.idKotak]);
    return hasilUbah.rows[0];
  });

  const prediksi = await hitungDanSimpanPrediksiBatch(batchDiperbarui.id);
  tanggapan.json({ batch: batchDiperbarui, prediksi });
});

export default ruteBatch;
