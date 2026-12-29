import { Router } from 'express';
import { config } from '../config.js';
import { store } from '../db/store.js';
import {
    checkLoginRateLimit,
    clearFailedLogins,
    createAdminToken,
    extractBearerToken,
    recordFailedLogin,
    safeCompareSecret,
    verifyAdminSession,
} from '../middleware/auth.js';
import type { LeaderRole } from '../types/index.js';

export const authRouter = Router();

authRouter.post('/login', async (req, res, next) => {
    try {
        const ip = req.ip ?? 'unknown';
        if (!checkLoginRateLimit(ip)) {
            res.status(429).json({ error: 'محاولات كثيرة. استنى شوية وجرّب تاني.' });
            return;
        }

        const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
        if (!code) {
            recordFailedLogin(ip);
            res.status(401).json({ error: 'الكود مش صح.' });
            return;
        }

        let matchedLeader: { name: string; role: LeaderRole } | null = null;
        let hasDbLeaders = false;
        try {
            const leaders = await store.listLeadersWithCodes();
            hasDbLeaders = leaders.some((l) => l.active);
            for (const leader of leaders) {
                if (leader.active && safeCompareSecret(code, leader.code)) {
                    matchedLeader = { name: leader.name, role: leader.role };
                    break;
                }
            }
        } catch {
            // Fallback to config.adminCode if leaders lookup fails
        }

        if (!matchedLeader && !hasDbLeaders && safeCompareSecret(code, config.adminCode)) {
            matchedLeader = { name: 'ماريسيلينو ماجد', role: 'owner' };
        }

        if (!matchedLeader) {
            recordFailedLogin(ip);
            res.status(401).json({ error: 'الكود مش صح.' });
            return;
        }

        clearFailedLogins(ip);
        const token = createAdminToken(matchedLeader.name, matchedLeader.role);
        res.json({
            token,
            admin: true,
            leaderName: matchedLeader.name,
            role: matchedLeader.role,
        });
    } catch (err) {
        next(err);
    }
});

authRouter.get('/me', (req, res) => {
    const token = extractBearerToken(req);
    res.json(verifyAdminSession(token));
});
