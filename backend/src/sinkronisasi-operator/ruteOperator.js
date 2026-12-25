import { Router } from 'express';
import { z } from 'zod';
import { jalankanKueri, jalankanTransaksi } from '../pengaturan/basisData.js';
import { wajibMasuk, wajibPeran } from '../pengaturan/otorisasi.js';
import { hitungDanSimpanPrediksiBatch } from '../prediksi/mesinPrediksi.js';

const ruteOperator = Router();
ruteOperator.use(wajibMasuk, wajibPeran('operator', 'admin'));

const PETA_FAKTOR_DAYA_TETAS = {
  baik: 1.0,
  sedang: 0.85,
  kurang: 0.6,
};

ruteOperator.get('/home', async (_permintaan, tanggapan) => {
  const tanggalHariIni = new Date().toISOString().slice(0, 10);

  const [antreanPanen, daftarRuang, daftarKotakAktif, daftarKalibrasi, daftarSubstrat] =
    await Promise.all([
      jalankanKueri(
        `SELECT batch.id, batch.batch_code, kotak.code AS kode_kotak, ruang.name AS nama_ruang,
                prediksi.predicted_harvest_date, prediksi.predicted_weight_kg,
                prediksi.weight_low_kg, prediksi.weight_high_kg, prediksi.data_quality_flag
         FROM batches batch
         LEFT JOIN boxes kotak ON kotak.id = batch.box_id
         LEFT JOIN rooms ruang ON ruang.id = kotak.room_id
         LEFT JOIN LATERAL (
           SELECT * FROM batch_predictions catatan
           WHERE catatan.batch_id = batch.id ORDER BY catatan.as_of_date DESC LIMIT 1
         ) prediksi ON TRUE
         WHERE batch.status = 'siap_panen'
            OR (batch.status = 'aktif' AND prediksi.predicted_harvest_date <= $1)
         ORDER BY prediksi.predicted_harvest_date ASC NULLS LAST`,
        [tanggalHariIni]
      ),
      jalankanKueri(
        `SELECT ruang.id, ruang.name, ruang.room_type, suhu.temp_avg_c, suhu.source
         FROM rooms ruang
         LEFT JOIN room_climate_logs suhu ON suhu.room_id = ruang.id AND suhu.log_date = $1
         ORDER BY ruang.room_type ASC, ruang.name ASC`,
        [tanggalHariIni]
      ),
      jalankanKueri(
        `SELECT batch.id AS id_batch, batch.batch_code, batch.egg_date, batch.status,
                kotak.id AS id_kotak, kotak.code AS kode_kotak, kotak.qr_code,
                ruang.name AS nama_ruang,
                (SELECT pakan.substrate_id FROM feeding_logs pakan WHERE pakan.batch_id = batch.id ORDER BY pakan.fed_at DESC LIMIT 1) AS id_substrat_terakhir,
                (SELECT COALESCE(SUM(pakan.est_weight_kg), 0)::numeric FROM feeding_logs pakan WHERE pakan.batch_id = batch.id) AS total_pakan_kilogram
         FROM batches batch
         JOIN boxes kotak ON kotak.id = batch.box_id
         JOIN rooms ruang ON ruang.id = kotak.room_id
         WHERE batch.status IN ('aktif', 'siap_panen')
         ORDER BY ruang.name ASC, kotak.code ASC`
      ),
      jalankanKueri(
        `SELECT DISTINCT ON (substrate_id, unit_name)
                id, substrate_id, unit_name, kg_per_unit, effective_from
         FROM container_calibrations
         ORDER BY substrate_id, unit_name, effective_from DESC, created_at DESC`
      ),
      jalankanKueri(`SELECT id, code, name FROM substrates WHERE is_active = TRUE ORDER BY code ASC`),
    ]);

  tanggapan.json({
    tanggal: tanggalHariIni,
    antreanPanen: antreanPanen.rows,
    daftarRuang: daftarRuang.rows,
    daftarKotakAktif: daftarKotakAktif.rows,
    daftarKalibrasi: daftarKalibrasi.rows,
    daftarSubstrat: daftarSubstrat.rows,
  });
});

ruteOperator.get('/boxes/:kodeAtauQr', async (permintaan, tanggapan) => {
  const kataKunci = permintaan.params.kodeAtauQr;
  const hasil = await jalankanKueri(
    `SELECT kotak.id, kotak.code, kotak.qr_code, kotak.status AS status_kotak,
            ruang.name AS nama_ruang,
            batch.id AS id_batch, batch.batch_code, batch.status AS status_batch, batch.egg_date
     FROM boxes kotak
     JOIN rooms ruang ON ruang.id = kotak.room_id
     LEFT JOIN batches batch ON batch.box_id = kotak.id AND batch.status IN ('aktif', 'siap_panen')
     WHERE kotak.qr_code = $1 OR kotak.code = $1
     LIMIT 1`,
    [kataKunci]
  );
  if (!hasil.rows[0]) {
    return tanggapan.status(404).json({ error: 'Kotak tidak ditemukan.' });
  }
  return tanggapan.json(hasil.rows[0]);
});

const skemaSinkronisasi = z.object({
  catatanPakan: z
    .array(
      z.object({
        idUnikPerangkat: z.string().uuid(),
        idBatch: z.string().uuid(),
        idSubstrat: z.string().uuid(),
        namaWadah: z.enum(['scoop', 'ember']),
        jumlahWadah: z.number().positive(),
        waktuPemberian: z.string().datetime().optional(),
      })
    )
    .default([]),
  catatanSuhu: z
    .array(
      z.object({
        idRuang: z.string().uuid(),
        tanggalCatatan: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        suhuRataRataCelsius: z.number().min(0).max(60),
        kelembapanPersen: z.number().min(0).max(100).nullable().optional(),
      })
    )
    .default([]),
});

ruteOperator.post('/sync', async (permintaan, tanggapan) => {
  const data = skemaSinkronisasi.parse(permintaan.body);
  const kumpulanBatchTerdampak = new Set();

  const ringkasan = await jalankanTransaksi(async (klienBasisData) => {
    let jumlahPakanMasuk = 0;
    let jumlahPakanDuplikat = 0;
    let jumlahSuhuDisimpan = 0;

    for (const pakan of data.catatanPakan) {
      const hasilKalibrasi = await klienBasisData.query(
        `SELECT kg_per_unit FROM container_calibrations
         WHERE substrate_id = $1 AND unit_name = $2
         ORDER BY effective_from DESC, created_at DESC LIMIT 1`,
        [pakan.idSubstrat, pakan.namaWadah]
      );
      if (!hasilKalibrasi.rows[0]) {
        throw Object.assign(
          new Error('Kalibrasi wadah belum tersedia untuk substrat tersebut.'),
          { status: 400 }
        );
      }

      const kilogramPerWadah = Number(hasilKalibrasi.rows[0].kg_per_unit);
      const perkiraanKilogram = Number((kilogramPerWadah * pakan.jumlahWadah).toFixed(2));

      const hasilSimpan = await klienBasisData.query(
        `INSERT INTO feeding_logs (
           client_uuid, batch_id, substrate_id, container_unit, container_count,
           kg_per_unit_snapshot, est_weight_kg, fed_at, created_by
         )
         VALUES ($1,$2,$3,$4,$5,$6,$7,COALESCE($8::timestamptz, NOW()),$9)
         ON CONFLICT (client_uuid) DO NOTHING
         RETURNING id`,
        [
          pakan.idUnikPerangkat,
          pakan.idBatch,
          pakan.idSubstrat,
          pakan.namaWadah,
          pakan.jumlahWadah,
          kilogramPerWadah,
          perkiraanKilogram,
          pakan.waktuPemberian ?? null,
          permintaan.pengguna.idPengguna,
        ]
      );

      if (hasilSimpan.rowCount > 0) {
        jumlahPakanMasuk++;
        kumpulanBatchTerdampak.add(pakan.idBatch);
      } else {
        jumlahPakanDuplikat++;
      }
    }

    for (const suhu of data.catatanSuhu) {
      await klienBasisData.query(
        `INSERT INTO room_climate_logs (room_id, log_date, temp_avg_c, rh_avg_pct, source, recorded_by)
         VALUES ($1,$2,$3,$4,'manual',$5)
         ON CONFLICT (room_id, log_date) DO UPDATE SET
           temp_avg_c = EXCLUDED.temp_avg_c,
           rh_avg_pct = EXCLUDED.rh_avg_pct,
           source = 'manual',
           recorded_by = EXCLUDED.recorded_by`,
        [
          suhu.idRuang,
          suhu.tanggalCatatan,
          suhu.suhuRataRataCelsius,
          suhu.kelembapanPersen ?? null,
          permintaan.pengguna.idPengguna,
        ]
      );
      jumlahSuhuDisimpan++;
    }

    return { jumlahPakanMasuk, jumlahPakanDuplikat, jumlahSuhuDisimpan };
  });

  for (const idBatch of kumpulanBatchTerdampak) {
    await hitungDanSimpanPrediksiBatch(idBatch);
  }

  return tanggapan.json({ berhasil: true, ringkasan });
});

ruteOperator.post('/batches/:id/hatch-check', async (permintaan, tanggapan) => {
  const skema = z.object({ kualitasTetas: z.enum(['baik', 'sedang', 'kurang']) });
  const { kualitasTetas } = skema.parse(permintaan.body);
  const faktorTetas = PETA_FAKTOR_DAYA_TETAS[kualitasTetas];

  const hasil = await jalankanKueri(
    `UPDATE batches SET hatch_quality = $1, hatch_factor = $2 WHERE id = $3
     RETURNING id, batch_code, hatch_quality, hatch_factor`,
    [kualitasTetas, faktorTetas, permintaan.params.id]
  );
  if (!hasil.rows[0]) {
    return tanggapan.status(404).json({ error: 'Batch tidak ditemukan.' });
  }
  await hitungDanSimpanPrediksiBatch(permintaan.params.id);
  return tanggapan.json(hasil.rows[0]);
});

const skemaPanen = z.object({
  beratPanenKilogram: z.number().min(0),
  kualitasPanen: z.enum(['normal', 'kurang', 'gagal']),
  tanggalPanen: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

ruteOperator.post('/batches/:id/harvest', async (permintaan, tanggapan) => {
  const data = skemaPanen.parse(permintaan.body);
  const tanggalPanen = data.tanggalPanen ?? new Date().toISOString().slice(0, 10);

  const hasilPanen = await jalankanTransaksi(async (klienBasisData) => {
    const hasilPrediksi = await klienBasisData.query(
      `SELECT predicted_weight_kg FROM batch_predictions
       WHERE batch_id = $1 ORDER BY as_of_date DESC LIMIT 1`,
      [permintaan.params.id]
    );
    const beratPrediksi = hasilPrediksi.rows[0]
      ? Number(hasilPrediksi.rows[0].predicted_weight_kg)
      : null;

    const hasilPengaturan = await klienBasisData.query(
      `SELECT value_json FROM system_settings WHERE key = 'prediction_config'`
    );
    const batasPenyimpangan = Number(
      hasilPengaturan.rows[0]?.value_json?.harvest_anomaly_pct_threshold ?? 0.3
    );

    const persentaseSelisih =
      beratPrediksi && beratPrediksi > 0
        ? Math.abs(data.beratPanenKilogram - beratPrediksi) / beratPrediksi
        : 0;
    const adalahAnomali =
      data.kualitasPanen === 'gagal' ||
      (beratPrediksi !== null && persentaseSelisih > batasPenyimpangan);
    const statusBerikutnya = data.kualitasPanen === 'gagal' ? 'gagal' : 'panen';

    const hasilUbah = await klienBasisData.query(
      `UPDATE batches
       SET harvest_date = $1,
           harvest_weight_kg = $2,
           harvest_quality = $3,
           status = $4,
           is_anomaly = $5,
           exclude_from_training = $5
       WHERE id = $6
       RETURNING *`,
      [
        tanggalPanen,
        data.beratPanenKilogram,
        data.kualitasPanen,
        statusBerikutnya,
        adalahAnomali,
        permintaan.params.id,
      ]
    );
    if (!hasilUbah.rows[0]) {
      throw Object.assign(new Error('Batch tidak ditemukan.'), { status: 404 });
    }

    if (hasilUbah.rows[0].box_id) {
      await klienBasisData.query(`UPDATE boxes SET status = 'kosong' WHERE id = $1`, [
        hasilUbah.rows[0].box_id,
      ]);
    }

    if (adalahAnomali) {
      await klienBasisData.query(
        `INSERT INTO anomalies (ref_type, ref_id, anomaly_type, message)
         VALUES ('batch', $1, 'selisih_panen', $2)`,
        [
          hasilUbah.rows[0].id,
          `Batch ${hasilUbah.rows[0].batch_code}: panen aktual ${data.beratPanenKilogram} kg (${data.kualitasPanen}) dibanding prediksi ${beratPrediksi ?? '-'} kg`,
        ]
      );
    }

    return { batch: hasilUbah.rows[0], adalahAnomali };
  });

  return tanggapan.json(hasilPanen);
});

export default ruteOperator;
