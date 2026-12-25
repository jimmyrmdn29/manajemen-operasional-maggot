import { useEffect, useState } from 'react';
import { ambilApi } from '../umum/klienApi.js';
import {
  ambilTanggalHariIni,
  formatAngka,
  formatTanggalIndonesia,
  terjemahkanPenandaKualitas,
} from '../umum/formatTampilan.js';

export default function HalamanBatch() {
  const [daftarBatch, setDaftarBatch] = useState([]);
  const [daftarRuang, setDaftarRuang] = useState([]);
  const [daftarKotak, setDaftarKotak] = useState([]);
  const [pesanKesalahan, setPesanKesalahan] = useState('');
  const [pesanSukses, setPesanSukses] = useState('');

  // Form batch baru (dari telur)
  const [kodeBatch, setKodeBatch] = useState('');
  const [idRuangTetas, setIdRuangTetas] = useState('');
  const [tanggalTebarTelur, setTanggalTebarTelur] = useState(ambilTanggalHariIni());
  const [beratTelurGram, setBeratTelurGram] = useState('5');

  // Form pemindahan dari ruang tetas ke kotak pembesaran
  const [batchDipindah, setBatchDipindah] = useState(null);
  const [idKotakTujuan, setIdKotakTujuan] = useState('');
  const [tanggalMenetas, setTanggalMenetas] = useState(ambilTanggalHariIni());
  const [kualitasTetas, setKualitasTetas] = useState('baik');

  async function muatSemuaData() {
    try {
      const [hasilBatch, hasilRuang, hasilKotak] = await Promise.all([
        ambilApi('/api/admin/batches'),
        ambilApi('/api/admin/master/rooms'),
        ambilApi('/api/admin/master/boxes'),
      ]);
      setDaftarBatch(hasilBatch);
      setDaftarRuang(hasilRuang);
      setDaftarKotak(hasilKotak);
      const ruangTetasPertama = hasilRuang.find((ruang) => ruang.room_type === 'hatchery');
      if (ruangTetasPertama && !idRuangTetas) setIdRuangTetas(ruangTetasPertama.id);
      const kotakKosongPertama = hasilKotak.find((kotak) => kotak.status === 'kosong');
      if (kotakKosongPertama && !idKotakTujuan) setIdKotakTujuan(kotakKosongPertama.id);
    } catch (kesalahan) {
      setPesanKesalahan(kesalahan.message);
    }
  }

  useEffect(() => {
    muatSemuaData();
  }, []);

  async function kirimBatchBaru(peristiwa) {
    peristiwa.preventDefault();
    setPesanKesalahan('');
    setPesanSukses('');
    try {
      await ambilApi('/api/admin/batches', {
        method: 'POST',
        body: JSON.stringify({
          kodeBatch,
          idRuangTetas,
          tanggalTebarTelur,
          beratTelurGram: Number(beratTelurGram),
        }),
      });
      setKodeBatch('');
      setPesanSukses('Batch telur baru berhasil ditambahkan dan prediksi awal sudah dihitung.');
      await muatSemuaData();
    } catch (kesalahan) {
      setPesanKesalahan(kesalahan.message);
    }
  }

  async function kirimPemindahanKotak(peristiwa) {
    peristiwa.preventDefault();
    setPesanKesalahan('');
    setPesanSukses('');
    try {
      await ambilApi(`/api/admin/batches/${batchDipindah.id}/transfer`, {
        method: 'POST',
        body: JSON.stringify({
          idKotak: idKotakTujuan,
          tanggalMenetas,
          kualitasTetas,
        }),
      });
      setBatchDipindah(null);
      setPesanSukses('Batch berhasil dipindahkan ke kotak pembesaran.');
      await muatSemuaData();
    } catch (kesalahan) {
      setPesanKesalahan(kesalahan.message);
    }
  }

  const daftarRuangTetas = daftarRuang.filter((ruang) => ruang.room_type === 'hatchery');
  const daftarKotakKosong = daftarKotak.filter((kotak) => kotak.status === 'kosong');

  return (
    <div>
      <div className="kepala-halaman">
        <div>
          <h1>Manajemen Batch</h1>
          <p className="teks-redup">
            Catat tebar telur di ruang tetas, pindahkan ke kotak pembesaran, dan pantau prediksi panen.
          </p>
        </div>
      </div>

      {pesanKesalahan && <div className="pesan-error">{pesanKesalahan}</div>}
      {pesanSukses && <div className="pesan-sukses">{pesanSukses}</div>}

      <div className="kartu">
        <h3>Tambah Batch Baru (Mulai dari Telur)</h3>
        <form onSubmit={kirimBatchBaru} className="formulir-grid">
          <div className="kelompok-input">
            <label>Kode Batch</label>
            <input
              className="input"
              value={kodeBatch}
              onChange={(peristiwa) => setKodeBatch(peristiwa.target.value)}
              placeholder="Misal: BCH-005"
              required
            />
          </div>
          <div className="kelompok-input">
            <label>Ruang Penetasan</label>
            <select
              className="input"
              value={idRuangTetas}
              onChange={(peristiwa) => setIdRuangTetas(peristiwa.target.value)}
              required
            >
              {daftarRuangTetas.map((ruang) => (
                <option key={ruang.id} value={ruang.id}>
                  {ruang.name}
                </option>
              ))}
            </select>
          </div>
          <div className="kelompok-input">
            <label>Tanggal Tebar Telur</label>
            <input
              className="input"
              type="date"
              value={tanggalTebarTelur}
              onChange={(peristiwa) => setTanggalTebarTelur(peristiwa.target.value)}
              required
            />
          </div>
          <div className="kelompok-input">
            <label>Berat Telur (gram)</label>
            <input
              className="input"
              type="number"
              step="0.1"
              min="0.1"
              value={beratTelurGram}
              onChange={(peristiwa) => setBeratTelurGram(peristiwa.target.value)}
              required
            />
          </div>
          <div className="kelompok-input aksi-form">
            <button className="tombol utama">Simpan Batch</button>
          </div>
        </form>
      </div>

      {batchDipindah && (
        <div className="kartu kartu-sorotan">
          <div className="kepala-kartu">
            <h3>Pindahkan {batchDipindah.batch_code} ke Kotak Pembesaran</h3>
            <button className="tombol kecil" onClick={() => setBatchDipindah(null)}>
              Tutup
            </button>
          </div>
          <form onSubmit={kirimPemindahanKotak} className="formulir-grid">
            <div className="kelompok-input">
              <label>Kotak Tujuan (Kosong)</label>
              <select
                className="input"
                value={idKotakTujuan}
                onChange={(peristiwa) => setIdKotakTujuan(peristiwa.target.value)}
                required
              >
                {daftarKotakKosong.map((kotak) => (
                  <option key={kotak.id} value={kotak.id}>
                    {kotak.nama_ruang} — {kotak.code}
                  </option>
                ))}
              </select>
            </div>
            <div className="kelompok-input">
              <label>Tanggal Menetas</label>
              <input
                className="input"
                type="date"
                value={tanggalMenetas}
                onChange={(peristiwa) => setTanggalMenetas(peristiwa.target.value)}
                required
              />
            </div>
            <div className="kelompok-input">
              <label>Kualitas Daya Tetas</label>
              <select
                className="input"
                value={kualitasTetas}
                onChange={(peristiwa) => setKualitasTetas(peristiwa.target.value)}
              >
                <option value="baik">Baik (faktor 1,00)</option>
                <option value="sedang">Sedang (faktor 0,85)</option>
                <option value="kurang">Kurang (faktor 0,60)</option>
              </select>
            </div>
            <div className="kelompok-input aksi-form">
              <button className="tombol utama">Konfirmasi Pindah</button>
            </div>
          </form>
        </div>
      )}

      <div className="kartu">
        <h3>Daftar Batch</h3>
        <div className="wadah-tabel">
          <table>
            <thead>
              <tr>
                <th>Kode</th>
                <th>Status</th>
                <th>Kotak</th>
                <th>Tebar Telur</th>
                <th>Berat Telur</th>
                <th>Prediksi Tanggal</th>
                <th>Rentang Berat (kg)</th>
                <th>Kualitas Data</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {daftarBatch.map((batch) => (
                <tr key={batch.id}>
                  <td>
                    <strong>{batch.batch_code}</strong>
                  </td>
                  <td>
                    <span className={`lencana ${batch.status === 'aktif' ? 'hijau' : 'kuning'}`}>
                      {batch.status}
                    </span>
                  </td>
                  <td>{batch.kode_kotak ?? batch.nama_ruang_tetas}</td>
                  <td>{formatTanggalIndonesia(batch.egg_date)}</td>
                  <td>{formatAngka(batch.egg_weight_g, 1)} g</td>
                  <td>
                    {batch.predicted_harvest_date
                      ? `${formatTanggalIndonesia(batch.predicted_harvest_date)} (±${batch.date_margin_days} hr)`
                      : '-'}
                  </td>
                  <td>
                    {batch.predicted_weight_kg != null
                      ? `${formatAngka(batch.weight_low_kg)} – ${formatAngka(batch.weight_high_kg)}`
                      : '-'}
                  </td>
                  <td>{terjemahkanPenandaKualitas(batch.data_quality_flag)}</td>
                  <td>
                    {batch.status === 'inkubasi' ? (
                      <button
                        className="tombol kecil utama"
                        onClick={() => setBatchDipindah(batch)}
                      >
                        Pindah Kotak
                      </button>
                    ) : (
                      <span className="teks-redup">-</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
