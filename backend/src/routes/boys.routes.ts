import { Router } from 'express';
import { store } from '../db/store.js';
import { extractBearerToken, requireAdmin, verifyAdminToken } from '../middleware/auth.js';
import { sanitizeAvatarUrl, sanitizePhone, sanitizeText } from '../utils/sanitize.js';

export const boysRouter = Router();

const MAX_NAME_LENGTH = 80;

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
        const name = sanitizeText(req.body?.name, MAX_NAME_LENGTH);
        if (!name) {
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
        const name = sanitizeText(req.body?.name, MAX_NAME_LENGTH);
        const phone1 = sanitizePhone(req.body?.phone1);
        const phone2 = sanitizePhone(req.body?.phone2);
        const avatarUrl = sanitizeAvatarUrl(req.body?.avatarUrl);

        if (!Number.isInteger(boyNumber) || boyNumber <= 0) {
            res.status(400).json({ error: 'رقم الفرد غير صحيح.' });
            return;
        }
        if (!name) {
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
            res.status(400).json({ error: 'رقم الفرد غير صحيح.' });
            return;
        }

        const deleted = await store.deleteBoy(boyNumber);
        if (!deleted) {
            res.status(404).json({ error: 'الفرد مش موجود.' });
            return;
        }

        res.json({ deleted: boyNumber });
    } catch (err) {
        next(err);
    }
});
