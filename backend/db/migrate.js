import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { kumpulanKoneksi } from '../src/pengaturan/basisData.js';

const direktoriSaatIni = path.dirname(fileURLToPath(import.meta.url));

async function jalankanMigrasi() {
  const direktoriMigrasi = path.join(direktoriSaatIni, 'migrations');
  const daftarBerkas = (await fs.readdir(direktoriMigrasi))
    .filter((nama) => nama.endsWith('.sql'))
    .sort();

  await kumpulanKoneksi.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      filename   TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  for (const namaBerkas of daftarBerkas) {
    const sudahDiterapkan = await kumpulanKoneksi.query(
      'SELECT 1 FROM schema_migrations WHERE filename = $1',
      [namaBerkas]
    );
    if (sudahDiterapkan.rowCount > 0) {
      console.log(`lewat: ${namaBerkas}`);
      continue;
    }

    const isiSql = await fs.readFile(path.join(direktoriMigrasi, namaBerkas), 'utf8');
    const klienBasisData = await kumpulanKoneksi.connect();
    try {
      await klienBasisData.query('BEGIN');
      await klienBasisData.query(isiSql);
      await klienBasisData.query('INSERT INTO schema_migrations (filename) VALUES ($1)', [
        namaBerkas,
      ]);
      await klienBasisData.query('COMMIT');
      console.log(`diterapkan: ${namaBerkas}`);
    } catch (kesalahan) {
      await klienBasisData.query('ROLLBACK');
      throw kesalahan;
    } finally {
      klienBasisData.release();
    }
  }
}

jalankanMigrasi()
  .then(() => {
    console.log('Semua migrasi selesai.');
  })
  .catch((kesalahan) => {
    console.error('Migrasi gagal:', kesalahan);
    process.exitCode = 1;
  })
  .finally(() => kumpulanKoneksi.end());
