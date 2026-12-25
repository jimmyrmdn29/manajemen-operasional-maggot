# Python ML Worker — Tahap 3 (Hybrid Residual ML)

Folder ini disiapkan untuk worker/service Python (`scikit-learn` / `lightgbm` / `pandas`) ketika jumlah batch bersih di PostgreSQL sudah mencapai `>= 150` batch.

## Rencana Tanggung Jawab
1. Membaca batch bersih (`exclude_from_training = false`, `harvest_quality = 'normal'`) dari PostgreSQL.
2. Melakukan *chronological split* (80% data terlama latih, 20% terbaru uji).
3. Melatih model koreksi residual (`aktual - prediksi_mekanistik`).
4. Menyimpan kandidat versi model baru ke tabel `model_versions` dengan `is_shadow = true` beserta metrik `mae_date_days`, `mape_weight_pct`, `mae_weight_kg`, dan `rmse_weight_kg`.
5. Mengikuti konfigurasi `system_settings.promotion_mode` (`manual` default / `auto` dengan guardrail).
