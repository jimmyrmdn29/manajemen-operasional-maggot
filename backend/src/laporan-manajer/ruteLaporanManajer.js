import { Router } from 'express';
import { jalankanKueri } from '../pengaturan/basisData.js';
import { wajibMasuk, wajibPeran } from '../pengaturan/otorisasi.js';

const ruteLaporanManajer = Router();
ruteLaporanManajer.use(wajibMasuk, wajibPeran('manajer', 'admin'));

ruteLaporanManajer.get('/dashboard', async (_permintaan, tanggapan) => {
  const [ringkasanBulan, ringkasanLimbah, modelAktif] = await Promise.all([
    jalankanKueri(`
      SELECT
        COALESCE(SUM(harvest_weight_kg), 0)::numeric AS total_panen_kilogram,
        COUNT(*)::int AS batch_selesai,
        COALESCE(AVG(harvest_weight_kg), 0)::numeric AS rata_rata_panen_kilogram
      FROM batches
      WHERE harvest_date >= date_trunc('month', CURRENT_DATE)::date
        AND status IN ('panen', 'dikonfirmasi', 'dikoreksi')
    `),
    jalankanKueri(`
      SELECT COALESCE(SUM(weight_kg), 0)::numeric AS total_limbah_masuk_kilogram
      FROM inbound_waste_logs
      WHERE log_date >= date_trunc('month', CURRENT_DATE)::date
    `),
    jalankanKueri(
      `SELECT version, stage, mae_date_days, mape_weight_pct, mae_weight_kg, rmse_weight_kg, trained_at
       FROM model_versions WHERE is_active = TRUE ORDER BY trained_at DESC LIMIT 1`
    ),
  ]);

  tanggapan.json({
    panenBulanIni: ringkasanBulan.rows[0],
    limbahBulanIni: ringkasanLimbah.rows[0],
    modelAktif: modelAktif.rows[0] ?? null,
  });
});

ruteLaporanManajer.get('/forecast', async (permintaan, tanggapan) => {
  const rentangHari = Math.min(30, Math.max(1, Number(permintaan.query.days ?? 7)));
  const hasil = await jalankanKueri(
    `WITH prediksi_terbaru AS (
       SELECT DISTINCT ON (catatan.batch_id)
              catatan.batch_id,
              catatan.predicted_harvest_date,
              catatan.date_margin_days,
              catatan.predicted_weight_kg,
              catatan.weight_low_kg,
              catatan.weight_high_kg,
              catatan.projected_remaining_feed_kg,
              catatan.data_quality_flag,
              batch.batch_code,
              kotak.code AS kode_kotak
       FROM batch_predictions catatan
       JOIN batches batch ON batch.id = catatan.batch_id
       LEFT JOIN boxes kotak ON kotak.id = batch.box_id
       WHERE batch.status IN ('inkubasi', 'aktif', 'siap_panen')
       ORDER BY catatan.batch_id, catatan.as_of_date DESC
     )
     SELECT
       predicted_harvest_date AS tanggal_panen,
       COUNT(*)::int AS jumlah_batch,
       ROUND(SUM(weight_low_kg), 2) AS batas_bawah_kilogram,
       ROUND(SUM(predicted_weight_kg), 2) AS estimasi_tengah_kilogram,
       ROUND(SUM(weight_high_kg), 2) AS batas_atas_kilogram,
       ROUND(SUM(projected_remaining_feed_kg), 2) AS sisa_pakan_kilogram,
       json_agg(json_build_object(
         'kodeBatch', batch_code,
         'kodeKotak', kode_kotak,
         'beratKilogram', predicted_weight_kg,
         'penanda', data_quality_flag
       )) AS daftar_batch
     FROM prediksi_terbaru
     WHERE predicted_harvest_date BETWEEN CURRENT_DATE AND (CURRENT_DATE + ($1 || ' days')::interval)::date
     GROUP BY predicted_harvest_date
     ORDER BY predicted_harvest_date ASC`,
    [rentangHari]
  );

  tanggapan.json({
    rentangHari,
    proyeksiHarian: hasil.rows,
  });
});

ruteLaporanManajer.get('/models/health', async (_permintaan, tanggapan) => {
  const hasil = await jalankanKueri(
    `SELECT version, stage, mae_date_days, mape_weight_pct, mae_weight_kg, rmse_weight_kg,
            n_train_batches, is_active, is_shadow, trained_at
     FROM model_versions
     ORDER BY is_active DESC, trained_at DESC`
  );
  tanggapan.json(hasil.rows);
});

export default ruteLaporanManajer;
