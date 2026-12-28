import { Router } from 'express';
import { getDb } from '../db/connection.js';
import { requireAdmin } from '../middleware/auth.js';
import type { Boy } from '../types/index.js';

export const boysRouter = Router();

const MAX_NAME_LENGTH = 80;

function sanitizeName(raw: unknown): string {
    if (typeof raw !== 'string') return '';
    return raw.replace(/[\u0000-\u001F\u007F]/g, '').replace(/\s+/g, ' ').trim();
}

boysRouter.get('/', (_req, res) => {
    const db = getDb();
    const rows = db
        .prepare('SELECT number AS n, name FROM boys ORDER BY number ASC')
        .all() as unknown as Boy[];
    res.json({ boys: rows });
});

boysRouter.post('/', requireAdmin, (req, res) => {
    const name = sanitizeName(req.body?.name);
    if (!name || name.length > MAX_NAME_LENGTH) {
        res.status(400).json({ error: `اكتب اسم صحيح (بحد أقصى ${MAX_NAME_LENGTH} حرف).` });
        return;
    }

    const db = getDb();
    const maxRow = db.prepare('SELECT COALESCE(MAX(number), 0) AS maxNum FROM boys').get() as {
        maxNum: number;
    };
    const nextNumber = maxRow.maxNum + 1;

    db.prepare('INSERT INTO boys (number, name) VALUES (?, ?)').run(nextNumber, name);
    res.status(201).json({ boy: { n: nextNumber, name } });
});

boysRouter.patch('/:number', requireAdmin, (req, res) => {
    const boyNumber = Number(req.params.number);
    const name = sanitizeName(req.body?.name);

    if (!Number.isInteger(boyNumber) || boyNumber <= 0) {
        res.status(400).json({ error: 'رقم الشبل غير صحيح.' });
        return;
    }
    if (!name || name.length > MAX_NAME_LENGTH) {
        res.status(400).json({ error: `اكتب اسم صحيح (بحد أقصى ${MAX_NAME_LENGTH} حرف).` });
        return;
    }

    const db = getDb();
    const result = db.prepare('UPDATE boys SET name = ? WHERE number = ?').run(name, boyNumber);
    if (result.changes === 0) {
        res.status(404).json({ error: 'الشبل مش موجود.' });
        return;
    }

    res.json({ boy: { n: boyNumber, name } });
});

boysRouter.delete('/:number', requireAdmin, (req, res) => {
    const boyNumber = Number(req.params.number);
    if (!Number.isInteger(boyNumber) || boyNumber <= 0) {
        res.status(400).json({ error: 'رقم الشبل غير صحيح.' });
        return;
    }

    const db = getDb();
    const result = db.prepare('DELETE FROM boys WHERE number = ?').run(boyNumber);
    if (result.changes === 0) {
        res.status(404).json({ error: 'الشبل مش موجود.' });
        return;
    }

    res.json({ deleted: boyNumber });
});
