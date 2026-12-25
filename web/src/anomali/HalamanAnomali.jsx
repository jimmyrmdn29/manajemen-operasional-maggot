import { useEffect, useState } from 'react';
import { ambilApi } from '../umum/klienApi.js';
import { formatTanggalIndonesia } from '../umum/formatTampilan.js';

export default function HalamanAnomali() {
  const [daftarAnomali, setDaftarAnomali] = useState([]);
  const [pesanKesalahan, setPesanKesalahan] = useState('');

  async function muatAnomali() {
    try {
      const hasil = await ambilApi('/api/admin/anomalies');
      setDaftarAnomali(hasil);
    } catch (kesalahan) {
      setPesanKesalahan(kesalahan.message);
    }
  }

  useEffect(() => {
    muatAnomali();
  }, []);

  async function ubahStatus(idAnomali, statusBaru) {
    setPesanKesalahan('');
    try {
      await ambilApi(`/api/admin/anomalies/${idAnomali}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: statusBaru }),
      });
      await muatAnomali();
    } catch (kesalahan) {
      setPesanKesalahan(kesalahan.message);
    }
  }

  return (
    <div>
      <div className="kepala-halaman">
        <div>
          <h1>Verifikasi Anomali</h1>
          <p className="teks-redup">
            Tinjau penyimpangan hasil panen atau selisih rekonsiliasi limbah agar tidak merusak kalibrasi model.
          </p>
        </div>
      </div>

      {pesanKesalahan && <div className="pesan-error">{pesanKesalahan}</div>}

      <div className="kartu">
        <table>
          <thead>
            <tr>
              <th>Tanggal</th>
              <th>Jenis</th>
              <th>Keterangan</th>
              <th>Status</th>
              <th>Aksi</th>
            </tr>
          </thead>
          <tbody>
            {daftarAnomali.length === 0 ? (
              <tr>
                <td colSpan={5} className="teks-redup">Belum ada anomali tercatat.</td>
              </tr>
            ) : (
              daftarAnomali.map((item) => (
                <tr key={item.id}>
                  <td>{formatTanggalIndonesia(item.created_at)}</td>
                  <td>{item.anomaly_type}</td>
                  <td>{item.message}</td>
                  <td>
                    <span className={`lencana ${item.status === 'open' ? 'merah' : 'hijau'}`}>
                      {item.status === 'open' ? 'Terbuka' : item.status}
                    </span>
                  </td>
                  <td>
                    {item.status === 'open' ? (
                      <div className="tombol-sejajar">
                        <button
                          className="tombol kecil utama"
                          onClick={() => ubahStatus(item.id, 'confirmed')}
                        >
                          Konfirmasi
                        </button>
                        <button
                          className="tombol kecil"
                          onClick={() => ubahStatus(item.id, 'ignored')}
                        >
                          Abaikan
                        </button>
                      </div>
                    ) : (
                      <span className="teks-redup">{item.nama_penyelesai ?? 'Selesai'}</span>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
