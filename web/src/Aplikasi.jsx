import { useState } from 'react';
import { ambilSesi, hapusSesi } from './umum/klienApi.js';
import HalamanMasuk from './autentikasi/HalamanMasuk.jsx';
import HalamanBeranda from './beranda/HalamanBeranda.jsx';
import HalamanProyeksiPanen from './proyeksi-panen/HalamanProyeksiPanen.jsx';
import HalamanBatch from './batch/HalamanBatch.jsx';
import HalamanLimbahMasuk from './limbah-masuk/HalamanLimbahMasuk.jsx';
import HalamanMasterData from './master-data/HalamanMasterData.jsx';
import HalamanAnomali from './anomali/HalamanAnomali.jsx';
import HalamanModelPrediksi from './model-prediksi/HalamanModelPrediksi.jsx';

const MENU_ADMIN = [
  ['beranda', 'Beranda'],
  ['proyeksi-panen', 'Proyeksi Panen'],
  ['batch', 'Manajemen Batch'],
  ['limbah-masuk', 'Limbah & Rekonsiliasi'],
  ['master-data', 'Master Data'],
  ['anomali', 'Verifikasi Anomali'],
  ['model-prediksi', 'Model Prediksi'],
];

const MENU_MANAJER = [
  ['beranda', 'Beranda'],
  ['proyeksi-panen', 'Proyeksi Panen'],
  ['model-prediksi', 'Kesehatan Model'],
];

export default function Aplikasi() {
  const [pengguna, setPengguna] = useState(() => ambilSesi().pengguna);
  const [menuAktif, setMenuAktif] = useState('beranda');

  function keluarAplikasi() {
    hapusSesi();
    setPengguna(null);
    setMenuAktif('beranda');
  }

  if (!pengguna) {
    return <HalamanMasuk saatBerhasilMasuk={setPengguna} />;
  }

  const daftarMenu = pengguna.peran === 'admin' ? MENU_ADMIN : MENU_MANAJER;

  function tampilkanHalaman() {
    switch (menuAktif) {
      case 'proyeksi-panen':
        return <HalamanProyeksiPanen />;
      case 'batch':
        return pengguna.peran === 'admin' ? <HalamanBatch /> : <HalamanBeranda pengguna={pengguna} saatPindahMenu={setMenuAktif} />;
      case 'limbah-masuk':
        return pengguna.peran === 'admin' ? <HalamanLimbahMasuk /> : <HalamanBeranda pengguna={pengguna} saatPindahMenu={setMenuAktif} />;
      case 'master-data':
        return pengguna.peran === 'admin' ? <HalamanMasterData /> : <HalamanBeranda pengguna={pengguna} saatPindahMenu={setMenuAktif} />;
      case 'anomali':
        return pengguna.peran === 'admin' ? <HalamanAnomali /> : <HalamanBeranda pengguna={pengguna} saatPindahMenu={setMenuAktif} />;
      case 'model-prediksi':
        return <HalamanModelPrediksi pengguna={pengguna} />;
      default:
        return <HalamanBeranda pengguna={pengguna} saatPindahMenu={setMenuAktif} />;
    }
  }

  return (
    <div className="tata-letak">
      <aside className="bilah-samping">
        <div className="merek-samping">
          <strong>Maggot BSF</strong>
          <span className="lencana-peran">
            {pengguna.peran === 'manajer' ? 'HANYA BACA' : 'ADMIN'}
          </span>
        </div>

        <nav className="daftar-menu">
          {daftarMenu.map(([kunci, label]) => (
            <button
              key={kunci}
              className={`item-menu ${menuAktif === kunci ? 'aktif' : ''}`}
              onClick={() => setMenuAktif(kunci)}
            >
              {label}
            </button>
          ))}
        </nav>

        <div className="kaki-samping">
          <div className="nama-pengguna">{pengguna.namaLengkap}</div>
          <button className="tombol kecil penuh" onClick={keluarAplikasi}>
            Keluar
          </button>
        </div>
      </aside>

      <main className="konten-utama">{tampilkanHalaman()}</main>
    </div>
  );
}
