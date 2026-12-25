import { useEffect, useState } from 'react';
import { ambilApi } from '../umum/klienApi.js';
import { formatTanggalIndonesia } from '../umum/formatTampilan.js';

export default function HalamanModelPrediksi({ pengguna }) {
  const adalahAdmin = pengguna.peran === 'admin';
  const [daftarModel, setDaftarModel] = useState([]);
  const [modePromosi, setModePromosi] = useState('manual');
  const [pesanKesalahan, setPesanKesalahan] = useState('');
  const [pesanSukses, setPesanSukses] = useState('');

  async function muatModel() {
    try {
      if (adalahAdmin) {
        const hasil = await ambilApi('/api/admin/models');
        setDaftarModel(hasil.models ?? []);
        setModePromosi(hasil.config?.promotion_mode ?? 'manual');
      } else {
        const hasil = await ambilApi('/api/manager/models/health');
        setDaftarModel(hasil);
      }
    } catch (kesalahan) {
      setPesanKesalahan(kesalahan.message);
    }
  }

  useEffect(() => {
    muatModel();
  }, [adalahAdmin]);

  async function ubahModePromosi(modeBaru) {
    setPesanKesalahan('');
    setPesanSukses('');
    try {
      await ambilApi('/api/admin/models/config', {
        method: 'PATCH',
        body: JSON.stringify({ modePromosi: modeBaru }),
      });
      setModePromosi(modeBaru);
      setPesanSukses(`Mode promosi model diubah ke: ${modeBaru}.`);
    } catch (kesalahan) {
      setPesanKesalahan(kesalahan.message);
    }
  }

  async function aktifkanModel(idModel) {
    setPesanKesalahan('');
    setPesanSukses('');
    try {
      await ambilApi(`/api/admin/models/${idModel}/activate`, { method: 'POST' });
      setPesanSukses('Model diaktifkan dan prediksi seluruh batch aktif sudah diperbarui.');
      await muatModel();
    } catch (kesalahan) {
      setPesanKesalahan(kesalahan.message);
    }
  }

  async function hitungUlangPrediksi() {
    setPesanKesalahan('');
    setPesanSukses('');
    try {
      const hasil = await ambilApi('/api/admin/predictions/recompute', { method: 'POST' });
      setPesanSukses(`Berhasil menghitung ulang ${hasil.jumlahDiperbarui} batch aktif.`);
    } catch (kesalahan) {
      setPesanKesalahan(kesalahan.message);
    }
  }

  return (
    <div>
      <div className="kepala-halaman">
        <div>
          <h1>Kesehatan Model Prediksi</h1>
          <p className="teks-redup">
            Pantau akurasi tanggal (rata-rata kesalahan hari) dan berat (persentase kesalahan &amp; simpangan kilogram).
          </p>
        </div>
        {adalahAdmin && (
          <button className="tombol utama" onClick={hitungUlangPrediksi}>
            Hitung Ulang Semua Prediksi
          </button>
        )}
      </div>

      {pesanKesalahan && <div className="pesan-error">{pesanKesalahan}</div>}
      {pesanSukses && <div className="pesan-sukses">{pesanSukses}</div>}

      {adalahAdmin && (
        <div className="kartu">
          <h3>Mode Promosi Model Kandidat</h3>
          <p className="teks-redup" style={{ marginBottom: 10 }}>
            Bawaan sistem adalah <strong>Manual</strong>. Jika mode <strong>Otomatis</strong> dipilih,
            model baru hanya diaktifkan apabila lulus syarat ketat (minimal 30 batch uji, persentase
            kesalahan turun &ge; 1%, dan akar kuadrat kesalahan tidak memburuk).
          </p>
          <div className="tombol-sejajar">
            <button
              className={`tombol ${modePromosi === 'manual' ? 'utama' : ''}`}
              onClick={() => ubahModePromosi('manual')}
            >
              Manual (Disarankan)
            </button>
            <button
              className={`tombol ${modePromosi === 'auto' ? 'utama' : ''}`}
              onClick={() => ubahModePromosi('auto')}
            >
              Otomatis dengan Syarat Ketat
            </button>
          </div>
        </div>
      )}

      <div className="kartu">
        <h3>Daftar Versi Model</h3>
        <div className="wadah-tabel">
          <table>
            <thead>
              <tr>
                <th>Versi</th>
                <th>Tahap</th>
                <th>Kesalahan Tanggal (hari)</th>
                <th>Persentase Kesalahan Berat (%)</th>
                <th>Kesalahan Berat (kg)</th>
                <th>Batch Latih</th>
                <th>Status</th>
                {adalahAdmin && <th>Aksi</th>}
              </tr>
            </thead>
            <tbody>
              {daftarModel.map((model) => (
                <tr key={model.id ?? model.version}>
                  <td><strong>{model.version}</strong></td>
                  <td>{model.stage}</td>
                  <td>{model.mae_date_days ?? '-'}</td>
                  <td>{model.mape_weight_pct ?? '-'}</td>
                  <td>{model.mae_weight_kg ?? '-'}</td>
                  <td>{model.n_train_batches}</td>
                  <td>
                    <span className={`lencana ${model.is_active ? 'hijau' : 'abu'}`}>
                      {model.is_active ? 'Aktif' : model.is_shadow ? 'Kandidat' : 'Arsip'}
                    </span>
                    <div className="teks-kecil teks-redup">
                      {formatTanggalIndonesia(model.trained_at)}
                    </div>
                  </td>
                  {adalahAdmin && (
                    <td>
                      {!model.is_active ? (
                        <button
                          className="tombol kecil utama"
                          onClick={() => aktifkanModel(model.id)}
                        >
                          Aktifkan
                        </button>
                      ) : (
                        <span className="teks-redup">Sedang dipakai</span>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
