import { Router } from 'express';
import { config, MAX_YEAR, MIN_YEAR } from '../config.js';
import { getDb } from '../db/connection.js';
import { requireAdmin } from '../middleware/auth.js';
import type { Records, YearRecords } from '../types/index.js';

export const paymentsRouter = Router();

function getYearRecords(year: number): YearRecords {
    const db = getDb();
    const rows = db
        .prepare('SELECT boy_number, month FROM payments WHERE year = ? ORDER BY boy_number ASC, month ASC')
        .all(year) as { boy_number: number; month: number }[];

    const out: YearRecords = {};
    for (const row of rows) {
        const key = String(row.boy_number);
        if (!out[key]) out[key] = [];
        out[key].push(row.month);
    }
    return out;
}

function getAllRecords(): Records {
    const db = getDb();
    const rows = db
        .prepare('SELECT year, boy_number, month FROM payments ORDER BY year ASC, boy_number ASC, month ASC')
        .all() as { year: number; boy_number: number; month: number }[];

    const out: Records = {};
    for (const row of rows) {
        const y = String(row.year);
        const b = String(row.boy_number);
        if (!out[y]) out[y] = {};
        if (!out[y][b]) out[y][b] = [];
        out[y][b].push(row.month);
    }
    return out;
}

paymentsRouter.get('/', (req, res) => {
    const yearParam = req.query.year;
    if (yearParam !== undefined) {
        const year = Number(yearParam);
        if (!Number.isInteger(year) || year < MIN_YEAR || year > MAX_YEAR) {
            res.status(400).json({ error: 'السنة غير صحيحة.' });
            return;
        }
        res.json({ year: String(year), records: getYearRecords(year) });
        return;
    }

    res.json({ records: getAllRecords() });
});

paymentsRouter.post('/toggle', requireAdmin, (req, res) => {
    const boyNumber = Number(req.body?.boyNumber);
    const year = Number(req.body?.year);
    const month = Number(req.body?.month);

    if (!Number.isInteger(boyNumber) || boyNumber <= 0) {
        res.status(400).json({ error: 'رقم الشبل غير صحيح.' });
        return;
    }
    if (!Number.isInteger(year) || year < MIN_YEAR || year > MAX_YEAR) {
        res.status(400).json({ error: 'السنة غير صحيحة.' });
        return;
    }
    if (!Number.isInteger(month) || month < 0 || month >= config.months.length) {
        res.status(400).json({ error: 'الشهر غير صحيح.' });
        return;
    }

    const db = getDb();
    const boyExists = db.prepare('SELECT 1 FROM boys WHERE number = ?').get(boyNumber);
    if (!boyExists) {
        res.status(404).json({ error: 'الشبل مش موجود.' });
        return;
    }

    const existing = db
        .prepare('SELECT id FROM payments WHERE boy_number = ? AND year = ? AND month = ?')
        .get(boyNumber, year, month) as { id: number } | undefined;

    let paid: boolean;
    if (existing) {
        db.prepare('DELETE FROM payments WHERE id = ?').run(existing.id);
        paid = false;
    } else {
        db.prepare('INSERT INTO payments (boy_number, year, month) VALUES (?, ?, ?)').run(boyNumber, year, month);
        paid = true;
    }

    const boyMonths = (
        db
            .prepare('SELECT month FROM payments WHERE boy_number = ? AND year = ? ORDER BY month ASC')
            .all(boyNumber, year) as { month: number }[]
    ).map((r) => r.month);

    res.json({ boyNumber, year: String(year), month, paid, months: boyMonths });
});

paymentsRouter.get('/backup', requireAdmin, (_req, res) => {
    res.json({ records: getAllRecords() });
});

paymentsRouter.post('/restore', requireAdmin, (req, res) => {
    const raw = req.body?.records;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
        res.status(400).json({ error: 'النسخة مش صالحة. الصق النص كامل زي ما هو.' });
        return;
    }

    const parsed: { year: number; boyNumber: number; month: number }[] = [];
    for (const [yearStr, boysMap] of Object.entries(raw as Record<string, unknown>)) {
        if (!/^\d{4}$/.test(yearStr)) {
            res.status(400).json({ error: 'النسخة مش صالحة. صيغة السنة غير صحيحة.' });
            return;
        }
        if (!boysMap || typeof boysMap !== 'object' || Array.isArray(boysMap)) {
            res.status(400).json({ error: 'النسخة مش صالحة.' });
            return;
        }
        const yearNum = Number(yearStr);
        if (yearNum < MIN_YEAR || yearNum > MAX_YEAR) {
            res.status(400).json({ error: `السنين المسموح بيها بداية من ${MIN_YEAR}.` });
            return;
        }
        for (const [boyKey, months] of Object.entries(boysMap as Record<string, unknown>)) {
            if (!/^\d{1,3}$/.test(boyKey) || !Array.isArray(months)) {
                res.status(400).json({ error: 'النسخة مش صالحة.' });
                return;
            }
            const boyNum = Number(boyKey);
            const uniqueMonths = [
                ...new Set(
                    months.filter(
                        (m): m is number => typeof m === 'number' && Number.isInteger(m) && m >= 0 && m < config.months.length,
                    ),
                ),
            ];
            for (const m of uniqueMonths) {
                parsed.push({ year: yearNum, boyNumber: boyNum, month: m });
            }
        }
    }

    const db = getDb();
    const validBoys = new Set(
        (db.prepare('SELECT number FROM boys').all() as { number: number }[]).map((r) => r.number),
    );

    db.exec('BEGIN');
    try {
        db.exec('DELETE FROM payments');
        const insertYearStmt = db.prepare('INSERT OR IGNORE INTO years (year) VALUES (?)');
        const insertStmt = db.prepare(
            'INSERT OR IGNORE INTO payments (boy_number, year, month) VALUES (?, ?, ?)',
        );
        for (const entry of parsed) {
            if (validBoys.has(entry.boyNumber)) {
                insertYearStmt.run(entry.year);
                insertStmt.run(entry.boyNumber, entry.year, entry.month);
            }
        }
        db.exec('COMMIT');
    } catch (err) {
        db.exec('ROLLBACK');
        throw err;
    }

    res.json({ restored: true, records: getAllRecords() });
});
