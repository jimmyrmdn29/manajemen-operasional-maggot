import { Router } from 'express';
import { z } from 'zod';
import { jalankanKueri } from '../pengaturan/basisData.js';
import { wajibMasuk, wajibPeran } from '../pengaturan/otorisasi.js';

const ruteMasterData = Router();
ruteMasterData.use(wajibMasuk, wajibPeran('admin'));

ruteMasterData.get('/rooms', async (_permintaan, tanggapan) => {
  const hasil = await jalankanKueri(`SELECT * FROM rooms ORDER BY room_type, name`);
  tanggapan.json(hasil.rows);
});

const skemaRuang = z.object({
  nama: z.string().min(2),
  jenisRuang: z.enum(['hatchery', 'growout']),
  luasMeterPersegi: z.number().positive(),
  suhuCadanganCelsius: z.number().min(0).max(50).default(28.0),
  catatan: z.string().optional(),
});

ruteMasterData.post('/rooms', async (permintaan, tanggapan) => {
  const data = skemaRuang.parse(permintaan.body);
  const hasil = await jalankanKueri(
    `INSERT INTO rooms (name, room_type, area_m2, temp_fallback_c, notes)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING *`,
    [data.nama, data.jenisRuang, data.luasMeterPersegi, data.suhuCadanganCelsius, data.catatan ?? null]
  );
  tanggapan.status(201).json(hasil.rows[0]);
});

ruteMasterData.get('/boxes', async (_permintaan, tanggapan) => {
  const hasil = await jalankanKueri(
    `SELECT kotak.*, ruang.name AS nama_ruang
     FROM boxes kotak
     JOIN rooms ruang ON ruang.id = kotak.room_id
     ORDER BY ruang.name, kotak.code`
  );
  tanggapan.json(hasil.rows);
});

const skemaKotak = z.object({
  idRuang: z.string().uuid(),
  kodeKotak: z.string().min(1),
  luasMeterPersegi: z.number().positive().default(0.5),
});

ruteMasterData.post('/boxes', async (permintaan, tanggapan) => {
  const data = skemaKotak.parse(permintaan.body);
  const kodeQr = `MAGGOT-BOX-${data.kodeKotak.toUpperCase()}`;
  const hasil = await jalankanKueri(
    `INSERT INTO boxes (room_id, code, qr_code, area_m2)
     VALUES ($1, $2, $3, $4)
     RETURNING *`,
    [data.idRuang, data.kodeKotak.toUpperCase(), kodeQr, data.luasMeterPersegi]
  );
  tanggapan.status(201).json(hasil.rows[0]);
});

ruteMasterData.get('/substrates', async (_permintaan, tanggapan) => {
  const hasil = await jalankanKueri(`SELECT * FROM substrates ORDER BY code`);
  tanggapan.json(hasil.rows);
});

ruteMasterData.get('/calibrations', async (_permintaan, tanggapan) => {
  const hasil = await jalankanKueri(
    `SELECT kalibrasi.*, substrat.name AS nama_substrat
     FROM container_calibrations kalibrasi
     JOIN substrates substrat ON substrat.id = kalibrasi.substrate_id
     ORDER BY kalibrasi.effective_from DESC, kalibrasi.created_at DESC
     LIMIT 100`
  );
  tanggapan.json(hasil.rows);
});

const skemaKalibrasi = z.object({
  idSubstrat: z.string().uuid(),
  namaWadah: z.enum(['scoop', 'ember']),
  kilogramPerWadah: z.number().positive(),
  berlakuMulai: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

ruteMasterData.post('/calibrations', async (permintaan, tanggapan) => {
  const data = skemaKalibrasi.parse(permintaan.body);
  const tanggalBerlaku = data.berlakuMulai ?? new Date().toISOString().slice(0, 10);
  const hasil = await jalankanKueri(
    `INSERT INTO container_calibrations (substrate_id, unit_name, kg_per_unit, effective_from, created_by)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING *`,
    [
      data.idSubstrat,
      data.namaWadah,
      data.kilogramPerWadah,
      tanggalBerlaku,
      permintaan.pengguna.idPengguna,
    ]
  );
  tanggapan.status(201).json(hasil.rows[0]);
});

export default ruteMasterData;
