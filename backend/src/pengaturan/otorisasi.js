import jwt from 'jsonwebtoken';
import { pengaturanLingkungan } from './lingkungan.js';

export function wajibMasuk(permintaan, tanggapan, lanjut) {
  const kepalaOtorisasi = permintaan.headers.authorization;
  if (!kepalaOtorisasi || !kepalaOtorisasi.startsWith('Bearer ')) {
    return tanggapan.status(401).json({ error: 'Token masuk tidak ditemukan.' });
  }
  const token = kepalaOtorisasi.slice(7);
  try {
    permintaan.pengguna = jwt.verify(token, pengaturanLingkungan.kunciRahasiaToken);
    return lanjut();
  } catch {
    return tanggapan.status(401).json({ error: 'Token tidak valid atau sudah kedaluwarsa.' });
  }
}

export function wajibPeran(...daftarPeranDiizinkan) {
  return (permintaan, tanggapan, lanjut) => {
    if (!permintaan.pengguna || !daftarPeranDiizinkan.includes(permintaan.pengguna.peran)) {
      return tanggapan.status(403).json({ error: 'Akses ditolak untuk peran pengguna ini.' });
    }
    return lanjut();
  };
}
