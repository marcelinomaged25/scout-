import { Router } from 'express';
import { config } from '../config.js';
import {
    checkLoginRateLimit,
    clearFailedLogins,
    createAdminToken,
    extractBearerToken,
    recordFailedLogin,
    safeCompareSecret,
    verifyAdminToken,
} from '../middleware/auth.js';

export const authRouter = Router();

authRouter.post('/login', (req, res) => {
    const ip = req.ip ?? 'unknown';
    if (!checkLoginRateLimit(ip)) {
        res.status(429).json({ error: 'محاولات كثيرة. استنى شوية وجرّب تاني.' });
        return;
    }

    const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
    if (!code || !safeCompareSecret(code, config.adminCode)) {
        recordFailedLogin(ip);
        res.status(401).json({ error: 'الكود مش صح.' });
        return;
    }

    clearFailedLogins(ip);
    const token = createAdminToken();
    res.json({ token, admin: true });
});

authRouter.get('/me', (req, res) => {
    const token = extractBearerToken(req);
    res.json({ admin: verifyAdminToken(token) });
});
