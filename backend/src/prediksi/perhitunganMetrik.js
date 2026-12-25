/**
 * Perhitungan ukuran akurasi prediksi:
 * - Tanggal panen: rata-rata kesalahan absolut dalam satuan hari.
 * - Berat panen: persentase kesalahan absolut rata-rata (%), rata-rata kesalahan (kg),
 *   dan akar rata-rata kuadrat kesalahan (kg).
 */
export function hitungRataRataKesalahanTanggal(pasanganData) {
  if (!pasanganData.length) return null;
  const totalSelisih = pasanganData.reduce(
    (jumlah, item) => jumlah + Math.abs(item.hariAktual - item.hariPrediksi),
    0
  );
  return Number((totalSelisih / pasanganData.length).toFixed(2));
}

export function hitungMetrikKesalahanBerat(pasanganData) {
  const dataValid = pasanganData.filter((item) => Number(item.beratAktualKg) > 0);
  if (!dataValid.length) {
    return {
      persentaseKesalahanBerat: null,
      rataRataKesalahanKg: null,
      akarKuadratKesalahanKg: null,
    };
  }

  let jumlahSelisihAbsolut = 0;
  let jumlahSelisihKuadrat = 0;
  let jumlahPersentaseAbsolut = 0;

  for (const item of dataValid) {
    const selisih = item.beratAktualKg - item.beratPrediksiKg;
    jumlahSelisihAbsolut += Math.abs(selisih);
    jumlahSelisihKuadrat += selisih * selisih;
    jumlahPersentaseAbsolut += Math.abs(selisih) / item.beratAktualKg;
  }

  return {
    persentaseKesalahanBerat: Number(((jumlahPersentaseAbsolut / dataValid.length) * 100).toFixed(2)),
    rataRataKesalahanKg: Number((jumlahSelisihAbsolut / dataValid.length).toFixed(2)),
    akarKuadratKesalahanKg: Number(Math.sqrt(jumlahSelisihKuadrat / dataValid.length).toFixed(2)),
  };
}

export function lolosSyaratPromosiOtomatis(kandidatModel, modelAktif, jumlahDataUji, pengaturan) {
  const minimalDataUji = Number(pengaturan?.auto_promote_min_val_batches ?? 30);
  const minimalPenurunanPersen = Number(pengaturan?.auto_promote_min_mape_gain_pct ?? 1.0);
  if (jumlahDataUji < minimalDataUji) return false;
  if (kandidatModel.mape_weight_pct == null || modelAktif.mape_weight_pct == null) return false;
  if (kandidatModel.rmse_weight_kg == null || modelAktif.rmse_weight_kg == null) return false;

  const persenKandidatLebihBaik =
    Number(kandidatModel.mape_weight_pct) <=
    Number(modelAktif.mape_weight_pct) - minimalPenurunanPersen;
  const kuadratTidakMemburuk =
    Number(kandidatModel.rmse_weight_kg) <= Number(modelAktif.rmse_weight_kg);

  return persenKandidatLebihBaik && kuadratTidakMemburuk;
}
