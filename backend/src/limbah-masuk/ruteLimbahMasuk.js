import { Router } from 'express';
import { z } from 'zod';
import { jalankanKueri } from '../pengaturan/basisData.js';
import { wajibMasuk, wajibPeran } from '../pengaturan/otorisasi.js';
import { jalankanRekonsiliasiLimbahHarian } from './rekonsiliasiHarian.js';

const ruteLimbahMasuk = Router();
ruteLimbahMasuk.use(wajibMasuk, wajibPeran('admin'));

const skemaLimbahMasuk = z.object({
  tanggalCatatan: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  idSubstrat: z.string().uuid(),
  namaPemasok: z.string().min(1).default('Umum'),
  beratKilogram: z.number().positive(),
});

ruteLimbahMasuk.get('/inbound-waste', async (_permintaan, tanggapan) => {
  const hasil = await jalankanKueri(
    `SELECT limbah.*, substrat.name AS nama_substrat
     FROM inbound_waste_logs limbah
     JOIN substrates substrat ON substrat.id = limbah.substrate_id
     ORDER BY limbah.log_date DESC, limbah.created_at DESC
     LIMIT 100`
  );
  tanggapan.json(hasil.rows);
});

ruteLimbahMasuk.post('/inbound-waste', async (permintaan, tanggapan) => {
  const data = skemaLimbahMasuk.parse(permintaan.body);
  const hasil = await jalankanKueri(
    `INSERT INTO inbound_waste_logs (log_date, substrate_id, supplier_name, weight_kg, created_by)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING *`,
    [
      data.tanggalCatatan,
      data.idSubstrat,
      data.namaPemasok,
      data.beratKilogram,
      permintaan.pengguna.idPengguna,
    ]
  );
  tanggapan.status(201).json(hasil.rows[0]);
});

ruteLimbahMasuk.get('/reconciliations', async (_permintaan, tanggapan) => {
  const hasil = await jalankanKueri(
    `SELECT * FROM daily_reconciliations ORDER BY log_date DESC LIMIT 30`
  );
  tanggapan.json(hasil.rows);
});

const skemaRekonsiliasi = z.object({
  tanggalCatatan: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  sisaStokKilogram: z.number().min(0).default(0),
});

ruteLimbahMasuk.post('/reconciliations/run', async (permintaan, tanggapan) => {
  const data = skemaRekonsiliasi.parse(permintaan.body);
  const hasil = await jalankanRekonsiliasiLimbahHarian(
    data.tanggalCatatan,
    data.sisaStokKilogram
  );
  tanggapan.json(hasil);
});

export default ruteLimbahMasuk;
