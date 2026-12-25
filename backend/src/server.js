import { buatAplikasiExpress } from './aplikasi.js';
import { pengaturanLingkungan } from './pengaturan/lingkungan.js';
import { kumpulanKoneksi } from './pengaturan/basisData.js';

const aplikasi = buatAplikasiExpress();

const peladen = aplikasi.listen(pengaturanLingkungan.port, () => {
  console.log(`API Maggot BSF berjalan di http://localhost:${pengaturanLingkungan.port}`);
});

async function matikanSecaraHalus() {
  console.log('Mematikan peladen secara halus...');
  peladen.close(async () => {
    await kumpulanKoneksi.end();
    process.exit(0);
  });
}

process.on('SIGINT', matikanSecaraHalus);
process.on('SIGTERM', matikanSecaraHalus);
