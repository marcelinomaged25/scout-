import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { config } from '../config.js';

let dbInstance: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
    if (dbInstance) return dbInstance;

    const dbDir = path.dirname(config.dbPath);
    if (!fs.existsSync(dbDir)) {
        fs.mkdirSync(dbDir, { recursive: true });
    }

    const db = new DatabaseSync(config.dbPath);
    db.exec('PRAGMA foreign_keys = ON;');
    db.exec('PRAGMA journal_mode = WAL;');

    const schemaSql = fs.readFileSync(config.schemaPath, 'utf-8');
    db.exec(schemaSql);

    // Safe migration for existing local SQLite databases
    const boyCols = db.prepare('PRAGMA table_info(boys)').all() as Array<{ name: string }>;
    const boyColNames = new Set(boyCols.map((c) => c.name));
    if (!boyColNames.has('phone1')) {
        db.exec('ALTER TABLE boys ADD COLUMN phone1 TEXT');
    }
    if (!boyColNames.has('phone2')) {
        db.exec('ALTER TABLE boys ADD COLUMN phone2 TEXT');
    }
    if (!boyColNames.has('avatar_url')) {
        db.exec('ALTER TABLE boys ADD COLUMN avatar_url TEXT');
    }

    const cols = db.prepare('PRAGMA table_info(payments)').all() as Array<{ name: string }>;
    const colNames = new Set(cols.map((c) => c.name));
    if (!colNames.has('status')) {
        db.exec("ALTER TABLE payments ADD COLUMN status TEXT NOT NULL DEFAULT 'paid'");
    }
    if (!colNames.has('note')) {
        db.exec('ALTER TABLE payments ADD COLUMN note TEXT');
    }
    if (!colNames.has('receipt_url')) {
        db.exec('ALTER TABLE payments ADD COLUMN receipt_url TEXT');
    }
    if (!colNames.has('payment_method')) {
        db.exec("ALTER TABLE payments ADD COLUMN payment_method TEXT NOT NULL DEFAULT 'cash'");
    }
    if (!colNames.has('recorded_by')) {
        db.exec('ALTER TABLE payments ADD COLUMN recorded_by TEXT');
    }

    const expCols = db.prepare('PRAGMA table_info(expenses)').all() as Array<{ name: string }>;
    const expColNames = new Set(expCols.map((c) => c.name));
    if (!expColNames.has('kind')) {
        db.exec("ALTER TABLE expenses ADD COLUMN kind TEXT NOT NULL DEFAULT 'expense'");
    }

    const row = db.prepare('SELECT COUNT(*) AS count FROM boys').get() as { count: number };
    if (row.count === 0 && fs.existsSync(config.seedPath)) {
        const seedSql = fs.readFileSync(config.seedPath, 'utf-8');
        db.exec(seedSql);
    }

    const yearsRow = db.prepare('SELECT COUNT(*) AS count FROM years').get() as { count: number };
    if (yearsRow.count === 0) {
        db.prepare('INSERT OR IGNORE INTO years (year) VALUES (2027)').run();
    }

    const leadersRow = db.prepare('SELECT COUNT(*) AS count FROM leaders').get() as { count: number };
    if (leadersRow.count === 0) {
        db.prepare("INSERT OR IGNORE INTO leaders (name, code, role, active) VALUES ('ماريسيلينو ماجد', ?, 'owner', 1)").run(
            config.adminCode,
        );
    }

    dbInstance = db;
    return db;
}
