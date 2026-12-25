import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { kumpulanKoneksi, jalankanTransaksi } from '../src/pengaturan/basisData.js';
import { tambahHariTanggal } from '../src/prediksi/perhitunganDerajatHari.js';
import { hitungUlangSemuaPrediksiAktif } from '../src/prediksi/mesinPrediksi.js';

const PARAMETER_MODEL_AWAL = {
  // Parameter awal literatur (wajib dikalibrasi ulang dari data historis kandang)
  t_base_hatch: 12.0,
  t_opt_hatch: 30.0,
  gdd_hatch_target: 65.0,
  t_base_grow: 12.0,
  t_opt_grow: 29.0,
  gdd_grow_target: 205.0, // target panen maggot basah sebelum prepupa
  default_daily_dd_grow: 16.0,
  max_kg_per_g_egg: 2.2,
  max_kg_per_m2: 18.0,
  hist_mae_date_days: 2.0,
  hist_p80_abs_pct_err: 0.2,
  feeding_curve_kg_per_g_egg: {
    5: 0.08,
    6: 0.12,
    7: 0.18,
    8: 0.25,
    9: 0.30,
    10: 0.32,
    11: 0.32,
    12: 0.28,
    13: 0.22,
    14: 0.15,
    15: 0.10,
  },
};

async function isiDataAwal() {
  const hariIni = new Date().toISOString().slice(0, 10);

  await jalankanTransaksi(async (klien) => {
    await klien.query(
      `INSERT INTO system_settings (key, value_json)
       VALUES ('prediction_config', $1::jsonb)
       ON CONFLICT (key) DO NOTHING`,
      [
        JSON.stringify({
          promotion_mode: 'manual',
          auto_promote_min_val_batches: 30,
          auto_promote_min_mape_gain_pct: 1.0,
          reconciliation_tolerance_min: 0.85,
          reconciliation_tolerance_max: 1.15,
          harvest_anomaly_pct_threshold: 0.3,
        }),
      ]
    );

    const daftarPengguna = [
      ['admin', 'admin123', 'Sari (Admin Produksi)', 'admin'],
      ['manajer', 'manajer123', 'Joko (Manajer)', 'manajer'],
      ['operator', 'operator123', 'Budi (Operator Kandang)', 'operator'],
    ];
    let idAdmin = null;
    let idOperator = null;
    for (const [namaPengguna, sandi, namaLengkap, peran] of daftarPengguna) {
      const sandiTerenkripsi = await bcrypt.hash(sandi, 10);
      const hasil = await klien.query(
        `INSERT INTO users (username, password_hash, full_name, role)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (username) DO UPDATE SET full_name = EXCLUDED.full_name
         RETURNING id, role`,
        [namaPengguna, sandiTerenkripsi, namaLengkap, peran]
      );
      if (hasil.rows[0].role === 'admin') idAdmin = hasil.rows[0].id;
      if (hasil.rows[0].role === 'operator') idOperator = hasil.rows[0].id;
    }

    const daftarRuang = [
      ['Ruang Tetas', 'hatchery', 12.0, 29.0, 'Inkubasi telur BSF'],
      ['Ruang A', 'growout', 30.0, 28.5, 'Gedung Utara'],
      ['Ruang B', 'growout', 20.0, 28.0, 'Gedung Selatan'],
    ];
    const petaIdRuang = {};
    for (const [nama, jenis, luas, suhuCadangan, catatan] of daftarRuang) {
      const hasil = await klien.query(
        `INSERT INTO rooms (name, room_type, area_m2, temp_fallback_c, notes)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (name) DO UPDATE SET temp_fallback_c = EXCLUDED.temp_fallback_c
         RETURNING id`,
        [nama, jenis, luas, suhuCadangan, catatan]
      );
      petaIdRuang[nama] = hasil.rows[0].id;
    }

    const petaIdKotak = {};
    for (const [namaRuang, awalan, jumlah] of [
      ['Ruang A', 'A', 6],
      ['Ruang B', 'B', 4],
    ]) {
      for (let nomor = 1; nomor <= jumlah; nomor++) {
        const kode = `${awalan}-${String(nomor).padStart(2, '0')}`;
        const hasil = await klien.query(
          `INSERT INTO boxes (room_id, code, qr_code, area_m2)
           VALUES ($1, $2, $3, 0.5)
           ON CONFLICT (code) DO UPDATE SET area_m2 = EXCLUDED.area_m2
           RETURNING id`,
          [petaIdRuang[namaRuang], kode, `MAGGOT-BOX-${kode}`]
        );
        petaIdKotak[kode] = hasil.rows[0].id;
      }
    }

    const daftarSubstrat = [
      ['sisa_makanan', 'Sisa Makanan / Katering', 0.25, 0.45],
      ['sayur_buah', 'Sayur & Buah Pasar', 0.14, 0.40],
      ['ampas_industri', 'Ampas Industri (Tahu/Kopi/Roti)', 0.28, 0.50],
      ['campuran', 'Campuran Umum', 0.20, 0.42],
    ];
    const petaIdSubstrat = {};
    for (const [kode, nama, bahanKering, konversi] of daftarSubstrat) {
      const hasil = await klien.query(
        `INSERT INTO substrates (code, name, dm_ratio, eta_base, eta_current)
         VALUES ($1, $2, $3, $4, $4)
         ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name
         RETURNING id`,
        [kode, nama, bahanKering, konversi]
      );
      petaIdSubstrat[kode] = hasil.rows[0].id;
    }

    const jumlahKalibrasi = await klien.query(
      'SELECT COUNT(*)::int AS jumlah FROM container_calibrations'
    );
    if (jumlahKalibrasi.rows[0].jumlah === 0) {
      const daftarKalibrasi = [
        ['sisa_makanan', 'scoop', 1.2],
        ['sisa_makanan', 'ember', 8.5],
        ['sayur_buah', 'scoop', 1.0],
        ['sayur_buah', 'ember', 7.0],
        ['ampas_industri', 'scoop', 1.1],
        ['ampas_industri', 'ember', 8.0],
        ['campuran', 'scoop', 1.15],
        ['campuran', 'ember', 7.8],
      ];
      for (const [kodeSubstrat, namaWadah, kilogramPerWadah] of daftarKalibrasi) {
        await klien.query(
          `INSERT INTO container_calibrations (substrate_id, unit_name, kg_per_unit, created_by)
           VALUES ($1, $2, $3, $4)`,
          [petaIdSubstrat[kodeSubstrat], namaWadah, kilogramPerWadah, idAdmin]
        );
      }
    }

    await klien.query(
      `INSERT INTO model_versions (version, stage, params_json, is_active, is_shadow)
       VALUES ('v1.0.0-mekanistik', 'mechanistic', $1::jsonb, TRUE, FALSE)
       ON CONFLICT (version) DO NOTHING`,
      [JSON.stringify(PARAMETER_MODEL_AWAL)]
    );

    // Contoh data operasional awal agar tabel web langsung terisi untuk demonstrasi
    const jumlahBatch = await klien.query('SELECT COUNT(*)::int AS jumlah FROM batches');
    if (jumlahBatch.rows[0].jumlah === 0) {
      // Catatan suhu 14 hari terakhir
      for (let mundur = 14; mundur >= 0; mundur--) {
        const tanggal = tambahHariTanggal(hariIni, -mundur);
        await klien.query(
          `INSERT INTO room_climate_logs (room_id, log_date, temp_avg_c, source, recorded_by)
           VALUES ($1,$2,29.0,'manual',$3), ($4,$2,28.5,'manual',$3), ($5,$2,28.0,'manual',$3)
           ON CONFLICT (room_id, log_date) DO NOTHING`,
          [
            petaIdRuang['Ruang Tetas'],
            tanggal,
            idOperator,
            petaIdRuang['Ruang A'],
            petaIdRuang['Ruang B'],
          ]
        );
      }

      const contohBatch = [
        ['BCH-001', 'A-01', -14, -10, 5.0, 'baik', 1.0, 'aktif'],
        ['BCH-002', 'A-02', -12, -8, 5.0, 'baik', 1.0, 'aktif'],
        ['BCH-003', 'B-01', -10, -6, 4.5, 'sedang', 0.85, 'aktif'],
        ['BCH-004', null, -2, null, 5.0, null, 1.0, 'inkubasi'],
      ];

      for (const [
        kodeBatch,
        kodeKotak,
        geserTebar,
        geserTetas,
        beratTelur,
        kualitasTetas,
        faktorTetas,
        status,
      ] of contohBatch) {
        const hasilBatch = await klien.query(
          `INSERT INTO batches (
             batch_code, hatchery_room_id, box_id, egg_date, egg_weight_g,
             hatch_date, hatch_quality, hatch_factor, status, created_by
           )
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
           RETURNING id`,
          [
            kodeBatch,
            petaIdRuang['Ruang Tetas'],
            kodeKotak ? petaIdKotak[kodeKotak] : null,
            tambahHariTanggal(hariIni, geserTebar),
            beratTelur,
            geserTetas !== null ? tambahHariTanggal(hariIni, geserTetas) : null,
            kualitasTetas,
            faktorTetas,
            status,
            idAdmin,
          ]
        );

        if (kodeKotak) {
          await klien.query(`UPDATE boxes SET status = 'aktif' WHERE id = $1`, [
            petaIdKotak[kodeKotak],
          ]);
          await klien.query(
            `INSERT INTO feeding_logs (
               client_uuid, batch_id, substrate_id, container_unit, container_count,
               kg_per_unit_snapshot, est_weight_kg, fed_at, created_by
             )
             VALUES ($1,$2,$3,'ember',6,8.5,51.0,NOW(),$4)`,
            [
              crypto.randomUUID(),
              hasilBatch.rows[0].id,
              petaIdSubstrat.sisa_makanan,
              idOperator,
            ]
          );
        }
      }

      // Contoh limbah masuk harian
      await klien.query(
        `INSERT INTO inbound_waste_logs (log_date, substrate_id, supplier_name, weight_kg, created_by)
         VALUES
           ($1, $2, 'Katering Nusantara', 120.5, $4),
           ($1, $3, 'Pasar Induk', 85.0, $4)`,
        [hariIni, petaIdSubstrat.sisa_makanan, petaIdSubstrat.sayur_buah, idAdmin]
      );
    }
  });

  // Hitung prediksi awal untuk semua batch aktif
  await hitungUlangSemuaPrediksiAktif(hariIni);
}

isiDataAwal()
  .then(() => console.log('Pengisian data awal selesai.'))
  .catch((kesalahan) => {
    console.error('Pengisian data awal gagal:', kesalahan);
    process.exitCode = 1;
  })
  .finally(() => kumpulanKoneksi.end());
