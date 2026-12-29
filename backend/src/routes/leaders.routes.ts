import { Router } from 'express';
import { store } from '../db/store.js';
import { requireAdmin, requireOwner } from '../middleware/auth.js';
import { sanitizeText } from '../utils/sanitize.js';

export const leadersRouter = Router();

leadersRouter.use(requireAdmin);

leadersRouter.get('/', async (_req, res, next) => {
    try {
        const leaders = await store.listLeaders();
        res.json({ leaders });
    } catch (err) {
        next(err);
    }
});

leadersRouter.post('/', requireOwner, async (req, res, next) => {
    try {
        const name = sanitizeText(req.body?.name, 60);
        const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';

        if (name.length < 2 || name.length > 60) {
            res.status(400).json({ error: 'اسم القائد لازم يكون بين حرفين و60 حرف.' });
            return;
        }
        if (code.length < 4 || code.length > 20 || /\s/.test(code)) {
            res.status(400).json({ error: 'الكود لازم يكون بين 4 و20 حرف بدون مسافات.' });
            return;
        }

        const leader = await store.addLeader(name, code, 'leader');

        const leaderName = req.leaderName ?? 'ماريسيلينو ماجد';
        await store.addAudit(leaderName, 'إضافة قائد', `إضافة القائد ${name}`).catch(() => {});

        res.status(201).json({ leader });
    } catch (err) {
        if (
            err instanceof Error &&
            (err.message === 'DUPLICATE_CODE' ||
                err.message.includes('duplicate key') ||
                err.message.includes('UNIQUE constraint'))
        ) {
            res.status(409).json({ error: 'الكود مستخدم بالفعل لقائد تاني.' });
            return;
        }
        next(err);
    }
});

leadersRouter.delete('/:id', requireOwner, async (req, res, next) => {
    try {
        const id = String(req.params.id ?? '').trim();
        if (!id) {
            res.status(400).json({ error: 'معرف القائد غير صحيح.' });
            return;
        }

        const deleted = await store.deleteLeader(id);
        if (!deleted) {
            res.status(404).json({ error: 'القائد مش موجود أو لا يمكن حذف القائد الرئيسي.' });
            return;
        }

        const leaderName = req.leaderName ?? 'ماريسيلينو ماجد';
        await store.addAudit(leaderName, 'حذف قائد', `حذف القائد #${id}`).catch(() => {});

        res.json({ deleted: true, id });
    } catch (err) {
        next(err);
    }
});

leadersRouter.get('/audit', async (_req, res, next) => {
    try {
        const entries = await store.listAudit(60);
        res.json({ entries });
    } catch (err) {
        next(err);
    }
});
