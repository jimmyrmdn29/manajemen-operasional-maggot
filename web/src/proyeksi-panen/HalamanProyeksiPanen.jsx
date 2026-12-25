import { useEffect, useState } from 'react';
import { ambilApi } from '../umum/klienApi.js';
import {
  formatAngka,
  formatTanggalIndonesia,
  terjemahkanPenandaKualitas,
} from '../umum/formatTampilan.js';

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

  const nilaiMaksimalGrafik = Math.max(
    1,
    ...daftarProyeksi.map((baris) => Number(baris.batas_atas_kilogram ?? 0))
  );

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
        <h3>Grafik Rentang Estimasi Berat Panen</h3>
        {sedangMemuat ? (
          <p className="teks-redup">Memuat proyeksi...</p>
        ) : daftarProyeksi.length === 0 ? (
          <p className="teks-redup">Belum ada batch aktif dengan jadwal panen di rentang ini.</p>
        ) : (
          <div className="grafik-batang">
            {daftarProyeksi.map((baris) => {
              const tinggiPersen = Math.round(
                (Number(baris.estimasi_tengah_kilogram ?? 0) / nilaiMaksimalGrafik) * 100
              );
              return (
                <div key={baris.tanggal_panen} className="kolom-grafik">
                  <div className="nilai-grafik">
                    {formatAngka(baris.estimasi_tengah_kilogram, 1)} kg
                  </div>
                  <div className="wadah-batang">
                    <div className="batang-grafik" style={{ height: `${Math.max(6, tinggiPersen)}%` }} />
                  </div>
                  <div className="label-grafik">{formatTanggalIndonesia(baris.tanggal_panen)}</div>
                </div>
              );
            })}
          </div>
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
