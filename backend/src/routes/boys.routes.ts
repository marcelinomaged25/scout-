import { Router } from 'express';
import { store } from '../db/store.js';
import { extractBearerToken, requireAdmin, verifyAdminToken } from '../middleware/auth.js';

export const boysRouter = Router();

const MAX_NAME_LENGTH = 80;

function sanitizeName(raw: unknown): string {
    if (typeof raw !== 'string') return '';
    return raw.replace(/[\u0000-\u001F\u007F]/g, '').replace(/\s+/g, ' ').trim();
}

function sanitizePhone(raw: unknown): string | null {
    if (typeof raw !== 'string') return null;
    const digits = raw.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/\D/g, '').slice(0, 15);
    return digits || null;
}

function sanitizeAvatarUrl(raw: unknown): string | null | undefined {
    if (raw === undefined) return undefined;
    if (raw === null || raw === '') return null;
    if (typeof raw !== 'string') return undefined;
    const trimmed = raw.trim();
    if (trimmed.length > 500 || /[\s\u0000-\u001F\u007F]/.test(trimmed)) return undefined;
    if (trimmed.startsWith('https://') || trimmed.startsWith('/api/receipts/file/') || trimmed.startsWith('/images/')) {
        return trimmed;
    }
    return undefined;
}

boysRouter.get('/', async (req, res, next) => {
    try {
        const isAdmin = verifyAdminToken(extractBearerToken(req));
        const boys = await store.listBoys(isAdmin);
        res.json({ boys });
    } catch (err) {
        next(err);
    }
});

boysRouter.post('/', requireAdmin, async (req, res, next) => {
    try {
        const name = sanitizeName(req.body?.name);
        if (!name || name.length > MAX_NAME_LENGTH) {
            res.status(400).json({ error: `اكتب اسم صحيح (بحد أقصى ${MAX_NAME_LENGTH} حرف).` });
            return;
        }
        const boy = await store.addBoy(name);
        res.status(201).json({ boy });
    } catch (err) {
        next(err);
    }
});

boysRouter.patch('/:number', requireAdmin, async (req, res, next) => {
    try {
        const boyNumber = Number(req.params.number);
        const name = sanitizeName(req.body?.name);
        const phone1 = sanitizePhone(req.body?.phone1);
        const phone2 = sanitizePhone(req.body?.phone2);
        const avatarUrl = sanitizeAvatarUrl(req.body?.avatarUrl);

        if (!Number.isInteger(boyNumber) || boyNumber <= 0) {
            res.status(400).json({ error: 'رقم الفرد غير صحيح.' });
            return;
        }
        if (!name || name.length > MAX_NAME_LENGTH) {
            res.status(400).json({ error: `اكتب اسم صحيح (بحد أقصى ${MAX_NAME_LENGTH} حرف).` });
            return;
        }

        const boy = await store.updateBoy(boyNumber, { name, phone1, phone2, avatarUrl });
        if (!boy) {
            res.status(404).json({ error: 'الفرد مش موجود.' });
            return;
        }

        res.json({ boy });
    } catch (err) {
        next(err);
    }
});

boysRouter.delete('/:number', requireAdmin, async (req, res, next) => {
    try {
        const boyNumber = Number(req.params.number);
        if (!Number.isInteger(boyNumber) || boyNumber <= 0) {
            res.status(400).json({ error: 'رقم الشبل غير صحيح.' });
            return;
        }

        const deleted = await store.deleteBoy(boyNumber);
        if (!deleted) {
            res.status(404).json({ error: 'الشبل مش موجود.' });
            return;
        }

        res.json({ deleted: boyNumber });
    } catch (err) {
        next(err);
    }
});
