import { Router } from 'express';
import { store } from '../db/store.js';
import { extractBearerToken, requireAdmin, verifyAdminToken } from '../middleware/auth.js';
import { sanitizeAvatarUrl, sanitizePhone, sanitizeText } from '../utils/sanitize.js';

export const boysRouter = Router();

const MAX_NAME_LENGTH = 80;
const MAX_ADDRESS_LENGTH = 200;
const MAX_BIRTH_DATE_LENGTH = 40;
const MAX_CONFESSION_FATHER_LENGTH = 80;
const MAX_NOTES_LENGTH = 500;

function parseOptionalText(raw: unknown, maxLength: number): string | null | undefined {
    if (raw === undefined) return undefined;
    const val = sanitizeText(raw, maxLength);
    return val || null;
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
        const name = sanitizeText(req.body?.name, MAX_NAME_LENGTH);
        if (!name) {
            res.status(400).json({ error: `اكتب اسم صحيح (بحد أقصى ${MAX_NAME_LENGTH} حرف).` });
            return;
        }
        const phone1 = sanitizePhone(req.body?.phone1);
        const phone2 = sanitizePhone(req.body?.phone2);
        const avatarUrl = sanitizeAvatarUrl(req.body?.avatarUrl);
        const address = sanitizeText(req.body?.address, MAX_ADDRESS_LENGTH) || null;
        const birthDate = sanitizeText(req.body?.birthDate, MAX_BIRTH_DATE_LENGTH) || null;
        const confessionFather = sanitizeText(req.body?.confessionFather, MAX_CONFESSION_FATHER_LENGTH) || null;
        const notes = sanitizeText(req.body?.notes, MAX_NOTES_LENGTH) || null;

        const boy = await store.addBoy({
            name,
            phone1,
            phone2,
            avatarUrl: avatarUrl ?? null,
            address,
            birthDate,
            confessionFather,
            notes,
        });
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
        const address = parseOptionalText(req.body?.address, MAX_ADDRESS_LENGTH);
        const birthDate = parseOptionalText(req.body?.birthDate, MAX_BIRTH_DATE_LENGTH);
        const confessionFather = parseOptionalText(req.body?.confessionFather, MAX_CONFESSION_FATHER_LENGTH);
        const notes = parseOptionalText(req.body?.notes, MAX_NOTES_LENGTH);

        if (!Number.isInteger(boyNumber) || boyNumber <= 0) {
            res.status(400).json({ error: 'رقم الفرد غير صحيح.' });
            return;
        }
        if (!name) {
            res.status(400).json({ error: `اكتب اسم صحيح (بحد أقصى ${MAX_NAME_LENGTH} حرف).` });
            return;
        }

        const boy = await store.updateBoy(boyNumber, {
            name,
            phone1,
            phone2,
            avatarUrl,
            address,
            birthDate,
            confessionFather,
            notes,
        });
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
