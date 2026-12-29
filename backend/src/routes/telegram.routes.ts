import { Router } from 'express';
import { requireOwner } from '../middleware/auth.js';
import { TelegramError, telegramService } from '../services/telegram.js';

export const telegramRouter = Router();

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
