import pg from 'pg';
import { pengaturanLingkungan } from './lingkungan.js';

const { Pool } = pg;

export const kumpulanKoneksi = new Pool({
  connectionString: pengaturanLingkungan.alamatBasisData,
});

kumpulanKoneksi.on('error', (kesalahan) => {
  console.error('Kesalahan tak terduga pada koneksi PostgreSQL:', kesalahan);
  process.exit(-1);
});

export const jalankanKueri = (teksSql, parameter) =>
  kumpulanKoneksi.query(teksSql, parameter);

export async function jalankanTransaksi(fungsiTransaksi) {
  const klienBasisData = await kumpulanKoneksi.connect();
  try {
    await klienBasisData.query('BEGIN');
    const hasilTransaksi = await fungsiTransaksi(klienBasisData);
    await klienBasisData.query('COMMIT');
    return hasilTransaksi;
  } catch (kesalahan) {
    await klienBasisData.query('ROLLBACK');
    throw kesalahan;
  } finally {
    klienBasisData.release();
  }
}
