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

    const row = db.prepare('SELECT COUNT(*) AS count FROM boys').get() as { count: number };
    if (row.count === 0 && fs.existsSync(config.seedPath)) {
        const seedSql = fs.readFileSync(config.seedPath, 'utf-8');
        db.exec(seedSql);
    }

    const yearsRow = db.prepare('SELECT COUNT(*) AS count FROM years').get() as { count: number };
    if (yearsRow.count === 0) {
        db.prepare('INSERT OR IGNORE INTO years (year) VALUES (2027)').run();
    }

    dbInstance = db;
    return db;
}
