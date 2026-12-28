import { Router } from 'express';
import { config, getActiveYear, MAX_YEAR, MIN_YEAR } from '../config.js';
import { store } from '../db/store.js';
import { requireAdmin } from '../middleware/auth.js';

export const paymentsRouter = Router();

const SUBMIT_WINDOW_MS = 1000 * 60 * 15;
const MAX_SUBMITS = 20;
const submitAttempts = new Map<string, { count: number; resetAt: number }>();

function checkSubmitRateLimit(ip: string): boolean {
    const now = Date.now();
    const rec = submitAttempts.get(ip);
    if (!rec || now > rec.resetAt) {
        submitAttempts.set(ip, { count: 1, resetAt: now + SUBMIT_WINDOW_MS });
        return true;
    }
    if (rec.count >= MAX_SUBMITS) return false;
    rec.count += 1;
    return true;
}

function parseMonths(raw: unknown): number[] {
    if (!Array.isArray(raw)) return [];
    return [
        ...new Set(
            raw.filter(
                (m): m is number =>
                    typeof m === 'number' && Number.isInteger(m) && m >= 0 && m < config.months.length,
            ),
        ),
    ].sort((a, b) => a - b);
}

function sanitizeNote(raw: unknown): string | null {
    if (typeof raw !== 'string') return null;
    const clean = raw.replace(/[\u0000-\u001F\u007F]/g, '').replace(/\s+/g, ' ').trim().slice(0, 120);
    return clean || null;
}

function parseReceiptUrl(raw: unknown): { valid: boolean; value: string | null } {
    if (raw === undefined || raw === null || raw === '') {
        return { valid: true, value: null };
    }
    if (typeof raw !== 'string') {
        return { valid: false, value: null };
    }
    const trimmed = raw.trim();
    if (!trimmed) {
        return { valid: true, value: null };
    }
    if (trimmed.length > 500 || /[\u0000-\u001F\u007F\s]/.test(trimmed)) {
        return { valid: false, value: null };
    }
    if (!trimmed.startsWith('https://') && !trimmed.startsWith('/api/receipts/file/')) {
        return { valid: false, value: null };
    }
    return { valid: true, value: trimmed };
}

paymentsRouter.get('/', async (req, res, next) => {
    try {
        const yearParam = req.query.year;
        if (yearParam !== undefined) {
            const year = Number(yearParam);
            if (!Number.isInteger(year) || year < MIN_YEAR || year > MAX_YEAR) {
                res.status(400).json({ error: 'السنة غير صحيحة.' });
                return;
            }
            const { paid, pending } = await store.getYearPayments(year);
            res.json({ year: String(year), records: paid, pending });
            return;
        }

        const records = await store.getAllRecords();
        res.json({ records });
    } catch (err) {
        next(err);
    }
});

paymentsRouter.get('/history/:boyNumber', async (req, res, next) => {
    try {
        const boyNumber = Number(req.params.boyNumber);
        if (!Number.isInteger(boyNumber) || boyNumber <= 0) {
            res.status(400).json({ error: 'رقم الفرد غير صحيح.' });
            return;
        }
        const activeYear = getActiveYear();
        const history = await store.getBoyHistory(boyNumber, activeYear);
        res.json({ boyNumber, currentYear: String(activeYear), history });
    } catch (err) {
        next(err);
    }
});

paymentsRouter.post('/submit', async (req, res, next) => {
    try {
        const ip = req.ip ?? 'unknown';
        if (!checkSubmitRateLimit(ip)) {
            res.status(429).json({ error: 'طلبات كثيرة. استنى شوية وجرّب تاني.' });
            return;
        }

        const boyNumber = Number(req.body?.boyNumber);
        const year = Number(req.body?.year);
        const months = parseMonths(req.body?.months);
        const note = sanitizeNote(req.body?.note);
        const receiptParsed = parseReceiptUrl(req.body?.receiptUrl);

        if (!Number.isInteger(boyNumber) || boyNumber <= 0) {
            res.status(400).json({ error: 'رقم الشبل غير صحيح.' });
            return;
        }
        if (!Number.isInteger(year) || year < MIN_YEAR || year > MAX_YEAR) {
            res.status(400).json({ error: 'السنة غير صحيحة.' });
            return;
        }
        if (months.length === 0) {
            res.status(400).json({ error: 'اختار شهر واحد على الأقل.' });
            return;
        }
        if (!receiptParsed.valid) {
            res.status(400).json({ error: 'رابط صورة الإيصال غير صحيح.' });
            return;
        }

        const pendingMonths = await store.submitPending(
            boyNumber,
            year,
            months,
            note,
            receiptParsed.value,
        );
        res.status(201).json({ boyNumber, year: String(year), pendingMonths });
    } catch (err) {
        if (err instanceof Error && (err.message === 'BOY_NOT_FOUND' || err.message.includes('Boy not found'))) {
            res.status(404).json({ error: 'الشبل مش موجود.' });
            return;
        }
        next(err);
    }
});

paymentsRouter.get('/pending', requireAdmin, async (_req, res, next) => {
    try {
        const requests = await store.listPendingRequests();
        res.json({ requests });
    } catch (err) {
        next(err);
    }
});

paymentsRouter.post('/pending/approve', requireAdmin, async (req, res, next) => {
    try {
        const boyNumber = Number(req.body?.boyNumber);
        const year = Number(req.body?.year);
        const months = parseMonths(req.body?.months);

        if (!Number.isInteger(boyNumber) || boyNumber <= 0 || !Number.isInteger(year) || months.length === 0) {
            res.status(400).json({ error: 'بيانات الطلب غير صحيحة.' });
            return;
        }

        const paidMonths = await store.approvePending(boyNumber, year, months);
        res.json({ boyNumber, year: String(year), paidMonths });
    } catch (err) {
        next(err);
    }
});

paymentsRouter.post('/pending/reject', requireAdmin, async (req, res, next) => {
    try {
        const boyNumber = Number(req.body?.boyNumber);
        const year = Number(req.body?.year);
        const months = parseMonths(req.body?.months);

        if (!Number.isInteger(boyNumber) || boyNumber <= 0 || !Number.isInteger(year) || months.length === 0) {
            res.status(400).json({ error: 'بيانات الطلب غير صحيحة.' });
            return;
        }

        await store.rejectPending(boyNumber, year, months);
        res.json({ boyNumber, year: String(year), rejected: months });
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
                const uniqueMonths = parseMonths(months);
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
