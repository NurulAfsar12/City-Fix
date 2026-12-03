-- CityFix schema for NeonDB (serverless PostgreSQL)

CREATE TABLE IF NOT EXISTS users (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(150) NOT NULL UNIQUE,
    phone VARCHAR(20),
    secondary_phone VARCHAR(20),
    password TEXT NOT NULL,
    role VARCHAR(20) NOT NULL DEFAULT 'citizen' CHECK (role IN ('citizen', 'admin', 'worker')),
    is_chief_admin BOOLEAN NOT NULL DEFAULT FALSE,
    profile_image VARCHAR(255),
    is_removed BOOLEAN NOT NULL DEFAULT FALSE,
    removed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS categories (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    slug VARCHAR(120) NOT NULL UNIQUE,
    description TEXT,
    icon VARCHAR(50),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS areas (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    slug VARCHAR(120) NOT NULL UNIQUE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS reports (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    category_id INTEGER NOT NULL REFERENCES categories (id) ON DELETE RESTRICT,
    area_id INTEGER REFERENCES areas (id) ON DELETE SET NULL,
    city_corporation VARCHAR(120),
    thana VARCHAR(120),
    ward VARCHAR(20),
    title VARCHAR(255) NOT NULL,
    description TEXT NOT NULL,
    location VARCHAR(500) NOT NULL,
    image VARCHAR(255),
    image_hash VARCHAR(64),
    resolution_image VARCHAR(255),
    status VARCHAR(30) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'in_review', 'assigned', 'in_progress', 'resolved', 'rejected')),
    priority VARCHAR(20) NOT NULL DEFAULT 'medium'
        CHECK (priority IN ('low', 'normal', 'medium', 'high', 'urgent')),
    assigned_worker_id INTEGER REFERENCES users (id) ON DELETE SET NULL,
    auto_assign_at TIMESTAMPTZ,
    assigned_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    resolved_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS assignments (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    report_id INTEGER NOT NULL REFERENCES reports (id) ON DELETE CASCADE,
    worker_id INTEGER NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
    status VARCHAR(20) NOT NULL DEFAULT 'assigned'
        CHECK (status IN ('assigned', 'in_progress', 'completed', 'cancelled')),
    assigned_by INTEGER NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
    notes VARCHAR(2000),
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS worker_categories (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    worker_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    category_id INTEGER NOT NULL REFERENCES categories (id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (worker_id, category_id)
);

CREATE TABLE IF NOT EXISTS worker_areas (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    worker_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    area_id INTEGER NOT NULL REFERENCES areas (id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (worker_id, area_id)
);

CREATE TABLE IF NOT EXISTS worker_thanas (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    worker_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    city_corporation VARCHAR(120) NOT NULL,
    thana VARCHAR(120) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (worker_id, city_corporation, thana)
);

CREATE TABLE IF NOT EXISTS report_updates (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    report_id INTEGER NOT NULL REFERENCES reports (id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
    update_text VARCHAR(2000) NOT NULL,
    status VARCHAR(30),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS notifications (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    report_id INTEGER REFERENCES reports (id) ON DELETE SET NULL,
    title VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    type VARCHAR(50) NOT NULL DEFAULT 'general',
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    read_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Safe upgrade for databases created before the area/location hierarchy feature.
ALTER TABLE reports ADD COLUMN IF NOT EXISTS area_id INTEGER REFERENCES areas (id) ON DELETE SET NULL;
ALTER TABLE reports ADD COLUMN IF NOT EXISTS city_corporation VARCHAR(120);
ALTER TABLE reports ADD COLUMN IF NOT EXISTS thana VARCHAR(120);
ALTER TABLE reports ADD COLUMN IF NOT EXISTS ward VARCHAR(20);
ALTER TABLE reports ADD COLUMN IF NOT EXISTS assigned_worker_id INTEGER REFERENCES users (id) ON DELETE SET NULL;
ALTER TABLE reports ADD COLUMN IF NOT EXISTS auto_assign_at TIMESTAMPTZ;
ALTER TABLE reports ADD COLUMN IF NOT EXISTS assigned_at TIMESTAMPTZ;
ALTER TABLE reports ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ;
ALTER TABLE reports ADD COLUMN IF NOT EXISTS resolution_image VARCHAR(255);
ALTER TABLE reports ADD COLUMN IF NOT EXISTS image_hash VARCHAR(64);

ALTER TABLE users ADD COLUMN IF NOT EXISTS secondary_phone VARCHAR(20);
ALTER TABLE users ADD COLUMN IF NOT EXISTS is_chief_admin BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS is_removed BOOLEAN NOT NULL DEFAULT FALSE;
UPDATE users SET is_chief_admin = TRUE WHERE email = 'admin@cityfix.test' AND role = 'admin';
ALTER TABLE users ADD COLUMN IF NOT EXISTS removed_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS worker_thanas (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    worker_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    city_corporation VARCHAR(120) NOT NULL,
    thana VARCHAR(120) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (worker_id, city_corporation, thana)
);

CREATE INDEX IF NOT EXISTS idx_reports_user_id ON reports (user_id);
CREATE INDEX IF NOT EXISTS idx_reports_category_id ON reports (category_id);
CREATE INDEX IF NOT EXISTS idx_reports_area_id ON reports (area_id);
CREATE INDEX IF NOT EXISTS idx_reports_status ON reports (status);
CREATE INDEX IF NOT EXISTS idx_reports_auto_assign_at ON reports (status, auto_assign_at);
CREATE INDEX IF NOT EXISTS idx_reports_image_hash ON reports (image_hash);
CREATE INDEX IF NOT EXISTS idx_assignments_worker_id ON assignments (worker_id);
CREATE INDEX IF NOT EXISTS idx_assignments_report_id ON assignments (report_id);
CREATE INDEX IF NOT EXISTS idx_worker_categories_worker_id ON worker_categories (worker_id);
CREATE INDEX IF NOT EXISTS idx_worker_categories_category_id ON worker_categories (category_id);
CREATE INDEX IF NOT EXISTS idx_worker_areas_worker_id ON worker_areas (worker_id);
CREATE INDEX IF NOT EXISTS idx_worker_areas_area_id ON worker_areas (area_id);
CREATE INDEX IF NOT EXISTS idx_worker_thanas_worker_id ON worker_thanas (worker_id);
CREATE INDEX IF NOT EXISTS idx_worker_thanas_thana ON worker_thanas (city_corporation, thana);
CREATE INDEX IF NOT EXISTS idx_report_updates_report_id ON report_updates (report_id);
CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON notifications (user_id);
CREATE INDEX IF NOT EXISTS idx_notifications_is_read ON notifications (user_id, is_read);
