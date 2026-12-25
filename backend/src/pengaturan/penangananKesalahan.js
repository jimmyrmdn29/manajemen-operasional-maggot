export function halamanTidakDitemukan(permintaan, tanggapan) {
  tanggapan.status(404).json({
    error: `Alamat layanan tidak ditemukan: ${permintaan.method} ${permintaan.originalUrl}`,
  });
}

export function tanganiKesalahan(kesalahan, _permintaan, tanggapan, lanjut) {
  if (tanggapan.headersSent) return lanjut(kesalahan);

  if (kesalahan?.name === 'ZodError') {
    return tanggapan.status(400).json({
      error: 'Validasi data masukan gagal.',
      rincian: kesalahan.issues.map((masalah) => ({
        kolom: masalah.path.join('.'),
        pesan: masalah.message,
      })),
    });
  }

  if (kesalahan?.code === '23505') {
    return tanggapan.status(409).json({ error: 'Data sudah ada (duplikat).' });
  }
  if (kesalahan?.code === '23503') {
    return tanggapan.status(400).json({ error: 'Data rujukan tidak ditemukan.' });
  }
  if (kesalahan?.code === '22P02') {
    return tanggapan.status(400).json({ error: 'Format identitas atau angka tidak valid.' });
  }

  console.error(kesalahan);
  return tanggapan.status(kesalahan?.status ?? 500).json({
    error: kesalahan?.message ?? 'Terjadi kesalahan pada server.',
  });
}
