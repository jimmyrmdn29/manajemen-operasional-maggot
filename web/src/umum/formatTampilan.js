export function ambilTanggalHariIni() {
  return new Date().toISOString().slice(0, 10);
}

export function formatTanggalIndonesia(nilaiTanggal) {
  if (!nilaiTanggal) return '-';
  const teksTanggal = String(nilaiTanggal).slice(0, 10);
  const objekTanggal = new Date(`${teksTanggal}T00:00:00Z`);
  if (Number.isNaN(objekTanggal.getTime())) return teksTanggal;
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(objekTanggal);
}

export function formatAngka(nilai, jumlahDesimal = 1) {
  const angka = Number(nilai);
  if (!Number.isFinite(angka)) return '-';
  return new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: jumlahDesimal,
    maximumFractionDigits: jumlahDesimal,
  }).format(angka);
}

export function terjemahkanPenandaKualitas(teksPenanda) {
  if (!teksPenanda || teksPenanda === 'normal') return 'Normal';
  const kamus = {
    suhu_cadangan: 'Suhu cadangan',
    daya_tetas_kurang: 'Daya tetas kurang',
  };
  return teksPenanda
    .split(',')
    .map((bagian) => kamus[bagian.trim()] ?? bagian.trim())
    .join(', ');
}
