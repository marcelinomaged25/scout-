import { Router } from 'express';
import { getActiveYear, MAX_YEAR, MIN_YEAR } from '../config.js';
import { store } from '../db/store.js';
import { requireAdmin } from '../middleware/auth.js';
import { telegramService } from '../services/telegram.js';

export const expensesRouter = Router();

expensesRouter.use(requireAdmin);

function sanitizeText(raw: unknown, maxLen: number): string {
    if (typeof raw !== 'string') return '';
    return raw.replace(/[\u0000-\u001F\u007F]/g, '').replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

expensesRouter.get('/', async (req, res, next) => {
    try {
        const year = req.query.year !== undefined ? Number(req.query.year) : getActiveYear();
        if (!Number.isInteger(year) || year < MIN_YEAR || year > MAX_YEAR) {
            res.status(400).json({ error: 'السنة غير صحيحة.' });
            return;
        }

        const expenses = await store.listExpenses(year);
        const totalExpenses = expenses
            .filter((item) => item.kind !== 'support')
            .reduce((sum, item) => sum + item.amount, 0);
        const totalSupport = expenses
            .filter((item) => item.kind === 'support')
            .reduce((sum, item) => sum + item.amount, 0);
        res.json({ year: String(year), expenses, totalExpenses, totalSupport });
    } catch (err) {
        next(err);
    }
});

expensesRouter.post('/', async (req, res, next) => {
    try {
        const kind = req.body?.kind === 'support' ? 'support' : 'expense';
        const title = sanitizeText(req.body?.title, 120);
        const amount = Number(req.body?.amount);
        const category = sanitizeText(req.body?.category, 40) || (kind === 'support' ? 'دعم' : 'عام');
        const year = req.body?.year !== undefined ? Number(req.body.year) : getActiveYear();

        if (!title || title.length < 1 || title.length > 120) {
            res.status(400).json({ error: kind === 'support' ? 'اكتب مصدر أو وصف الدعم بشكل صحيح.' : 'اكتب وصف المصروف بشكل صحيح.' });
            return;
        }
        if (!Number.isInteger(amount) || amount <= 0 || amount > 1_000_000) {
            res.status(400).json({ error: 'اكتب مبلغ صحيح أكبر من صفر.' });
            return;
        }
        if (!Number.isInteger(year) || year < MIN_YEAR || year > MAX_YEAR) {
            res.status(400).json({ error: 'السنة غير صحيحة.' });
            return;
        }

        const leaderName = req.leaderName ?? 'ماريسيلينو ماجد';
        const expense = await store.addExpense(year, title, amount, category, leaderName, kind);

        await Promise.allSettled([
            store.addAudit(
                leaderName,
                kind === 'support' ? 'إضافة دعم للخزنة' : 'إضافة مصروف',
                `${title} — ${amount} ج.م (${category} - ${year})`,
            ),
            telegramService.notifyExpense({
                kind,
                title,
                amount,
                category,
                spentBy: leaderName,
                year,
            }),
        ]);

        res.status(201).json({ expense });
    } catch (err) {
        next(err);
    }
});

expensesRouter.delete('/:id', async (req, res, next) => {
    try {
        const id = (req.params.id ?? '').trim();
        if (!id) {
            res.status(400).json({ error: 'معرف المصروف غير صحيح.' });
            return;
        }

        const deleted = await store.deleteExpense(id);
        if (!deleted) {
            res.status(404).json({ error: 'المصروف مش موجود.' });
            return;
        }

        const leaderName = req.leaderName ?? 'القائد الرئيسي';
        void store.addAudit(leaderName, 'حذف مصروف', `حذف مصروف #${id}`).catch(() => {});

        res.json({ deleted: true, id });
    } catch (err) {
        next(err);
    }
});
