import { Router } from 'express';
import { getActiveYear, MAX_YEAR, MIN_YEAR } from '../config.js';
import { store } from '../db/store.js';
import { requireAdmin } from '../middleware/auth.js';

export const yearsRouter = Router();

yearsRouter.get('/', async (_req, res, next) => {
    try {
        const activeYear = getActiveYear();
        await store.ensureYear(activeYear);
        const years = await store.listYears();
        res.json({ currentYear: String(activeYear), years });
    } catch (err) {
        next(err);
    }
});

yearsRouter.post('/', requireAdmin, async (req, res, next) => {
    try {
        const yearNum = Number(req.body?.year);
        if (!Number.isInteger(yearNum) || yearNum < MIN_YEAR || yearNum > MAX_YEAR) {
            res.status(400).json({ error: `السنة لازم تكون رقم صحيح بداية من ${MIN_YEAR}.` });
            return;
        }
        const years = await store.addYear(yearNum);
        res.status(201).json({ year: String(yearNum), years });
    } catch (err) {
        if (err instanceof Error && (err.message === 'DUPLICATE_YEAR' || err.message.includes('duplicate key'))) {
            res.status(409).json({ error: 'السنة موجودة بالفعل.' });
            return;
        }
        next(err);
    }
});

yearsRouter.delete('/:year', requireAdmin, async (req, res, next) => {
    try {
        const yearStr = String(req.params.year ?? '');
        if (!/^\d{4}$/.test(yearStr)) {
            res.status(400).json({ error: 'السنة غير صالحة.' });
            return;
        }
        const years = await store.deleteYear(yearStr);
        res.json({ deleted: yearStr, years });
    } catch (err) {
        if (err instanceof Error) {
            if (err.message === 'MIN_ONE_YEAR' || err.message.includes('At least one year')) {
                res.status(400).json({ error: 'لازم يكون في سنة واحدة على الأقل.' });
                return;
            }
            if (err.message === 'YEAR_NOT_FOUND' || err.message.includes('Year not found')) {
                res.status(404).json({ error: 'السنة غير موجودة.' });
                return;
            }
        }
        next(err);
    }
});
