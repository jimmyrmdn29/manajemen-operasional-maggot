import { useEffect, useState } from 'react';
import { ambilApi } from '../umum/klienApi.js';
import { formatAngka, formatTanggalIndonesia } from '../umum/formatTampilan.js';

export default function HalamanBeranda({ pengguna, saatPindahMenu }) {
  const [ringkasan, setRingkasan] = useState(null);
  const [proyeksi, setProyeksi] = useState([]);
  const [pesanKesalahan, setPesanKesalahan] = useState('');

  useEffect(() => {
    async function muatData() {
      try {
        const alamatRingkasan =
          pengguna.peran === 'admin' ? '/api/admin/dashboard' : '/api/manager/dashboard';
        const [hasilRingkasan, hasilProyeksi] = await Promise.all([
          ambilApi(alamatRingkasan),
          ambilApi('/api/manager/forecast?days=7'),
        ]);
        setRingkasan(hasilRingkasan);
        setProyeksi(hasilProyeksi.proyeksiHarian ?? []);
      } catch (kesalahan) {
        setPesanKesalahan(kesalahan.message);
      }
    }
    muatData();
  }, [pengguna.peran]);

  const modelAktif = ringkasan?.modelAktif;
  const totalProyeksiTujuhHari = proyeksi.reduce(
    (jumlah, baris) => jumlah + Number(baris.estimasi_tengah_kilogram ?? 0),
    0
  );

  return (
    <div>
      <div className="kepala-halaman">
        <div>
          <h1>Beranda</h1>
          <p className="teks-redup">
            Ringkasan operasional budidaya maggot basah sebelum prepupa.
          </p>
        </div>
        <button className="tombol utama" onClick={() => saatPindahMenu('proyeksi-panen')}>
          Lihat Proyeksi 7 &amp; 30 Hari
        </button>
      </div>

      {pesanKesalahan && <div className="pesan-error">{pesanKesalahan}</div>}

      <div className="kisi-statistik">
        {pengguna.peran === 'admin' ? (
          <>
            <div className="kartu statistik">
              <span className="label-statistik">Batch Aktif &amp; Inkubasi</span>
              <span className="nilai-statistik">{ringkasan?.statistik?.batch_aktif ?? 0}</span>
            </div>
            <div className="kartu statistik">
              <span className="label-statistik">Siap Panen</span>
              <span className="nilai-statistik">{ringkasan?.statistik?.siap_panen ?? 0}</span>
            </div>
            <div className="kartu statistik peringatan">
              <span className="label-statistik">Anomali Terbuka</span>
              <span className="nilai-statistik">{ringkasan?.anomaliTerbuka?.length ?? 0}</span>
            </div>
          </>
        ) : (
          <>
            <div className="kartu statistik">
              <span className="label-statistik">Total Panen Bulan Ini</span>
              <span className="nilai-statistik">
                {formatAngka(ringkasan?.panenBulanIni?.total_panen_kilogram ?? 0)} kg
              </span>
            </div>
            <div className="kartu statistik">
              <span className="label-statistik">Limbah Masuk Bulan Ini</span>
              <span className="nilai-statistik">
                {formatAngka(ringkasan?.limbahBulanIni?.total_limbah_masuk_kilogram ?? 0)} kg
              </span>
            </div>
            <div className="kartu statistik">
              <span className="label-statistik">Batch Selesai</span>
              <span className="nilai-statistik">{ringkasan?.panenBulanIni?.batch_selesai ?? 0}</span>
            </div>
          </>
        )}

        <div className="kartu statistik">
          <span className="label-statistik">Proyeksi Panen 7 Hari</span>
          <span className="nilai-statistik">{formatAngka(totalProyeksiTujuhHari)} kg</span>
        </div>
      </div>

      <div className="kisi-dua-kolom">
        <div className="kartu">
          <h3>Kesehatan Model Prediksi</h3>
          <div className="daftar-rincian">
            <div>
              <span>Versi Model Aktif</span>
              <strong>{modelAktif?.version ?? '-'}</strong>
            </div>
            <div>
              <span>Rata-rata Kesalahan Tanggal</span>
              <strong>
                {modelAktif?.mae_date_days != null ? `${modelAktif.mae_date_days} hari` : 'Belum diuji'}
              </strong>
            </div>
            <div>
              <span>Persentase Kesalahan Berat</span>
              <strong>
                {modelAktif?.mape_weight_pct != null ? `${modelAktif.mape_weight_pct}%` : 'Belum diuji'}
              </strong>
            </div>
          </div>
        </div>

        <div className="kartu">
          <h3>Jadwal Panen Terdekat</h3>
          {proyeksi.length === 0 ? (
            <p className="teks-redup">Belum ada prediksi panen dalam 7 hari ke depan.</p>
          ) : (
            <div className="daftar-rincian">
              {proyeksi.slice(0, 4).map((baris) => (
                <div key={baris.tanggal_panen}>
                  <span>
                    {formatTanggalIndonesia(baris.tanggal_panen)} ({baris.jumlah_batch} batch)
                  </span>
                  <strong>
                    {formatAngka(baris.batas_bawah_kilogram)} –{' '}
                    {formatAngka(baris.batas_atas_kilogram)} kg
                  </strong>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {pengguna.peran === 'admin' && ringkasan?.anomaliTerbuka?.length > 0 && (
        <div className="kartu">
          <div className="kepala-kartu">
            <h3>Perlu Perhatian Segera</h3>
            <button className="tombol kecil" onClick={() => saatPindahMenu('anomali')}>
              Buka Semua Anomali
            </button>
          </div>
          {ringkasan.anomaliTerbuka.map((item) => (
            <div key={item.id} className="baris-peringatan">
              <strong>{item.anomaly_type}</strong> — {item.message}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
