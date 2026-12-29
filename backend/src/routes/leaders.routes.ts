import { Router } from 'express';
import { store } from '../db/store.js';
import { requireOwner } from '../middleware/auth.js';
import { sanitizeText } from '../utils/sanitize.js';

export const leadersRouter = Router();

leadersRouter.use(requireOwner);

leadersRouter.get('/', async (_req, res, next) => {
    try {
        const leaders = await store.listLeaders();
        res.json({ leaders });
    } catch (err) {
        next(err);
    }
});

leadersRouter.post('/', async (req, res, next) => {
    try {
        const name = sanitizeText(req.body?.name, 60);
        const password =
            typeof req.body?.password === 'string'
                ? req.body.password.trim()
                : typeof req.body?.code === 'string'
                  ? req.body.code.trim()
                  : '';

        if (name.length < 2 || name.length > 60) {
            res.status(400).json({ error: 'اسم الخادم لازم يكون بين حرفين و60 حرف.' });
            return;
        }
        if (password.length < 4 || password.length > 20 || /\s/.test(password)) {
            res.status(400).json({ error: 'كلمة المرور لازم تكون بين 4 و20 حرف بدون مسافات.' });
            return;
        }

        const leader = await store.addLeader(name, password, 'leader');

        const leaderName = req.leaderName ?? 'ماريسيلينو ماجد';
        await store.addAudit(leaderName, 'إضافة خادم', `إضافة الخادم ${name}`).catch(() => {});

        res.status(201).json({ leader });
    } catch (err) {
        if (
            err instanceof Error &&
            (err.message === 'DUPLICATE_CODE' ||
                err.message.includes('duplicate key') ||
                err.message.includes('UNIQUE constraint'))
        ) {
            res.status(409).json({ error: 'كلمة المرور مستخدمة بالفعل لخادم تاني، اختار كلمة مرور مختلفة.' });
            return;
        }
        next(err);
    }
});

leadersRouter.delete('/:id', async (req, res, next) => {
    try {
        const id = String(req.params.id ?? '').trim();
        if (!id) {
            res.status(400).json({ error: 'معرف الخادم غير صحيح.' });
            return;
        }

        const deleted = await store.deleteLeader(id);
        if (!deleted) {
            res.status(404).json({ error: 'الخادم مش موجود أو لا يمكن حذف القائد الرئيسي.' });
            return;
        }

        const leaderName = req.leaderName ?? 'ماريسيلينو ماجد';
        await store.addAudit(leaderName, 'حذف خادم', `حذف الخادم #${id}`).catch(() => {});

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
