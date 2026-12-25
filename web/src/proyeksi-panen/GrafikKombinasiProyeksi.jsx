import { useState } from 'react';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatAngka } from '../umum/formatTampilan.js';
import { susunDeretProyeksiHarian } from './olahDataProyeksi.js';

const PILIHAN_GARIS = {
  akumulasiPanenKilogram: {
    label: 'Akumulasi Panen',
    satuan: 'kg',
    warna: '#ea580c',
  },
  sisaPakanKilogram: {
    label: 'Proyeksi Sisa Pakan',
    satuan: 'kg',
    warna: '#0f766e',
  },
  jumlahBatch: {
    label: 'Jumlah Batch',
    satuan: 'batch',
    warna: '#7c3aed',
  },
};

function TooltipKombinasi({ active, payload }) {
  if (!active || !payload?.length) return null;
  const titik = payload[0].payload;
  return (
    <div className="tooltip-grafik">
      <div className="judul-tooltip">{titik.labelLengkap}</div>
      <div className="baris-tooltip">
        <span>Estimasi Panen Harian</span>
        <strong>{formatAngka(titik.estimasiTengahKilogram, 2)} kg</strong>
      </div>
      <div className="baris-tooltip">
        <span>Rentang Kemungkinan</span>
        <strong>
          {formatAngka(titik.batasBawahKilogram, 2)} – {formatAngka(titik.batasAtasKilogram, 2)} kg
        </strong>
      </div>
      <div className="baris-tooltip">
        <span>Akumulasi Panen</span>
        <strong>{formatAngka(titik.akumulasiPanenKilogram, 2)} kg</strong>
      </div>
      <div className="baris-tooltip">
        <span>Proyeksi Sisa Pakan</span>
        <strong>{formatAngka(titik.sisaPakanKilogram, 2)} kg</strong>
      </div>
      <div className="baris-tooltip">
        <span>Jumlah Batch</span>
        <strong>{titik.jumlahBatch} batch</strong>
      </div>
    </div>
  );
}

export default function GrafikKombinasiProyeksi({
  daftarProyeksi,
  rentangHari = 7,
  modeRingkas = false,
}) {
  const [kunciGarisAktif, setKunciGarisAktif] = useState('akumulasiPanenKilogram');
  const pengaturanGaris = PILIHAN_GARIS[kunciGarisAktif];
  const deretData = susunDeretProyeksiHarian(daftarProyeksi, rentangHari);

  return (
    <div>
      {!modeRingkas && (
        <div className="kepala-grafik">
          <div className="teks-redup teks-kecil">
            Batang datar = volume panen harian (sumbu kiri) &bull; Garis = tren pembanding (sumbu kanan)
          </div>
          <div className="tombol-sejajar">
            {Object.entries(PILIHAN_GARIS).map(([kunci, info]) => (
              <button
                key={kunci}
                type="button"
                className={`tombol kecil ${kunciGarisAktif === kunci ? 'utama' : ''}`}
                onClick={() => setKunciGarisAktif(kunci)}
              >
                {info.label}
              </button>
            ))}
          </div>
        </div>
      )}

      <div style={{ width: '100%', height: modeRingkas ? 220 : 320 }}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={deretData} margin={{ top: 12, right: 16, bottom: 4, left: 0 }}>
            <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" vertical={false} />
            <XAxis
              dataKey="labelPendek"
              tick={{ fontSize: 11, fill: '#475569' }}
              interval={rentangHari > 14 ? 2 : 0}
            />
            <YAxis
              yAxisId="kiri"
              orientation="left"
              tick={{ fontSize: 11, fill: '#1d4ed8' }}
              stroke="#1d4ed8"
              unit=" kg"
              width={58}
            />
            <YAxis
              yAxisId="kanan"
              orientation="right"
              tick={{ fontSize: 11, fill: pengaturanGaris.warna }}
              stroke={pengaturanGaris.warna}
              allowDecimals={kunciGarisAktif !== 'jumlahBatch'}
              unit={pengaturanGaris.satuan === 'kg' ? ' kg' : ''}
              width={58}
            />
            <Tooltip content={<TooltipKombinasi />} />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            <Bar
              yAxisId="kiri"
              dataKey="estimasiTengahKilogram"
              name="Estimasi Panen Harian (kg)"
              fill="#3b82f6"
              fillOpacity={0.85}
              maxBarSize={36}
            />
            <Line
              yAxisId="kanan"
              type="monotone"
              dataKey={kunciGarisAktif}
              name={`${pengaturanGaris.label} (${pengaturanGaris.satuan})`}
              stroke={pengaturanGaris.warna}
              strokeWidth={2.5}
              dot={{ r: 3.5, fill: pengaturanGaris.warna }}
              activeDot={{ r: 5.5 }}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
