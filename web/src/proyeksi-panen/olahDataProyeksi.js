import { ambilTanggalHariIni, formatTanggalIndonesia } from '../umum/formatTampilan.js';

function tambahHari(tanggalTeks, jumlahHari) {
  const objekTanggal = new Date(`${tanggalTeks}T00:00:00Z`);
  objekTanggal.setUTCDate(objekTanggal.getUTCDate() + jumlahHari);
  return objekTanggal.toISOString().slice(0, 10);
}

/**
 * Menyusun deret tanggal penuh dari hari ini sampai batas rentangHari agar grafik
 * tidak melompati hari kosong, sekaligus menghitung akumulasi panen harian.
 */
export function susunDeretProyeksiHarian(daftarProyeksi, rentangHari) {
  const petaData = new Map();
  for (const baris of daftarProyeksi ?? []) {
    const kunciTanggal = String(baris.tanggal_panen).slice(0, 10);
    petaData.set(kunciTanggal, baris);
  }

  const tanggalMulai = ambilTanggalHariIni();
  const deretLengkap = [];
  let akumulasiPanenKilogram = 0;

  for (let langkah = 0; langkah < rentangHari; langkah++) {
    const tanggalTeks = tambahHari(tanggalMulai, langkah);
    const dataHari = petaData.get(tanggalTeks);

    const batasBawahKilogram = Number(dataHari?.batas_bawah_kilogram ?? 0);
    const estimasiTengahKilogram = Number(dataHari?.estimasi_tengah_kilogram ?? 0);
    const batasAtasKilogram = Number(dataHari?.batas_atas_kilogram ?? 0);
    const sisaPakanKilogram = Number(dataHari?.sisa_pakan_kilogram ?? 0);
    const jumlahBatch = Number(dataHari?.jumlah_batch ?? 0);

    akumulasiPanenKilogram = Number(
      (akumulasiPanenKilogram + estimasiTengahKilogram).toFixed(2)
    );

    const labelPendek = new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'short',
      timeZone: 'UTC',
    }).format(new Date(`${tanggalTeks}T00:00:00Z`));

    deretLengkap.push({
      tanggalTeks,
      labelPendek,
      labelLengkap: formatTanggalIndonesia(tanggalTeks),
      batasBawahKilogram,
      estimasiTengahKilogram,
      batasAtasKilogram,
      rentangPitaKilogram: [batasBawahKilogram, batasAtasKilogram],
      sisaPakanKilogram,
      jumlahBatch,
      akumulasiPanenKilogram,
    });
  }

  return deretLengkap;
}
