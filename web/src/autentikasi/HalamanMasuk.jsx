import { useState } from 'react';
import { ambilApi, simpanSesi } from '../umum/klienApi.js';

export default function HalamanMasuk({ saatBerhasilMasuk }) {
  const [namaPengguna, setNamaPengguna] = useState('admin');
  const [kataSandi, setKataSandi] = useState('admin123');
  const [pesanKesalahan, setPesanKesalahan] = useState('');
  const [sedangMemuat, setSedangMemuat] = useState(false);

  async function kirimFormulirMasuk(peristiwa) {
    peristiwa.preventDefault();
    setPesanKesalahan('');
    setSedangMemuat(true);
    try {
      const hasil = await ambilApi('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username: namaPengguna, password: kataSandi }),
      });
      if (hasil.pengguna.peran === 'operator') {
        throw new Error('Akun operator digunakan melalui aplikasi mobile Flutter.');
      }
      simpanSesi(hasil.token, hasil.pengguna);
      saatBerhasilMasuk(hasil.pengguna);
    } catch (kesalahan) {
      setPesanKesalahan(kesalahan.message);
    } finally {
      setSedangMemuat(false);
    }
  }

  return (
    <div className="halaman-masuk">
      <div className="kartu kartu-masuk">
        <div className="merek-masuk">Maggot BSF</div>
        <h2>Masuk ke Web Kantor</h2>
        <p className="teks-redup">
          Portal pengelolaan produksi, rekonsiliasi limbah organik, dan proyeksi panen harian.
        </p>

        {pesanKesalahan && <div className="pesan-error">{pesanKesalahan}</div>}

        <form onSubmit={kirimFormulirMasuk}>
          <div className="kelompok-input">
            <label>Nama Pengguna</label>
            <input
              className="input"
              value={namaPengguna}
              onChange={(peristiwa) => setNamaPengguna(peristiwa.target.value)}
              placeholder="admin atau manajer"
              required
            />
          </div>
          <div className="kelompok-input">
            <label>Kata Sandi</label>
            <input
              className="input"
              type="password"
              value={kataSandi}
              onChange={(peristiwa) => setKataSandi(peristiwa.target.value)}
              required
            />
          </div>
          <button className="tombol utama penuh" disabled={sedangMemuat}>
            {sedangMemuat ? 'Memeriksa...' : 'Masuk'}
          </button>
        </form>

        <div className="catatan-demo">
          <strong>Akun demo:</strong> admin / admin123 &bull; manajer / manajer123
        </div>
      </div>
    </div>
  );
}
