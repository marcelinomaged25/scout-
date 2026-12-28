import { Router } from 'express';
import { config, MAX_YEAR, MIN_YEAR } from '../config.js';
import { store } from '../db/store.js';
import { requireAdmin } from '../middleware/auth.js';

export const paymentsRouter = Router();

paymentsRouter.get('/', async (req, res, next) => {
    try {
        const yearParam = req.query.year;
        if (yearParam !== undefined) {
            const year = Number(yearParam);
            if (!Number.isInteger(year) || year < MIN_YEAR || year > MAX_YEAR) {
                res.status(400).json({ error: 'السنة غير صحيحة.' });
                return;
            }
            const records = await store.getYearRecords(year);
            res.json({ year: String(year), records });
            return;
        }

        const records = await store.getAllRecords();
        res.json({ records });
    } catch (err) {
        next(err);
    }
});

paymentsRouter.post('/toggle', requireAdmin, async (req, res, next) => {
    try {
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

        const result = await store.togglePayment(boyNumber, year, month);
        res.json({
            boyNumber,
            year: String(year),
            month,
            paid: result.paid,
            months: result.months,
        });
    } catch (err) {
        if (err instanceof Error && (err.message === 'BOY_NOT_FOUND' || err.message.includes('Boy not found'))) {
            res.status(404).json({ error: 'الشبل مش موجود.' });
            return;
        }
        next(err);
    }
});

paymentsRouter.get('/backup', requireAdmin, async (_req, res, next) => {
    try {
        const records = await store.getAllRecords();
        res.json({ records });
    } catch (err) {
        next(err);
    }
});

paymentsRouter.post('/restore', requireAdmin, async (req, res, next) => {
    try {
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
                            (m): m is number =>
                                typeof m === 'number' && Number.isInteger(m) && m >= 0 && m < config.months.length,
                        ),
                    ),
                ];
                for (const m of uniqueMonths) {
                    parsed.push({ year: yearNum, boyNumber: boyNum, month: m });
                }
            }
        }

        const records = await store.restorePayments(raw as Record<string, unknown>, parsed);
        res.json({ restored: true, records });
    } catch (err) {
        next(err);
    }
});
