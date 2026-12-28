import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { config } from '../config.js';

const TOKEN_TTL_MS = 1000 * 60 * 60 * 24 * 14; // 14 days
const LOGIN_WINDOW_MS = 1000 * 60 * 15; // 15 minutes
const MAX_LOGIN_ATTEMPTS = 8;

const loginAttempts = new Map<string, { count: number; resetAt: number }>();

function sign(payload: string): string {
    return crypto.createHmac('sha256', config.tokenSecret).update(payload).digest('hex');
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

export function createAdminToken(): string {
    const exp = Date.now() + TOKEN_TTL_MS;
    const payload = `admin:${exp}`;
    const sig = sign(payload);
    return Buffer.from(`${payload}:${sig}`).toString('base64url');
}

export function verifyAdminToken(token: string | undefined): boolean {
    if (!token || token.length > 512) return false;
    try {
        const decoded = Buffer.from(token, 'base64url').toString('utf-8');
        const parts = decoded.split(':');
        if (parts.length !== 3) return false;
        const [role, expStr, sig] = parts;
        if (role !== 'admin' || !expStr || !sig) return false;
        const exp = Number(expStr);
        if (!Number.isFinite(exp) || Date.now() > exp) return false;

        const expectedSig = sign(`${role}:${expStr}`);
        const a = Buffer.from(sig, 'hex');
        const b = Buffer.from(expectedSig, 'hex');
        if (a.length === 0 || a.length !== b.length) return false;
        return crypto.timingSafeEqual(a, b);
    } catch {
        return false;
    }
}

export function extractBearerToken(req: Request): string | undefined {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) return undefined;
    return authHeader.slice('Bearer '.length).trim();
}

export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
    const token = extractBearerToken(req);
    if (!verifyAdminToken(token)) {
        res.status(401).json({ error: 'مطلوب تسجيل دخول القائد.' });
        return;
    }
    next();
}
