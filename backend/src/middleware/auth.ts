import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { config } from '../config.js';
import type { LeaderRole } from '../types/index.js';

export type AdminRequest = Request & {
    leaderName?: string;
    leaderRole?: LeaderRole;
};

declare global {
    namespace Express {
        interface Request {
            leaderName?: string;
            leaderRole?: LeaderRole;
        }
    }
}

export interface AdminSession {
    admin: boolean;
    leaderName?: string;
    role?: LeaderRole;
}

const TOKEN_TTL_MS = 1000 * 60 * 60 * 24 * 14; // 14 days
const LOGIN_WINDOW_MS = 1000 * 60 * 15; // 15 minutes
const MAX_LOGIN_ATTEMPTS = 8;

const loginAttempts = new Map<string, { count: number; resetAt: number }>();

function sign(payload: string): string {
    return crypto.createHmac('sha256', config.tokenSecret).update(payload).digest('hex');
}

function timingSafeHexEqual(sig: string, expectedSig: string): boolean {
    const a = Buffer.from(sig, 'hex');
    const b = Buffer.from(expectedSig, 'hex');
    if (a.length === 0 || a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
}

export function safeCompareSecret(input: string, expected: string): boolean {
    const hashA = crypto.createHash('sha256').update(input).digest();
    const hashB = crypto.createHash('sha256').update(expected).digest();
    return crypto.timingSafeEqual(hashA, hashB);
}

export function checkLoginRateLimit(ip: string): boolean {
    const now = Date.now();
    const record = loginAttempts.get(ip);
    if (!record || now > record.resetAt) {
        return true;
    }
    return record.count < MAX_LOGIN_ATTEMPTS;
}

export function recordFailedLogin(ip: string): void {
    const now = Date.now();
    const record = loginAttempts.get(ip);
    if (!record || now > record.resetAt) {
        loginAttempts.set(ip, { count: 1, resetAt: now + LOGIN_WINDOW_MS });
    } else {
        record.count += 1;
    }
}

export function clearFailedLogins(ip: string): void {
    loginAttempts.delete(ip);
}

export function createAdminToken(leaderName = 'القائد الرئيسي', role: LeaderRole = 'owner'): string {
    const exp = Date.now() + TOKEN_TTL_MS;
    const payload = Buffer.from(JSON.stringify({ role, name: leaderName, exp }), 'utf-8').toString('base64url');
    const sig = sign(payload);
    return `${payload}.${sig}`;
}

export function verifyAdminSession(token: string | undefined): AdminSession {
    if (!token || token.length > 1024) return { admin: false };
    try {
        if (token.includes('.')) {
            const parts = token.split('.');
            if (parts.length !== 2) return { admin: false };
            const [payload, sig] = parts;
            if (!payload || !sig) return { admin: false };

            const expectedSig = sign(payload);
            if (!timingSafeHexEqual(sig, expectedSig)) return { admin: false };

            const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8')) as {
                role?: unknown;
                name?: unknown;
                exp?: unknown;
            };
            const exp = Number(decoded.exp);
            if (!Number.isFinite(exp) || Date.now() > exp) return { admin: false };
            if (decoded.role !== 'owner' && decoded.role !== 'leader') return { admin: false };
            if (typeof decoded.name !== 'string' || !decoded.name.trim()) return { admin: false };

            return {
                admin: true,
                leaderName: decoded.name,
                role: decoded.role,
            };
        }

        // Backward-compatible verification for legacy admin:exp:sig tokens
        const decoded = Buffer.from(token, 'base64url').toString('utf-8');
        const parts = decoded.split(':');
        if (parts.length !== 3) return { admin: false };
        const [role, expStr, sig] = parts;
        if (role !== 'admin' || !expStr || !sig) return { admin: false };
        const exp = Number(expStr);
        if (!Number.isFinite(exp) || Date.now() > exp) return { admin: false };

        const expectedSig = sign(`${role}:${expStr}`);
        if (!timingSafeHexEqual(sig, expectedSig)) return { admin: false };

        return {
            admin: true,
            leaderName: 'القائد الرئيسي',
            role: 'owner',
        };
    } catch {
        return { admin: false };
    }
}

export function verifyAdminToken(token: string | undefined): boolean {
    return verifyAdminSession(token).admin;
}

export function extractBearerToken(req: Request): string | undefined {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) return undefined;
    return authHeader.slice('Bearer '.length).trim();
}

export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
    const session = verifyAdminSession(extractBearerToken(req));
    if (!session.admin) {
        res.status(401).json({ error: 'مطلوب تسجيل دخول القائد.' });
        return;
    }
    req.leaderName = session.leaderName ?? 'القائد الرئيسي';
    req.leaderRole = session.role ?? 'owner';
    next();
}
