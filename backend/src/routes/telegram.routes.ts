import { Router } from 'express';
import { extractBearerToken, requireOwner, safeCompareSecret, verifyAdminToken } from '../middleware/auth.js';
import { TelegramError, telegramService } from '../services/telegram.js';

export const telegramRouter = Router();

// Automated Vercel Cron endpoint (runs at 18:00 UTC / 8:00 PM Cairo on days 28-31)
telegramRouter.get('/cron/overdue', async (req, res, next) => {
    try {
        const cronSecret = (process.env.CRON_SECRET ?? '').trim();
        const bearer = extractBearerToken(req);
        const isVercelCron = req.headers['x-vercel-cron'] === '1';
        const isAdmin = verifyAdminToken(bearer);
        const hasValidCronSecret = Boolean(cronSecret && bearer && safeCompareSecret(bearer, cronSecret));

        if (cronSecret ? !hasValidCronSecret && !isAdmin : !isVercelCron && !isAdmin) {
            res.status(401).json({ error: 'غير مصرح بتشغيل المهمة.' });
            return;
        }

        const result = await telegramService.sendOverdueReport({ force: false });
        res.json({ ok: true, ...result });
    } catch (err) {
        next(err);
    }
});

telegramRouter.use(requireOwner);

telegramRouter.get('/', async (_req, res, next) => {
    try {
        const config = await telegramService.getConfig();
        res.json({ config });
    } catch (err) {
        next(err);
    }
});

telegramRouter.post('/config', async (req, res, next) => {
    try {
        const config = await telegramService.saveConfig(req.body ?? {});
        res.json({ config });
    } catch (err) {
        if (err instanceof TelegramError) {
            res.status(400).json({ error: err.message });
            return;
        }
        next(err);
    }
});

telegramRouter.post('/detect-chat', async (req, res, next) => {
    try {
        const detected = await telegramService.detectChatId(req.body?.botToken);
        res.json(detected);
    } catch (err) {
        if (err instanceof TelegramError) {
            res.status(400).json({ error: err.message });
            return;
        }
        next(err);
    }
});

telegramRouter.post('/test', async (_req, res, next) => {
    try {
        const result = await telegramService.sendTestMessage();
        res.json(result);
    } catch (err) {
        if (err instanceof TelegramError) {
            res.status(400).json({ error: err.message });
            return;
        }
        next(err);
    }
});

telegramRouter.post('/send-overdue', async (_req, res, next) => {
    try {
        const result = await telegramService.sendOverdueReport({ force: true });
        res.json({ ok: true, ...result });
    } catch (err) {
        if (err instanceof TelegramError) {
            res.status(400).json({ error: err.message });
            return;
        }
        next(err);
    }
});
