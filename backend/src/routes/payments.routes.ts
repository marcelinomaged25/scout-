import { Router } from 'express';
import { config, getActiveYear, MAX_YEAR, MIN_YEAR } from '../config.js';
import { store } from '../db/store.js';
import { extractBearerToken, requireAdmin, verifyAdminToken } from '../middleware/auth.js';
import { telegramService } from '../services/telegram.js';
import type { PaymentMethod } from '../types/index.js';
import { createRateLimiter } from '../utils/rateLimit.js';
import { parseReceiptUrl, sanitizeText } from '../utils/sanitize.js';

export const paymentsRouter = Router();

const submitLimiter = createRateLimiter(1000 * 60 * 15, 20);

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

paymentsRouter.get('/', async (req, res, next) => {
    try {
        const yearParam = req.query.year;
        const isAdmin = verifyAdminToken(extractBearerToken(req));
        if (yearParam !== undefined) {
            const year = Number(yearParam);
            if (!Number.isInteger(year) || year < MIN_YEAR || year > MAX_YEAR) {
                res.status(400).json({ error: 'السنة غير صحيحة.' });
                return;
            }
            const { paid, pending, meta } = await store.getYearPayments(year);
            if (isAdmin) {
                res.json({ year: String(year), records: paid, pending, meta });
                return;
            }
            res.json({ year: String(year), records: paid, pending });
            return;
        }

        if (!isAdmin) {
            res.status(400).json({ error: 'لازم تحدد السنة المطلوبة.' });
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
        if (!submitLimiter.consume(ip)) {
            res.status(429).json({ error: 'طلبات كثيرة. استنى شوية وجرّب تاني.' });
            return;
        }

        const boyNumber = Number(req.body?.boyNumber);
        const year = Number(req.body?.year);
        const months = parseMonths(req.body?.months);
        const note = sanitizeText(req.body?.note, 120) || null;
        const receiptParsed = parseReceiptUrl(req.body?.receiptUrl);

        if (!Number.isInteger(boyNumber) || boyNumber <= 0) {
            res.status(400).json({ error: 'رقم الفرد غير صحيح.' });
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

        const [pendingMonths, boys] = await Promise.all([
            store.submitPending(boyNumber, year, months, note, receiptParsed.value),
            store.listBoys(false).catch(() => []),
        ]);

        const boyName = boys.find((b) => b.n === boyNumber)?.name ?? `فرد #${boyNumber}`;
        try {
            await telegramService.notifyPendingTransfer({
                boyNumber,
                boyName,
                year: String(year),
                months,
                amount: months.length * config.fee,
                note,
                receiptUrl: receiptParsed.value,
            });
        } catch {
            // ignore notification errors so submission still succeeds
        }

        res.status(201).json({ boyNumber, year: String(year), pendingMonths });
    } catch (err) {
        if (err instanceof Error && (err.message === 'BOY_NOT_FOUND' || err.message.includes('Boy not found'))) {
            res.status(404).json({ error: 'الفرد مش موجود.' });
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

        const leaderName = req.leaderName ?? 'القائد الرئيسي';
        const paidMonths = await store.approvePending(boyNumber, year, months, leaderName);
        const monthNames = months.map((m) => config.months[m] ?? String(m)).join('، ');
        await store
            .addAudit(leaderName, 'تأكيد تحويل', `فرد #${boyNumber} — ${monthNames} (${year})`)
            .catch(() => {});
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

        const leaderName = req.leaderName ?? 'القائد الرئيسي';
        await store.rejectPending(boyNumber, year, months);
        const monthNames = months.map((m) => config.months[m] ?? String(m)).join('، ');
        await store
            .addAudit(leaderName, 'رفض تحويل', `فرد #${boyNumber} — ${monthNames} (${year})`)
            .catch(() => {});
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

        const method: PaymentMethod = req.body?.method === 'instapay' ? 'instapay' : 'cash';
        const leaderName = req.leaderName ?? 'القائد الرئيسي';
        const result = await store.togglePayment(boyNumber, year, month, method, leaderName);
        const monthName = config.months[month] ?? String(month);
        const action = result.paid ? 'تسجيل دفع' : 'إلغاء دفع';
        const details = result.paid
            ? `فرد #${boyNumber} — ${monthName} ${year} (${method === 'instapay' ? 'إنستاباي' : 'كاش'})`
            : `فرد #${boyNumber} — ${monthName} ${year}`;
        await store.addAudit(leaderName, action, details).catch(() => {});
        res.json({
            boyNumber,
            year: String(year),
            month,
            paid: result.paid,
            months: result.months,
        });
    } catch (err) {
        if (err instanceof Error && (err.message === 'BOY_NOT_FOUND' || err.message.includes('Boy not found'))) {
            res.status(404).json({ error: 'الفرد مش موجود.' });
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
