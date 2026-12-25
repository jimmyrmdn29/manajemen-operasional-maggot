import { useEffect, useState } from 'react';
import { ambilApi } from '../umum/klienApi.js';
import { formatAngka, formatTanggalIndonesia } from '../umum/formatTampilan.js';

export default function HalamanMasterData() {
  const [tabAktif, setTabAktif] = useState('ruang');
  const [daftarRuang, setDaftarRuang] = useState([]);
  const [daftarKotak, setDaftarKotak] = useState([]);
  const [daftarSubstrat, setDaftarSubstrat] = useState([]);
  const [daftarKalibrasi, setDaftarKalibrasi] = useState([]);
  const [pesanKesalahan, setPesanKesalahan] = useState('');
  const [pesanSukses, setPesanSukses] = useState('');

  // Form kalibrasi baru
  const [idSubstrat, setIdSubstrat] = useState('');
  const [namaWadah, setNamaWadah] = useState('scoop');
  const [kilogramPerWadah, setKilogramPerWadah] = useState('');

  async function muatData() {
    try {
      const [ruang, kotak, substrat, kalibrasi] = await Promise.all([
        ambilApi('/api/admin/master/rooms'),
        ambilApi('/api/admin/master/boxes'),
        ambilApi('/api/admin/master/substrates'),
        ambilApi('/api/admin/master/calibrations'),
      ]);
      setDaftarRuang(ruang);
      setDaftarKotak(kotak);
      setDaftarSubstrat(substrat);
      setDaftarKalibrasi(kalibrasi);
      if (substrat[0] && !idSubstrat) setIdSubstrat(substrat[0].id);
    } catch (kesalahan) {
      setPesanKesalahan(kesalahan.message);
    }
  }

  useEffect(() => {
    muatData();
  }, []);

  async function simpanKalibrasi(peristiwa) {
    peristiwa.preventDefault();
    setPesanKesalahan('');
    setPesanSukses('');
    try {
      await ambilApi('/api/admin/master/calibrations', {
        method: 'POST',
        body: JSON.stringify({
          idSubstrat,
          namaWadah,
          kilogramPerWadah: Number(kilogramPerWadah),
        }),
      });
      setKilogramPerWadah('');
      setPesanSukses('Kalibrasi wadah baru berhasil ditambahkan.');
      await muatData();
    } catch (kesalahan) {
      setPesanKesalahan(kesalahan.message);
    }
  }

  return (
    <div>
      <div className="kepala-halaman">
        <div>
          <h1>Master Data</h1>
          <p className="teks-redup">
            Kelola ruang budidaya, kotak pembesaran, kategori substrat, dan kalibrasi wadah.
          </p>
        </div>
        <div className="tombol-sejajar">
          {[
            ['ruang', 'Ruang'],
            ['kotak', 'Kotak'],
            ['substrat', 'Substrat'],
            ['kalibrasi', 'Kalibrasi Wadah'],
          ].map(([kunci, label]) => (
            <button
              key={kunci}
              className={`tombol ${tabAktif === kunci ? 'utama' : ''}`}
              onClick={() => setTabAktif(kunci)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {pesanKesalahan && <div className="pesan-error">{pesanKesalahan}</div>}
      {pesanSukses && <div className="pesan-sukses">{pesanSukses}</div>}

      {tabAktif === 'ruang' && (
        <div className="kartu">
          <h3>Daftar Ruang</h3>
          <table>
            <thead>
              <tr>
                <th>Nama Ruang</th>
                <th>Jenis</th>
                <th>Luas (m&sup2;)</th>
                <th>Suhu Cadangan (&deg;C)</th>
                <th>Catatan</th>
              </tr>
            </thead>
            <tbody>
              {daftarRuang.map((ruang) => (
                <tr key={ruang.id}>
                  <td><strong>{ruang.name}</strong></td>
                  <td>{ruang.room_type === 'hatchery' ? 'Penetasan' : 'Pembesaran'}</td>
                  <td>{formatAngka(ruang.area_m2)}</td>
                  <td>{formatAngka(ruang.temp_fallback_c)}</td>
                  <td>{ruang.notes ?? '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tabAktif === 'kotak' && (
        <div className="kartu">
          <h3>Daftar Kotak Pembesaran</h3>
          <table>
            <thead>
              <tr>
                <th>Kode Kotak</th>
                <th>Ruang</th>
                <th>Kode QR</th>
                <th>Luas (m&sup2;)</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {daftarKotak.map((kotak) => (
                <tr key={kotak.id}>
                  <td><strong>{kotak.code}</strong></td>
                  <td>{kotak.nama_ruang}</td>
                  <td><code>{kotak.qr_code}</code></td>
                  <td>{formatAngka(kotak.area_m2, 2)}</td>
                  <td>
                    <span className={`lencana ${kotak.status === 'aktif' ? 'hijau' : 'abu'}`}>
                      {kotak.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tabAktif === 'substrat' && (
        <div className="kartu">
          <h3>Kategori Makro Substrat</h3>
          <table>
            <thead>
              <tr>
                <th>Nama Kategori</th>
                <th>Rasio Bahan Kering</th>
                <th>Efisiensi Konversi Awal</th>
                <th>Efisiensi Konversi Aktif</th>
              </tr>
            </thead>
            <tbody>
              {daftarSubstrat.map((substrat) => (
                <tr key={substrat.id}>
                  <td><strong>{substrat.name}</strong></td>
                  <td>{formatAngka(substrat.dm_ratio, 2)}</td>
                  <td>{formatAngka(substrat.eta_base, 2)}</td>
                  <td>{formatAngka(substrat.eta_current, 2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tabAktif === 'kalibrasi' && (
        <>
          <div className="kartu">
            <h3>Tambah Kalibrasi Wadah Baru</h3>
            <form onSubmit={simpanKalibrasi} className="formulir-grid">
              <div className="kelompok-input">
                <label>Substrat</label>
                <select
                  className="input"
                  value={idSubstrat}
                  onChange={(peristiwa) => setIdSubstrat(peristiwa.target.value)}
                >
                  {daftarSubstrat.map((substrat) => (
                    <option key={substrat.id} value={substrat.id}>
                      {substrat.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="kelompok-input">
                <label>Jenis Wadah</label>
                <select
                  className="input"
                  value={namaWadah}
                  onChange={(peristiwa) => setNamaWadah(peristiwa.target.value)}
                >
                  <option value="scoop">Scoop</option>
                  <option value="ember">Ember</option>
                </select>
              </div>
              <div className="kelompok-input">
                <label>Berat per Wadah (kg)</label>
                <input
                  className="input"
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={kilogramPerWadah}
                  onChange={(peristiwa) => setKilogramPerWadah(peristiwa.target.value)}
                  required
                />
              </div>
              <div className="kelompok-input aksi-form">
                <button className="tombol utama">Simpan Kalibrasi</button>
              </div>
            </form>
          </div>

          <div className="kartu">
            <h3>Riwayat Kalibrasi Wadah</h3>
            <table>
              <thead>
                <tr>
                  <th>Substrat</th>
                  <th>Wadah</th>
                  <th>Kilogram per Wadah</th>
                  <th>Berlaku Mulai</th>
                </tr>
              </thead>
              <tbody>
                {daftarKalibrasi.map((baris) => (
                  <tr key={baris.id}>
                    <td>{baris.nama_substrat}</td>
                    <td>{baris.unit_name}</td>
                    <td><strong>{formatAngka(baris.kg_per_unit, 2)} kg</strong></td>
                    <td>{formatTanggalIndonesia(baris.effective_from)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
