-- 001_init.sql
-- Schema awal sistem budidaya & prediksi maggot BSF (panen harian)

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Pengaturan sistem (termasuk promotion_mode: manual | auto)
CREATE TABLE IF NOT EXISTS system_settings (
    key         TEXT PRIMARY KEY,
    value_json  JSONB NOT NULL,
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Pengguna (3 aktor manusia: operator, admin, manajer)
CREATE TABLE IF NOT EXISTS users (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    username       TEXT NOT NULL UNIQUE,
    password_hash  TEXT NOT NULL,
    full_name      TEXT NOT NULL,
    role           TEXT NOT NULL CHECK (role IN ('operator', 'admin', 'manajer')),
    is_active      BOOLEAN NOT NULL DEFAULT TRUE,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Ruang budidaya (dipisah hatchery & growout)
CREATE TABLE IF NOT EXISTS rooms (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name             TEXT NOT NULL UNIQUE,
    room_type        TEXT NOT NULL CHECK (room_type IN ('hatchery', 'growout')),
    area_m2          NUMERIC(8,2) NOT NULL CHECK (area_m2 > 0),
    temp_fallback_c  NUMERIC(4,1) NOT NULL DEFAULT 28.0,
    notes            TEXT,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Kotak / biopond pembesaran
CREATE TABLE IF NOT EXISTS boxes (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    room_id     UUID NOT NULL REFERENCES rooms(id) ON DELETE RESTRICT,
    code        TEXT NOT NULL UNIQUE,
    qr_code     TEXT NOT NULL UNIQUE,
    area_m2     NUMERIC(6,2) NOT NULL CHECK (area_m2 > 0),
    status      TEXT NOT NULL DEFAULT 'kosong' CHECK (status IN ('kosong', 'aktif', 'maintenance')),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Kategori makro substrat limbah organik
CREATE TABLE IF NOT EXISTS substrates (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code          TEXT NOT NULL UNIQUE,
    name          TEXT NOT NULL,
    dm_ratio      NUMERIC(4,3) NOT NULL CHECK (dm_ratio > 0 AND dm_ratio <= 1),
    eta_base      NUMERIC(4,3) NOT NULL CHECK (eta_base > 0 AND eta_base <= 1),
    eta_current   NUMERIC(4,3) NOT NULL CHECK (eta_current > 0 AND eta_current <= 1),
    is_active     BOOLEAN NOT NULL DEFAULT TRUE,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Riwayat kalibrasi wadah (scoop / ember -> kg)
CREATE TABLE IF NOT EXISTS container_calibrations (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    substrate_id    UUID NOT NULL REFERENCES substrates(id) ON DELETE RESTRICT,
    unit_name       TEXT NOT NULL CHECK (unit_name IN ('scoop', 'ember')),
    kg_per_unit     NUMERIC(6,3) NOT NULL CHECK (kg_per_unit > 0),
    effective_from  DATE NOT NULL DEFAULT CURRENT_DATE,
    created_by      UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_calibrations_lookup
    ON container_calibrations (substrate_id, unit_name, effective_from DESC);

-- 7. Log limbah organik masuk harian (timbangan gerbang/gudang)
CREATE TABLE IF NOT EXISTS inbound_waste_logs (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    log_date       DATE NOT NULL,
    substrate_id   UUID NOT NULL REFERENCES substrates(id) ON DELETE RESTRICT,
    supplier_name  TEXT NOT NULL DEFAULT 'umum',
    weight_kg      NUMERIC(10,2) NOT NULL CHECK (weight_kg > 0),
    created_by     UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_inbound_date ON inbound_waste_logs (log_date DESC);

-- 8. Rekonsiliasi harian: limbah aktual terpakai vs estimasi scoop operator
CREATE TABLE IF NOT EXISTS daily_reconciliations (
    id                        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    log_date                  DATE NOT NULL UNIQUE,
    total_inbound_kg          NUMERIC(10,2) NOT NULL DEFAULT 0,
    total_prev_stock_kg       NUMERIC(10,2) NOT NULL DEFAULT 0,
    total_remaining_stock_kg  NUMERIC(10,2) NOT NULL DEFAULT 0,
    total_used_actual_kg      NUMERIC(10,2) NOT NULL DEFAULT 0,
    total_scoop_est_kg        NUMERIC(10,2) NOT NULL DEFAULT 0,
    bias_ratio                NUMERIC(6,3),
    status                    TEXT NOT NULL CHECK (status IN ('ok', 'warning', 'reviewed')),
    created_at                TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. Log suhu ruang (1x/hari per ruang, atau fallback/sensor)
CREATE TABLE IF NOT EXISTS room_climate_logs (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    room_id      UUID NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
    log_date     DATE NOT NULL,
    temp_avg_c   NUMERIC(4,1) NOT NULL CHECK (temp_avg_c >= 0 AND temp_avg_c <= 60),
    rh_avg_pct   NUMERIC(4,1) CHECK (rh_avg_pct IS NULL OR (rh_avg_pct >= 0 AND rh_avg_pct <= 100)),
    source       TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'fallback', 'sensor')),
    recorded_by  UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (room_id, log_date)
);

-- 10. Batch budidaya (mulai dari telur -> target panen maggot basah sebelum prepupa)
CREATE TABLE IF NOT EXISTS batches (
    id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    batch_code             TEXT NOT NULL UNIQUE,
    hatchery_room_id       UUID NOT NULL REFERENCES rooms(id) ON DELETE RESTRICT,
    box_id                 UUID REFERENCES boxes(id) ON DELETE RESTRICT,
    egg_date               DATE NOT NULL,
    egg_weight_g           NUMERIC(8,2) NOT NULL CHECK (egg_weight_g > 0),
    hatch_date             DATE,
    hatch_quality          TEXT CHECK (hatch_quality IN ('baik', 'sedang', 'kurang')),
    hatch_factor           NUMERIC(4,3) NOT NULL DEFAULT 1.000 CHECK (hatch_factor > 0 AND hatch_factor <= 1.2),
    status                 TEXT NOT NULL DEFAULT 'inkubasi'
                           CHECK (status IN ('inkubasi', 'aktif', 'siap_panen', 'panen', 'dikonfirmasi', 'dikoreksi', 'gagal')),
    harvest_date           DATE,
    harvest_weight_kg      NUMERIC(8,2) CHECK (harvest_weight_kg IS NULL OR harvest_weight_kg >= 0),
    harvest_quality        TEXT CHECK (harvest_quality IN ('normal', 'kurang', 'gagal')),
    is_anomaly             BOOLEAN NOT NULL DEFAULT FALSE,
    exclude_from_training  BOOLEAN NOT NULL DEFAULT FALSE,
    notes                  TEXT,
    created_by             UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_batches_status ON batches (status);
CREATE INDEX IF NOT EXISTS idx_batches_box ON batches (box_id);

-- 11. Log pemberian pakan (idempoten via client_uuid untuk offline sync mobile)
CREATE TABLE IF NOT EXISTS feeding_logs (
    id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    client_uuid           UUID NOT NULL UNIQUE,
    batch_id              UUID NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
    substrate_id          UUID NOT NULL REFERENCES substrates(id) ON DELETE RESTRICT,
    source_inbound_id     UUID REFERENCES inbound_waste_logs(id) ON DELETE SET NULL,
    container_unit        TEXT NOT NULL CHECK (container_unit IN ('scoop', 'ember')),
    container_count       NUMERIC(6,2) NOT NULL CHECK (container_count > 0),
    kg_per_unit_snapshot  NUMERIC(6,3) NOT NULL CHECK (kg_per_unit_snapshot > 0),
    est_weight_kg         NUMERIC(8,2) NOT NULL CHECK (est_weight_kg > 0),
    fed_at                TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_by            UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_feeding_batch ON feeding_logs (batch_id);
CREATE INDEX IF NOT EXISTS idx_feeding_fed_at ON feeding_logs (fed_at DESC);

-- 12. Versi model prediksi (mechanistic | calibrated | hybrid_ml)
CREATE TABLE IF NOT EXISTS model_versions (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    version          TEXT NOT NULL UNIQUE,
    stage            TEXT NOT NULL CHECK (stage IN ('mechanistic', 'calibrated', 'hybrid_ml')),
    params_json      JSONB NOT NULL,
    mae_date_days    NUMERIC(6,2),
    mape_weight_pct  NUMERIC(6,2),
    mae_weight_kg    NUMERIC(8,2),
    rmse_weight_kg   NUMERIC(8,2),
    n_train_batches  INTEGER NOT NULL DEFAULT 0,
    is_active        BOOLEAN NOT NULL DEFAULT FALSE,
    is_shadow        BOOLEAN NOT NULL DEFAULT FALSE,
    trained_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 13. Snapshot prediksi harian per batch
CREATE TABLE IF NOT EXISTS batch_predictions (
    id                           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    batch_id                     UUID NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
    model_version_id             UUID NOT NULL REFERENCES model_versions(id) ON DELETE RESTRICT,
    as_of_date                   DATE NOT NULL,
    gdd_hatch_acc                NUMERIC(8,2) NOT NULL DEFAULT 0,
    gdd_growout_acc              NUMERIC(8,2) NOT NULL DEFAULT 0,
    predicted_harvest_date       DATE NOT NULL,
    date_margin_days             INTEGER NOT NULL DEFAULT 2,
    current_feed_kg              NUMERIC(10,2) NOT NULL DEFAULT 0,
    projected_remaining_feed_kg  NUMERIC(10,2) NOT NULL DEFAULT 0,
    predicted_weight_kg          NUMERIC(8,2) NOT NULL DEFAULT 0,
    weight_low_kg                NUMERIC(8,2) NOT NULL DEFAULT 0,
    weight_high_kg               NUMERIC(8,2) NOT NULL DEFAULT 0,
    data_quality_flag            TEXT NOT NULL DEFAULT 'normal',
    created_at                   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (batch_id, model_version_id, as_of_date)
);
CREATE INDEX IF NOT EXISTS idx_predictions_date ON batch_predictions (predicted_harvest_date);

-- 14. Antrean anomali untuk verifikasi Admin
CREATE TABLE IF NOT EXISTS anomalies (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ref_type      TEXT NOT NULL CHECK (ref_type IN ('batch', 'feeding', 'reconciliation', 'climate')),
    ref_id        TEXT NOT NULL,
    anomaly_type  TEXT NOT NULL,
    message       TEXT NOT NULL,
    status        TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'confirmed', 'corrected', 'ignored')),
    resolved_by   UUID REFERENCES users(id) ON DELETE SET NULL,
    resolved_at   TIMESTAMPTZ,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_anomalies_status ON anomalies (status);

-- 15. Audit log
CREATE TABLE IF NOT EXISTS audit_logs (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_id     UUID REFERENCES users(id) ON DELETE SET NULL,
    entity_type  TEXT NOT NULL,
    entity_id    TEXT NOT NULL,
    action       TEXT NOT NULL,
    before_json  JSONB,
    after_json   JSONB,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs (created_at DESC);
