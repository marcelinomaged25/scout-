import { Router } from 'express';
import { getDb } from '../db/connection.js';
import { requireAdmin } from '../middleware/auth.js';

export const yearsRouter = Router();

const MIN_YEAR = 2027;
const MAX_YEAR = 2100;

function listYears(): string[] {
    const db = getDb();
    const rows = db.prepare('SELECT year FROM years ORDER BY year ASC').all() as Array<{ year: number }>;
    return rows.map((r) => String(r.year));
}

yearsRouter.get('/', (_req, res) => {
    res.json({ years: listYears() });
});

yearsRouter.post('/', requireAdmin, (req, res) => {
    const yearNum = Number(req.body?.year);
    if (!Number.isInteger(yearNum) || yearNum < MIN_YEAR || yearNum > MAX_YEAR) {
        res.status(400).json({ error: `السنة لازم تكون رقم صحيح بداية من ${MIN_YEAR}.` });
        return;
    }

    const db = getDb();
    const existing = db.prepare('SELECT year FROM years WHERE year = ?').get(yearNum);
    if (existing) {
        res.status(409).json({ error: `سنة ${yearNum} موجودة بالفعل.` });
        return;
    }

    db.prepare('INSERT INTO years (year) VALUES (?)').run(yearNum);
    res.status(201).json({ year: String(yearNum), years: listYears() });
});

yearsRouter.delete('/:year', requireAdmin, (req, res) => {
    const yearNum = Number(req.params.year);
    if (!Number.isInteger(yearNum)) {
        res.status(400).json({ error: 'السنة غير صالحة.' });
        return;
    }

    const current = listYears();
    if (!current.includes(String(yearNum))) {
        res.status(404).json({ error: 'السنة غير موجودة.' });
        return;
    }

    if (current.length <= 1) {
        res.status(400).json({ error: 'لازم يكون في سنة واحدة على الأقل.' });
        return;
    }

    const db = getDb();
    db.exec('BEGIN');
    try {
        db.prepare('DELETE FROM payments WHERE year = ?').run(yearNum);
        db.prepare('DELETE FROM years WHERE year = ?').run(yearNum);
        db.exec('COMMIT');
    } catch (err) {
        db.exec('ROLLBACK');
        throw err;
    }

    res.json({ deleted: String(yearNum), years: listYears() });
});
