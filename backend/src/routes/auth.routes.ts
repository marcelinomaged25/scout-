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

function normalizeName(raw: string): string {
    return raw
        .trim()
        .replace(/[\u064B-\u065F\u0670]/g, '')
        .replace(/[أإآ]/g, 'ا')
        .replace(/ة/g, 'ه')
        .replace(/ى/g, 'ي')
        .replace(/\s+/g, ' ')
        .toLowerCase();
}

const OWNER_ALIASES = new Set(
    [
        'مارسلينو',
        'مارسلينو ماجد',
        'مارسيلينو',
        'ماريسيلينو',
        'مارسيليانو',
        'مارسيلينو ماجد',
        'ماريسيلينو ماجد',
        'مارسيليانو ماجد',
        'marcelino',
        'marcelino maged',
    ].map(normalizeName),
);

authRouter.post('/login', async (req, res, next) => {
    try {
        const ip = req.ip ?? 'unknown';
        if (!checkLoginRateLimit(ip)) {
            res.status(429).json({ error: 'محاولات كثيرة. استنى شوية وجرّب تاني.' });
            return;
        }

        const inputName = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
        const password = typeof req.body?.password === 'string' ? req.body.password.trim() : '';
        if (!inputName || !password) {
            recordFailedLogin(ip);
            res.status(400).json({ error: 'اكتب الاسم وكلمة المرور.' });
            return;
        }

        const normalizedInputName = normalizeName(inputName);
        if (!normalizedInputName) {
            recordFailedLogin(ip);
            res.status(400).json({ error: 'اكتب الاسم وكلمة المرور.' });
            return;
        }

        let matchedLeader: { name: string; role: LeaderRole } | null = null;
        let hasDbLeaders = false;
        try {
            const leaders = await store.listLeadersWithCodes();
            hasDbLeaders = leaders.some((l) => l.active);
            for (const leader of leaders) {
                if (!leader.active) continue;
                if (!safeCompareSecret(password, leader.code)) continue;
                const nameMatches =
                    normalizeName(leader.name) === normalizedInputName ||
                    (leader.role === 'owner' && OWNER_ALIASES.has(normalizedInputName));
                if (nameMatches) {
                    matchedLeader = { name: leader.name, role: leader.role };
                    break;
                }
            }
        } catch {
            // Fallback to config.adminCode if leaders lookup fails
        }

        if (
            !matchedLeader &&
            !hasDbLeaders &&
            OWNER_ALIASES.has(normalizedInputName) &&
            safeCompareSecret(password, config.adminCode)
        ) {
            matchedLeader = { name: 'مارسلينو ماجد', role: 'owner' };
        }

        if (!matchedLeader) {
            recordFailedLogin(ip);
            res.status(401).json({ error: 'الاسم أو كلمة المرور مش صحيحة.' });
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
