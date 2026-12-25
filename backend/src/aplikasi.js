import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { pengaturanLingkungan } from './pengaturan/lingkungan.js';
import {
  halamanTidakDitemukan,
  tanganiKesalahan,
} from './pengaturan/penangananKesalahan.js';
import ruteAutentikasi from './autentikasi/ruteAutentikasi.js';
import ruteOperator from './sinkronisasi-operator/ruteOperator.js';
import ruteBatch from './batch/ruteBatch.js';
import ruteMasterData from './master-data/ruteMasterData.js';
import ruteLimbahMasuk from './limbah-masuk/ruteLimbahMasuk.js';
import ruteAnomali from './anomali/ruteAnomali.js';
import ruteModelPrediksi from './prediksi/ruteModelPrediksi.js';
import ruteLaporanManajer from './laporan-manajer/ruteLaporanManajer.js';

export function buatAplikasiExpress() {
  const aplikasi = express();

  aplikasi.use(helmet());
  aplikasi.use(cors({ origin: pengaturanLingkungan.asalDiizinkanCors, credentials: true }));
  aplikasi.use(express.json({ limit: '2mb' }));

  aplikasi.get('/api/health', (_permintaan, tanggapan) => {
    tanggapan.json({
      status: 'berjalan',
      layanan: 'maggot-bsf-backend',
      waktu: new Date().toISOString(),
    });
  });

  aplikasi.use('/api/auth', ruteAutentikasi);
  aplikasi.use('/api/operator', ruteOperator);
  aplikasi.use('/api/admin', ruteBatch);
  aplikasi.use('/api/admin/master', ruteMasterData);
  aplikasi.use('/api/admin', ruteLimbahMasuk);
  aplikasi.use('/api/admin', ruteAnomali);
  aplikasi.use('/api/admin', ruteModelPrediksi);
  aplikasi.use('/api/manager', ruteLaporanManajer);

  aplikasi.use(halamanTidakDitemukan);
  aplikasi.use(tanganiKesalahan);

  return aplikasi;
}
