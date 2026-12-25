import { jalankanKueri } from '../pengaturan/basisData.js';

/**
 * Menjalankan rekonsiliasi limbah organik harian:
 * membandingkan limbah aktual terpakai (stok sebelumnya + limbah masuk - sisa stok)
 * terhadap total estimasi takaran wadah yang dicatat operator.
 */
export async function jalankanRekonsiliasiLimbahHarian(tanggalCatatan, sisaStokKilogram = 0) {
  const hasilStokSebelumnya = await jalankanKueri(
    `SELECT total_remaining_stock_kg
     FROM daily_reconciliations
     WHERE log_date < $1
     ORDER BY log_date DESC
     LIMIT 1`,
    [tanggalCatatan]
  );
  const stokSebelumnyaKilogram = Number(
    hasilStokSebelumnya.rows[0]?.total_remaining_stock_kg ?? 0
  );

  const hasilMasuk = await jalankanKueri(
    `SELECT COALESCE(SUM(weight_kg), 0)::numeric AS total
     FROM inbound_waste_logs
     WHERE log_date = $1`,
    [tanggalCatatan]
  );
  const totalLimbahMasukKilogram = Number(hasilMasuk.rows[0].total);

  const hasilPakanOperator = await jalankanKueri(
    `SELECT COALESCE(SUM(est_weight_kg), 0)::numeric AS total
     FROM feeding_logs
     WHERE fed_at::date = $1`,
    [tanggalCatatan]
  );
  const totalEstimasiTakaranKilogram = Number(hasilPakanOperator.rows[0].total);
  const totalAktualTerpakaiKilogram = Math.max(
    0,
    totalLimbahMasukKilogram + stokSebelumnyaKilogram - Number(sisaStokKilogram)
  );

  const rasioSelisih =
    totalEstimasiTakaranKilogram > 0
      ? Number((totalAktualTerpakaiKilogram / totalEstimasiTakaranKilogram).toFixed(3))
      : null;

  const hasilPengaturan = await jalankanKueri(
    `SELECT value_json FROM system_settings WHERE key = 'prediction_config'`
  );
  const pengaturan = hasilPengaturan.rows[0]?.value_json ?? {};
  const batasBawahRasio = Number(pengaturan.reconciliation_tolerance_min ?? 0.85);
  const batasAtasRasio = Number(pengaturan.reconciliation_tolerance_max ?? 1.15);

  const statusRekonsiliasi =
    rasioSelisih !== null && (rasioSelisih < batasBawahRasio || rasioSelisih > batasAtasRasio)
      ? 'warning'
      : 'ok';

  const hasilSimpan = await jalankanKueri(
    `INSERT INTO daily_reconciliations (
       log_date, total_inbound_kg, total_prev_stock_kg, total_remaining_stock_kg,
       total_used_actual_kg, total_scoop_est_kg, bias_ratio, status
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     ON CONFLICT (log_date) DO UPDATE SET
       total_inbound_kg = EXCLUDED.total_inbound_kg,
       total_prev_stock_kg = EXCLUDED.total_prev_stock_kg,
       total_remaining_stock_kg = EXCLUDED.total_remaining_stock_kg,
       total_used_actual_kg = EXCLUDED.total_used_actual_kg,
       total_scoop_est_kg = EXCLUDED.total_scoop_est_kg,
       bias_ratio = EXCLUDED.bias_ratio,
       status = EXCLUDED.status
     RETURNING *`,
    [
      tanggalCatatan,
      totalLimbahMasukKilogram,
      stokSebelumnyaKilogram,
      sisaStokKilogram,
      totalAktualTerpakaiKilogram,
      totalEstimasiTakaranKilogram,
      rasioSelisih,
      statusRekonsiliasi,
    ]
  );

  if (statusRekonsiliasi === 'warning') {
    await jalankanKueri(
      `INSERT INTO anomalies (ref_type, ref_id, anomaly_type, message)
       VALUES ('reconciliation', $1, 'selisih_takaran', $2)`,
      [
        tanggalCatatan,
        `Selisih limbah aktual (${totalAktualTerpakaiKilogram.toFixed(1)} kg) dibanding estimasi takaran (${totalEstimasiTakaranKilogram.toFixed(1)} kg), rasio ${rasioSelisih}`,
      ]
    );
  }

  return hasilSimpan.rows[0];
}
