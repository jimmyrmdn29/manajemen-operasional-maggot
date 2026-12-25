import {
  Area,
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

function TooltipRentang({ active, payload }) {
  if (!active || !payload?.length) return null;
  const titik = payload[0].payload;
  return (
    <div className="tooltip-grafik">
      <div className="judul-tooltip">{titik.labelLengkap}</div>
      <div className="baris-tooltip">
        <span>Batas Atas</span>
        <strong>{formatAngka(titik.batasAtasKilogram, 2)} kg</strong>
      </div>
      <div className="baris-tooltip">
        <span>Estimasi Tengah</span>
        <strong>{formatAngka(titik.estimasiTengahKilogram, 2)} kg</strong>
      </div>
      <div className="baris-tooltip">
        <span>Batas Bawah</span>
        <strong>{formatAngka(titik.batasBawahKilogram, 2)} kg</strong>
      </div>
      <div className="baris-tooltip">
        <span>Jumlah Batch</span>
        <strong>{titik.jumlahBatch} batch</strong>
      </div>
    </div>
  );
}

export default function GrafikPitaKetidakpastian({ daftarProyeksi, rentangHari = 7 }) {
  const deretData = susunDeretProyeksiHarian(daftarProyeksi, rentangHari);

  return (
    <div>
      <div className="teks-redup teks-kecil" style={{ marginBottom: 8 }}>
        Pita biru menunjukkan rentang kemungkinan hasil panen (batas bawah sampai batas atas); garis
        putus-putus adalah estimasi tengah.
      </div>
      <div style={{ width: '100%', height: 270 }}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={deretData} margin={{ top: 12, right: 16, bottom: 4, left: 0 }}>
            <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" vertical={false} />
            <XAxis
              dataKey="labelPendek"
              tick={{ fontSize: 11, fill: '#475569' }}
              interval={rentangHari > 14 ? 2 : 0}
            />
            <YAxis
              tick={{ fontSize: 11, fill: '#475569' }}
              unit=" kg"
              width={58}
            />
            <Tooltip content={<TooltipRentang />} />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            <Area
              type="monotone"
              dataKey="rentangPitaKilogram"
              name="Rentang Kemungkinan Panen (kg)"
              fill="#93c5fd"
              fillOpacity={0.45}
              stroke="#60a5fa"
              strokeWidth={1}
            />
            <Line
              type="monotone"
              dataKey="estimasiTengahKilogram"
              name="Estimasi Tengah Proyeksi (kg)"
              stroke="#1d4ed8"
              strokeWidth={2.5}
              strokeDasharray="6 4"
              dot={{ r: 3.5, fill: '#1d4ed8' }}
              activeDot={{ r: 5.5 }}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
