/**
 * Menghitung derajat hari tumbuh (akumulasi panas harian untuk perkembangan larva)
 * dengan batas suhu dasar, suhu optimal, dan pengurangan saat suhu terlalu panas.
 */
export function hitungDerajatHariHarian(
  suhuRataRataCelsius,
  suhuDasarCelsius,
  suhuOptimalCelsius,
  suhuMaksimalCelsius = 38.0
) {
  const suhu = Number(suhuRataRataCelsius);
  if (!Number.isFinite(suhu) || suhu <= suhuDasarCelsius) return 0;
  if (suhu <= suhuOptimalCelsius) return suhu - suhuDasarCelsius;
  if (suhu >= suhuMaksimalCelsius) return 0;
  const pengurangPanasBerlebih = (suhu - suhuOptimalCelsius) * 0.5;
  return Math.max(0, suhuOptimalCelsius - suhuDasarCelsius - pengurangPanasBerlebih);
}

/**
 * Menghasilkan daftar tanggal berformat YYYY-MM-DD dari tanggalAwal hingga tanggalAkhir.
 */
export function daftarTanggalRentang(tanggalAwal, tanggalAkhir, sertakanTanggalAkhir = true) {
  const daftarTanggal = [];
  const tanggalBerjalan = new Date(`${tanggalAwal}T00:00:00Z`);
  const batasAkhir = new Date(`${tanggalAkhir}T00:00:00Z`);

  while (sertakanTanggalAkhir ? tanggalBerjalan <= batasAkhir : tanggalBerjalan < batasAkhir) {
    daftarTanggal.push(tanggalBerjalan.toISOString().slice(0, 10));
    tanggalBerjalan.setUTCDate(tanggalBerjalan.getUTCDate() + 1);
  }
  return daftarTanggal;
}

export function tambahHariTanggal(tanggalTeks, jumlahHari) {
  const objekTanggal = new Date(`${tanggalTeks}T00:00:00Z`);
  objekTanggal.setUTCDate(objekTanggal.getUTCDate() + jumlahHari);
  return objekTanggal.toISOString().slice(0, 10);
}

export function selisihHariTanggal(tanggalLebihAkhir, tanggalLebihAwal) {
  const waktuAkhir = new Date(`${tanggalLebihAkhir}T00:00:00Z`).getTime();
  const waktuAwal = new Date(`${tanggalLebihAwal}T00:00:00Z`).getTime();
  return Math.round((waktuAkhir - waktuAwal) / 86400000);
}
