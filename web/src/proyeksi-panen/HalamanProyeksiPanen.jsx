import { useEffect, useState } from 'react';
import { ambilApi } from '../umum/klienApi.js';
import {
  formatAngka,
  formatTanggalIndonesia,
  terjemahkanPenandaKualitas,
} from '../umum/formatTampilan.js';
import GrafikKombinasiProyeksi from './GrafikKombinasiProyeksi.jsx';
import GrafikPitaKetidakpastian from './GrafikPitaKetidakpastian.jsx';

export default function HalamanProyeksiPanen() {
  const [rentangHari, setRentangHari] = useState(7);
  const [daftarProyeksi, setDaftarProyeksi] = useState([]);
  const [pesanKesalahan, setPesanKesalahan] = useState('');
  const [sedangMemuat, setSedangMemuat] = useState(false);

  useEffect(() => {
    async function muatProyeksi() {
      setSedangMemuat(true);
      setPesanKesalahan('');
      try {
        const hasil = await ambilApi(`/api/manager/forecast?days=${rentangHari}`);
        setDaftarProyeksi(hasil.proyeksiHarian ?? []);
      } catch (kesalahan) {
        setPesanKesalahan(kesalahan.message);
      } finally {
        setSedangMemuat(false);
      }
    }
    muatProyeksi();
  }, [rentangHari]);

  return (
    <div>
      <div className="kepala-halaman">
        <div>
          <h1>Proyeksi Panen Harian</h1>
          <p className="teks-redup">
            Perkiraan pasokan maggot basah (sebelum prepupa) dan kebutuhan pakan limbah harian.
          </p>
        </div>
        <div className="tombol-sejajar">
          <button
            className={`tombol ${rentangHari === 7 ? 'utama' : ''}`}
            onClick={() => setRentangHari(7)}
          >
            7 Hari ke Depan
          </button>
          <button
            className={`tombol ${rentangHari === 30 ? 'utama' : ''}`}
            onClick={() => setRentangHari(30)}
          >
            30 Hari ke Depan
          </button>
        </div>
      </div>

      {pesanKesalahan && <div className="pesan-error">{pesanKesalahan}</div>}

      <div className="kartu">
        <h3>
          Berapa estimasi panen harian dan tren pembanding {rentangHari} hari ke depan?
        </h3>
        {sedangMemuat ? (
          <p className="teks-redup">Memuat proyeksi...</p>
        ) : daftarProyeksi.length === 0 ? (
          <p className="teks-redup">Belum ada batch aktif dengan jadwal panen di rentang ini.</p>
        ) : (
          <GrafikKombinasiProyeksi
            daftarProyeksi={daftarProyeksi}
            rentangHari={rentangHari}
          />
        )}
      </div>

      <div className="kartu">
        <h3>Seberapa lebar rentang ketidakpastian proyeksi panen?</h3>
        {sedangMemuat ? (
          <p className="teks-redup">Memuat rentang prediksi...</p>
        ) : daftarProyeksi.length === 0 ? (
          <p className="teks-redup">Belum ada rentang proyeksi untuk ditampilkan.</p>
        ) : (
          <GrafikPitaKetidakpastian
            daftarProyeksi={daftarProyeksi}
            rentangHari={rentangHari}
          />
        )}
      </div>

      <div className="kartu">
        <h3>Rincian Harian &amp; Kotak Penyumbang</h3>
        <div className="wadah-tabel">
          <table>
            <thead>
              <tr>
                <th>Tanggal Perkiraan</th>
                <th>Jumlah Batch</th>
                <th>Rentang Berat (kg)</th>
                <th>Estimasi Tengah (kg)</th>
                <th>Proyeksi Sisa Pakan (kg)</th>
                <th>Batch Penyumbang</th>
              </tr>
            </thead>
            <tbody>
              {daftarProyeksi.length === 0 ? (
                <tr>
                  <td colSpan={6} className="teks-redup">
                    Tidak ada jadwal panen pada rentang {rentangHari} hari ke depan.
                  </td>
                </tr>
              ) : (
                daftarProyeksi.map((baris) => (
                  <tr key={baris.tanggal_panen}>
                    <td>{formatTanggalIndonesia(baris.tanggal_panen)}</td>
                    <td>{baris.jumlah_batch}</td>
                    <td>
                      {formatAngka(baris.batas_bawah_kilogram)} –{' '}
                      {formatAngka(baris.batas_atas_kilogram)}
                    </td>
                    <td>
                      <strong>{formatAngka(baris.estimasi_tengah_kilogram)}</strong>
                    </td>
                    <td>{formatAngka(baris.sisa_pakan_kilogram)}</td>
                    <td>
                      {(baris.daftar_batch ?? []).map((item) => (
                        <span key={item.kodeBatch} className="lencana biru">
                          {item.kodeBatch} ({item.kodeKotak ?? 'Tetas'} &bull;{' '}
                          {terjemahkanPenandaKualitas(item.penanda)})
                        </span>
                      ))}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
