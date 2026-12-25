import { useEffect, useState } from 'react';
import { ambilApi } from '../umum/klienApi.js';
import {
  ambilTanggalHariIni,
  formatAngka,
  formatTanggalIndonesia,
} from '../umum/formatTampilan.js';

export default function HalamanLimbahMasuk() {
  const [daftarLimbah, setDaftarLimbah] = useState([]);
  const [daftarRekonsiliasi, setDaftarRekonsiliasi] = useState([]);
  const [daftarSubstrat, setDaftarSubstrat] = useState([]);
  const [pesanKesalahan, setPesanKesalahan] = useState('');
  const [pesanSukses, setPesanSukses] = useState('');

  // Form limbah masuk harian
  const [tanggalCatatan, setTanggalCatatan] = useState(ambilTanggalHariIni());
  const [idSubstrat, setIdSubstrat] = useState('');
  const [namaPemasok, setNamaPemasok] = useState('');
  const [beratKilogram, setBeratKilogram] = useState('');

  // Form rekonsiliasi
  const [tanggalRekonsiliasi, setTanggalRekonsiliasi] = useState(ambilTanggalHariIni());
  const [sisaStokKilogram, setSisaStokKilogram] = useState('0');

  async function muatData() {
    try {
      const [hasilLimbah, hasilRekonsiliasi, hasilSubstrat] = await Promise.all([
        ambilApi('/api/admin/inbound-waste'),
        ambilApi('/api/admin/reconciliations'),
        ambilApi('/api/admin/master/substrates'),
      ]);
      setDaftarLimbah(hasilLimbah);
      setDaftarRekonsiliasi(hasilRekonsiliasi);
      setDaftarSubstrat(hasilSubstrat);
      if (hasilSubstrat[0] && !idSubstrat) setIdSubstrat(hasilSubstrat[0].id);
    } catch (kesalahan) {
      setPesanKesalahan(kesalahan.message);
    }
  }

  useEffect(() => {
    muatData();
  }, []);

  async function kirimLimbahMasuk(peristiwa) {
    peristiwa.preventDefault();
    setPesanKesalahan('');
    setPesanSukses('');
    try {
      await ambilApi('/api/admin/inbound-waste', {
        method: 'POST',
        body: JSON.stringify({
          tanggalCatatan,
          idSubstrat,
          namaPemasok: namaPemasok.trim() || 'Umum',
          beratKilogram: Number(beratKilogram),
        }),
      });
      setNamaPemasok('');
      setBeratKilogram('');
      setPesanSukses('Catatan limbah masuk berhasil disimpan.');
      await muatData();
    } catch (kesalahan) {
      setPesanKesalahan(kesalahan.message);
    }
  }

  async function kirimRekonsiliasi(peristiwa) {
    peristiwa.preventDefault();
    setPesanKesalahan('');
    setPesanSukses('');
    try {
      const hasil = await ambilApi('/api/admin/reconciliations/run', {
        method: 'POST',
        body: JSON.stringify({
          tanggalCatatan: tanggalRekonsiliasi,
          sisaStokKilogram: Number(sisaStokKilogram),
        }),
      });
      setPesanSukses(
        `Rekonsiliasi ${formatTanggalIndonesia(hasil.log_date)} selesai (status: ${hasil.status}).`
      );
      await muatData();
    } catch (kesalahan) {
      setPesanKesalahan(kesalahan.message);
    }
  }

  return (
    <div>
      <div className="kepala-halaman">
        <div>
          <h1>Limbah Masuk &amp; Rekonsiliasi</h1>
          <p className="teks-redup">
            Catat hasil timbangan gerbang harian dan bandingkan dengan total takaran wadah dari operator.
          </p>
        </div>
      </div>

      {pesanKesalahan && <div className="pesan-error">{pesanKesalahan}</div>}
      {pesanSukses && <div className="pesan-sukses">{pesanSukses}</div>}

      <div className="kisi-dua-kolom">
        <div className="kartu">
          <h3>Catat Limbah Organik Masuk</h3>
          <form onSubmit={kirimLimbahMasuk}>
            <div className="kelompok-input">
              <label>Tanggal Kedatangan</label>
              <input
                className="input"
                type="date"
                value={tanggalCatatan}
                onChange={(peristiwa) => setTanggalCatatan(peristiwa.target.value)}
                required
              />
            </div>
            <div className="kelompok-input">
              <label>Kategori Substrat</label>
              <select
                className="input"
                value={idSubstrat}
                onChange={(peristiwa) => setIdSubstrat(peristiwa.target.value)}
                required
              >
                {daftarSubstrat.map((substrat) => (
                  <option key={substrat.id} value={substrat.id}>
                    {substrat.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="kelompok-input">
              <label>Pemasok / Sumber</label>
              <input
                className="input"
                value={namaPemasok}
                onChange={(peristiwa) => setNamaPemasok(peristiwa.target.value)}
                placeholder="Misal: Katering Nusantara"
              />
            </div>
            <div className="kelompok-input">
              <label>Berat Timbangan (kg)</label>
              <input
                className="input"
                type="number"
                step="0.1"
                min="0.1"
                value={beratKilogram}
                onChange={(peristiwa) => setBeratKilogram(peristiwa.target.value)}
                required
              />
            </div>
            <button className="tombol utama penuh">Simpan Limbah Masuk</button>
          </form>
        </div>

        <div className="kartu">
          <h3>Jalankan Rekonsiliasi Harian</h3>
          <p className="teks-redup" style={{ marginBottom: 12 }}>
            Batas normal rasio (aktual terpakai / estimasi takaran): <strong>0,85 – 1,15</strong>.
          </p>
          <form onSubmit={kirimRekonsiliasi}>
            <div className="kelompok-input">
              <label>Tanggal Rekonsiliasi</label>
              <input
                className="input"
                type="date"
                value={tanggalRekonsiliasi}
                onChange={(peristiwa) => setTanggalRekonsiliasi(peristiwa.target.value)}
                required
              />
            </div>
            <div className="kelompok-input">
              <label>Sisa Stok Akhir Hari (kg)</label>
              <input
                className="input"
                type="number"
                step="0.1"
                min="0"
                value={sisaStokKilogram}
                onChange={(peristiwa) => setSisaStokKilogram(peristiwa.target.value)}
              />
            </div>
            <button className="tombol utama penuh">Hitung Rekonsiliasi</button>
          </form>
        </div>
      </div>

      <div className="kartu">
        <h3>Riwayat Rekonsiliasi Harian</h3>
        <div className="wadah-tabel">
          <table>
            <thead>
              <tr>
                <th>Tanggal</th>
                <th>Limbah Masuk (kg)</th>
                <th>Aktual Terpakai (kg)</th>
                <th>Estimasi Takaran (kg)</th>
                <th>Rasio Selisih</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {daftarRekonsiliasi.length === 0 ? (
                <tr>
                  <td colSpan={6} className="teks-redup">Belum ada rekonsiliasi yang dijalankan.</td>
                </tr>
              ) : (
                daftarRekonsiliasi.map((baris) => (
                  <tr key={baris.id}>
                    <td>{formatTanggalIndonesia(baris.log_date)}</td>
                    <td>{formatAngka(baris.total_inbound_kg)}</td>
                    <td>{formatAngka(baris.total_used_actual_kg)}</td>
                    <td>{formatAngka(baris.total_scoop_est_kg)}</td>
                    <td>{baris.bias_ratio ?? '-'}</td>
                    <td>
                      <span className={`lencana ${baris.status === 'ok' ? 'hijau' : 'merah'}`}>
                        {baris.status === 'ok' ? 'Sesuai' : 'Peringatan'}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="kartu">
        <h3>Riwayat Limbah Masuk</h3>
        <div className="wadah-tabel">
          <table>
            <thead>
              <tr>
                <th>Tanggal</th>
                <th>Pemasok</th>
                <th>Kategori Substrat</th>
                <th>Berat (kg)</th>
              </tr>
            </thead>
            <tbody>
              {daftarLimbah.map((baris) => (
                <tr key={baris.id}>
                  <td>{formatTanggalIndonesia(baris.log_date)}</td>
                  <td>{baris.supplier_name}</td>
                  <td>{baris.nama_substrat}</td>
                  <td><strong>{formatAngka(baris.weight_kg)}</strong></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
