import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { jalankanKueri } from '../pengaturan/basisData.js';
import { pengaturanLingkungan } from '../pengaturan/lingkungan.js';
import { wajibMasuk } from '../pengaturan/otorisasi.js';

const ruteAutentikasi = Router();

const skemaMasuk = z.object({
  username: z.string().min(1),
  password: z.string().min(1),
});

ruteAutentikasi.post('/login', async (permintaan, tanggapan) => {
  const { username, password } = skemaMasuk.parse(permintaan.body);
  const hasil = await jalankanKueri(
    `SELECT id, username, password_hash, full_name, role, is_active
     FROM users WHERE username = $1`,
    [username.trim().toLowerCase()]
  );

  const pengguna = hasil.rows[0];
  if (!pengguna || !pengguna.is_active) {
    return tanggapan.status(401).json({ error: 'Nama pengguna atau kata sandi salah.' });
  }

  const kataSandiCocok = await bcrypt.compare(password, pengguna.password_hash);
  if (!kataSandiCocok) {
    return tanggapan.status(401).json({ error: 'Nama pengguna atau kata sandi salah.' });
  }

  const token = jwt.sign(
    {
      idPengguna: pengguna.id,
      namaPengguna: pengguna.username,
      peran: pengguna.role,
      namaLengkap: pengguna.full_name,
    },
    pengaturanLingkungan.kunciRahasiaToken,
    { expiresIn: pengaturanLingkungan.masaBerlakuToken }
  );

  return tanggapan.json({
    token,
    pengguna: {
      id: pengguna.id,
      username: pengguna.username,
      namaLengkap: pengguna.full_name,
      peran: pengguna.role,
    },
  });
});

ruteAutentikasi.get('/me', wajibMasuk, async (permintaan, tanggapan) => {
  const hasil = await jalankanKueri(
    `SELECT id, username, full_name, role, is_active FROM users WHERE id = $1`,
    [permintaan.pengguna.idPengguna]
  );
  const baris = hasil.rows[0];
  if (!baris) return tanggapan.status(404).json({ error: 'Pengguna tidak ditemukan.' });
  return tanggapan.json({
    pengguna: {
      id: baris.id,
      username: baris.username,
      namaLengkap: baris.full_name,
      peran: baris.role,
    },
  });
});

export default ruteAutentikasi;
