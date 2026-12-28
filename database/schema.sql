-- قاعدة بيانات فريق أشبال ذو النجمين (SQLite)

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS boys (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    number INTEGER NOT NULL UNIQUE,
    name TEXT NOT NULL,
    phone1 TEXT,
    phone2 TEXT,
    avatar_url TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS payments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    boy_number INTEGER NOT NULL,
    year INTEGER NOT NULL,
    month INTEGER NOT NULL CHECK (month >= 0 AND month <= 11),
    status TEXT NOT NULL DEFAULT 'paid' CHECK (status IN ('paid', 'pending')),
    note TEXT,
    receipt_url TEXT,
    paid_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (boy_number, year, month),
    FOREIGN KEY (boy_number) REFERENCES boys(number) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS years (
    year INTEGER PRIMARY KEY CHECK (year >= 2027),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_payments_year ON payments(year);
CREATE INDEX IF NOT EXISTS idx_payments_boy_year ON payments(boy_number, year);
