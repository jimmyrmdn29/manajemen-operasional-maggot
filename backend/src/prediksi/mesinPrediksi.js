import { jalankanKueri } from '../pengaturan/basisData.js';
import {
  daftarTanggalRentang,
  hitungDerajatHariHarian,
  selisihHariTanggal,
  tambahHariTanggal,
} from './perhitunganDerajatHari.js';

function ubahKeTanggalTeks(nilai) {
  if (!nilai) return null;
  if (nilai instanceof Date) return nilai.toISOString().slice(0, 10);
  return String(nilai).slice(0, 10);
}

async function ambilPetaSuhuRuang(idRuang) {
  const hasil = await jalankanKueri(
    `SELECT log_date, temp_avg_c, source FROM room_climate_logs WHERE room_id = $1 ORDER BY log_date ASC`,
    [idRuang]
  );
  const petaSuhu = new Map();
  for (const baris of hasil.rows) {
    petaSuhu.set(ubahKeTanggalTeks(baris.log_date), {
      suhuCelsius: Number(baris.temp_avg_c),
      sumber: baris.source,
    });
  }
  return petaSuhu;
}

function tentukanSuhuHarian(petaSuhu, tanggalTeks, suhuCadanganCelsius) {
  const catatan = petaSuhu.get(tanggalTeks);
  if (catatan) {
    return {
      suhuCelsius: catatan.suhuCelsius,
      memakaiCadangan: catatan.sumber === 'fallback',
    };
  }
  return {
    suhuCelsius: Number(suhuCadanganCelsius),
    memakaiCadangan: true,
  };
}

/**
 * Menghitung prediksi tanggal panen (akumulasi derajat hari dua fase: penetasan dan pembesaran)
 * serta prediksi berat panen (biokonversi bahan kering dengan batas kapasitas biologis)
 * untuk satu batch, lalu menyimpannya sebagai snapshot harian.
 */
export async function hitungDanSimpanPrediksiBatch(idBatch, tanggalAcuan = null) {
  const tanggalHariIni = tanggalAcuan ?? new Date().toISOString().slice(0, 10);

  const hasilModel = await jalankanKueri(
    `SELECT * FROM model_versions WHERE is_active = TRUE ORDER BY trained_at DESC LIMIT 1`
  );
  const modelAktif = hasilModel.rows[0];
  if (!modelAktif) {
    throw new Error('Tidak ada model prediksi aktif di basis data.');
  }
  const parameterModel = modelAktif.params_json;

  const hasilBatch = await jalankanKueri(
    `SELECT batch.*,
            ruang_tetas.temp_fallback_c AS suhu_cadangan_tetas,
            kotak.room_id AS id_ruang_pembesaran,
            kotak.area_m2 AS luas_kotak_meter_persegi,
            ruang_besar.temp_fallback_c AS suhu_cadangan_pembesaran
     FROM batches batch
     JOIN rooms ruang_tetas ON ruang_tetas.id = batch.hatchery_room_id
     LEFT JOIN boxes kotak ON kotak.id = batch.box_id
     LEFT JOIN rooms ruang_besar ON ruang_besar.id = kotak.room_id
     WHERE batch.id = $1`,
    [idBatch]
  );
  const dataBatch = hasilBatch.rows[0];
  if (!dataBatch) return null;

  const tanggalTebarTelur = ubahKeTanggalTeks(dataBatch.egg_date);
  const tanggalMenetas = ubahKeTanggalTeks(dataBatch.hatch_date);
  const penandaKualitasData = new Set();

  // Fase 1: Penetasan telur hingga menetas (atau sampai tanggal acuan)
  const petaSuhuPenetasan = await ambilPetaSuhuRuang(dataBatch.hatchery_room_id);
  const batasAkhirPenetasan = tanggalMenetas ?? tanggalHariIni;
  let akumulasiDerajatHariPenetasan = 0;

  for (const tanggal of daftarTanggalRentang(
    tanggalTebarTelur,
    batasAkhirPenetasan,
    !tanggalMenetas
  )) {
    const hasilSuhu = tentukanSuhuHarian(
      petaSuhuPenetasan,
      tanggal,
      dataBatch.suhu_cadangan_tetas
    );
    if (hasilSuhu.memakaiCadangan) penandaKualitasData.add('suhu_cadangan');
    akumulasiDerajatHariPenetasan += hitungDerajatHariHarian(
      hasilSuhu.suhuCelsius,
      parameterModel.t_base_hatch,
      parameterModel.t_opt_hatch
    );
  }

  // Fase 2: Pembesaran di kotak biopond
  let akumulasiDerajatHariPembesaran = 0;
  if (tanggalMenetas && dataBatch.id_ruang_pembesaran) {
    const petaSuhuPembesaran = await ambilPetaSuhuRuang(dataBatch.id_ruang_pembesaran);
    for (const tanggal of daftarTanggalRentang(tanggalMenetas, tanggalHariIni, true)) {
      const hasilSuhu = tentukanSuhuHarian(
        petaSuhuPembesaran,
        tanggal,
        dataBatch.suhu_cadangan_pembesaran
      );
      if (hasilSuhu.memakaiCadangan) penandaKualitasData.add('suhu_cadangan');
      akumulasiDerajatHariPembesaran += hitungDerajatHariHarian(
        hasilSuhu.suhuCelsius,
        parameterModel.t_base_grow,
        parameterModel.t_opt_grow
      );
    }
  }

  // Perkiraan sisa hari hingga target maggot basah sebelum prepupa
  const rataRataDerajatHariPenetasan = Math.max(
    1,
    hitungDerajatHariHarian(
      dataBatch.suhu_cadangan_tetas,
      parameterModel.t_base_hatch,
      parameterModel.t_opt_hatch
    )
  );
  const rataRataDerajatHariPembesaran = Math.max(
    1,
    Number(parameterModel.default_daily_dd_grow ?? 16)
  );

  const sisaHariPenetasan = tanggalMenetas
    ? 0
    : Math.ceil(
        Math.max(0, parameterModel.gdd_hatch_target - akumulasiDerajatHariPenetasan) /
          rataRataDerajatHariPenetasan
      );
  const sisaDerajatHariPembesaran = tanggalMenetas
    ? Math.max(0, parameterModel.gdd_grow_target - akumulasiDerajatHariPembesaran)
    : parameterModel.gdd_grow_target;
  const sisaHariPembesaran = Math.ceil(
    sisaDerajatHariPembesaran / rataRataDerajatHariPembesaran
  );

  const prediksiTanggalPanen = tambahHariTanggal(
    tanggalHariIni,
    sisaHariPenetasan + sisaHariPembesaran
  );
  const marginKesalahanHari = Math.max(
    1,
    Math.round(Number(parameterModel.hist_mae_date_days ?? 2))
  );

  // Kontribusi pakan yang sudah benar-benar diberikan
  const hasilPakan = await jalankanKueri(
    `SELECT catatan.est_weight_kg, substrat.dm_ratio, substrat.eta_current
     FROM feeding_logs catatan
     JOIN substrates substrat ON substrat.id = catatan.substrate_id
     WHERE catatan.batch_id = $1`,
    [dataBatch.id]
  );

  let totalPakanSaatIniKilogram = 0;
  let perkiraanHasilDariPakanMasuk = 0;
  for (const baris of hasilPakan.rows) {
    const beratPakanKilogram = Number(baris.est_weight_kg);
    totalPakanSaatIniKilogram += beratPakanKilogram;
    perkiraanHasilDariPakanMasuk +=
      beratPakanKilogram * Number(baris.dm_ratio) * Number(baris.eta_current);
  }

  // Proyeksi sisa pakan hingga tanggal prediksi panen
  const hasilRataSubstrat = await jalankanKueri(
    `SELECT COALESCE(AVG(dm_ratio * eta_current), 0.09)::numeric AS rata_konversi
     FROM substrates WHERE is_active = TRUE`
  );
  const rataKonversiCampuran = Number(hasilRataSubstrat.rows[0].rata_konversi);
  const kurvaPakanPerGramTelur = parameterModel.feeding_curve_kg_per_g_egg ?? {};
  const beratTelurGram = Number(dataBatch.egg_weight_g);
  const faktorDayaTetas = Number(dataBatch.hatch_factor ?? 1.0);

  let proyeksiSisaPakanKilogram = 0;
  let proyeksiHasilDariSisaPakan = 0;
  if (prediksiTanggalPanen > tanggalHariIni) {
    for (const tanggal of daftarTanggalRentang(
      tambahHariTanggal(tanggalHariIni, 1),
      prediksiTanggalPanen,
      true
    )) {
      const umurHari = selisihHariTanggal(tanggal, tanggalTebarTelur);
      const pakanPerGramTelur = Number(kurvaPakanPerGramTelur[String(umurHari)] ?? 0);
      const perkiraanPakanHarian = pakanPerGramTelur * beratTelurGram * faktorDayaTetas;
      proyeksiSisaPakanKilogram += perkiraanPakanHarian;
      proyeksiHasilDariSisaPakan += perkiraanPakanHarian * rataKonversiCampuran;
    }
  }

  // Batas kapasitas biologis agar prediksi tidak meledak saat pakan berlebih
  if (dataBatch.hatch_quality === 'kurang') {
    penandaKualitasData.add('daya_tetas_kurang');
  }
  const batasMaksimalDariTelur =
    beratTelurGram * faktorDayaTetas * Number(parameterModel.max_kg_per_g_egg ?? 2.2);
  const batasMaksimalDariLuasKotak = dataBatch.luas_kotak_meter_persegi
    ? Number(dataBatch.luas_kotak_meter_persegi) * Number(parameterModel.max_kg_per_m2 ?? 18.0)
    : batasMaksimalDariTelur;
  const batasKapasitasBiologis = Math.min(batasMaksimalDariTelur, batasMaksimalDariLuasKotak);

  const prediksiBeratKilogram = Math.min(
    perkiraanHasilDariPakanMasuk + proyeksiHasilDariSisaPakan,
    batasKapasitasBiologis
  );

  // Rentang perkiraan berbasis sebaran kesalahan historis
  let lebarRentangRelatif = Number(parameterModel.hist_p80_abs_pct_err ?? 0.2);
  if (
    penandaKualitasData.has('suhu_cadangan') ||
    penandaKualitasData.has('daya_tetas_kurang')
  ) {
    lebarRentangRelatif = Math.min(0.35, lebarRentangRelatif + 0.05);
  }
  const batasBawahBeratKilogram = Math.max(0, prediksiBeratKilogram * (1 - lebarRentangRelatif));
  const batasAtasBeratKilogram = prediksiBeratKilogram * (1 + lebarRentangRelatif);
  const teksPenandaKualitas = penandaKualitasData.size
    ? Array.from(penandaKualitasData).join(',')
    : 'normal';

  const hasilSimpan = await jalankanKueri(
    `INSERT INTO batch_predictions (
       batch_id, model_version_id, as_of_date, gdd_hatch_acc, gdd_growout_acc,
       predicted_harvest_date, date_margin_days, current_feed_kg,
       projected_remaining_feed_kg, predicted_weight_kg, weight_low_kg,
       weight_high_kg, data_quality_flag
     )
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
     ON CONFLICT (batch_id, model_version_id, as_of_date) DO UPDATE SET
       gdd_hatch_acc = EXCLUDED.gdd_hatch_acc,
       gdd_growout_acc = EXCLUDED.gdd_growout_acc,
       predicted_harvest_date = EXCLUDED.predicted_harvest_date,
       date_margin_days = EXCLUDED.date_margin_days,
       current_feed_kg = EXCLUDED.current_feed_kg,
       projected_remaining_feed_kg = EXCLUDED.projected_remaining_feed_kg,
       predicted_weight_kg = EXCLUDED.predicted_weight_kg,
       weight_low_kg = EXCLUDED.weight_low_kg,
       weight_high_kg = EXCLUDED.weight_high_kg,
       data_quality_flag = EXCLUDED.data_quality_flag
     RETURNING *`,
    [
      dataBatch.id,
      modelAktif.id,
      tanggalHariIni,
      akumulasiDerajatHariPenetasan.toFixed(2),
      akumulasiDerajatHariPembesaran.toFixed(2),
      prediksiTanggalPanen,
      marginKesalahanHari,
      totalPakanSaatIniKilogram.toFixed(2),
      proyeksiSisaPakanKilogram.toFixed(2),
      prediksiBeratKilogram.toFixed(2),
      batasBawahBeratKilogram.toFixed(2),
      batasAtasBeratKilogram.toFixed(2),
      teksPenandaKualitas,
    ]
  );

  return hasilSimpan.rows[0];
}

export async function hitungUlangSemuaPrediksiAktif(tanggalAcuan = null) {
  const daftarBatchAktif = await jalankanKueri(
    `SELECT id FROM batches WHERE status IN ('inkubasi', 'aktif', 'siap_panen')`
  );
  const daftarHasil = [];
  for (const baris of daftarBatchAktif.rows) {
    daftarHasil.push(await hitungDanSimpanPrediksiBatch(baris.id, tanggalAcuan));
  }
  return daftarHasil;
}
