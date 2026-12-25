import { Router } from 'express';
import { z } from 'zod';
import { jalankanKueri } from '../pengaturan/basisData.js';
import { wajibMasuk, wajibPeran } from '../pengaturan/otorisasi.js';

const ruteAnomali = Router();
ruteAnomali.use(wajibMasuk, wajibPeran('admin'));

ruteAnomali.get('/anomalies', async (_permintaan, tanggapan) => {
  const hasil = await jalankanKueri(
    `SELECT anomali.*, pengguna.full_name AS nama_penyelesai
     FROM anomalies anomali
     LEFT JOIN users pengguna ON pengguna.id = anomali.resolved_by
     ORDER BY (anomali.status = 'open') DESC, anomali.created_at DESC
     LIMIT 100`
  );
  tanggapan.json(hasil.rows);
});

const skemaSelesaikanAnomali = z.object({
  status: z.enum(['confirmed', 'corrected', 'ignored']),
});

ruteAnomali.patch('/anomalies/:id', async (permintaan, tanggapan) => {
  const { status } = skemaSelesaikanAnomali.parse(permintaan.body);
  const hasil = await jalankanKueri(
    `UPDATE anomalies
     SET status = $1,
         resolved_by = $2,
         resolved_at = NOW()
     WHERE id = $3
     RETURNING *`,
    [status, permintaan.pengguna.idPengguna, permintaan.params.id]
  );
  if (!hasil.rows[0]) {
    return tanggapan.status(404).json({ error: 'Catatan anomali tidak ditemukan.' });
  }
  await jalankanKueri(
    `INSERT INTO audit_logs (actor_id, entity_type, entity_id, action, after_json)
     VALUES ($1, 'anomalies', $2, 'verifikasi_anomali', $3::jsonb)`,
    [permintaan.pengguna.idPengguna, permintaan.params.id, JSON.stringify({ status })]
  );
  return tanggapan.json(hasil.rows[0]);
});

export default ruteAnomali;
