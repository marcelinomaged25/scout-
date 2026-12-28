import crypto from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

const MONTHS = [
    'يناير',
    'فبراير',
    'مارس',
    'أبريل',
    'مايو',
    'يونيو',
    'يوليو',
    'أغسطس',
    'سبتمبر',
    'أكتوبر',
    'نوفمبر',
    'ديسمبر',
] as const;

const MIN_YEAR = 2027;
const MAX_YEAR = 2100;
const MAX_NAME_LENGTH = 80;
const TOKEN_TTL_MS = 1000 * 60 * 60 * 24 * 14;
const LOGIN_WINDOW_MS = 1000 * 60 * 15;
const MAX_LOGIN_ATTEMPTS = 8;

const loginAttempts = new Map<string, { count: number; resetAt: number }>();

function getEnv() {
    return {
        supabaseUrl: (process.env.SUPABASE_URL ?? '').replace(/\/+$/, ''),
        supabaseKey: process.env.SUPABASE_ANON_KEY ?? '',
        dbSecret: process.env.SUPABASE_API_SECRET ?? '',
        adminCode: process.env.ADMIN_CODE ?? '4420',
        tokenSecret: process.env.TOKEN_SECRET ?? 'change-in-production',
        fee: Number(process.env.MONTHLY_FEE ?? 15),
        instapayHandle: process.env.INSTAPAY_HANDLE ?? 'marcelino_maged@instapay',
        instapayUrl: process.env.INSTAPAY_URL ?? 'https://ipn.eg/S/marcelino_maged/instapay/9aNmmZ',
    };
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify(body));
}

async function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
    const chunks: Buffer[] = [];
    let total = 0;
    for await (const chunk of req) {
        const buf = typeof chunk === 'string' ? Buffer.from(chunk) : (chunk as Buffer);
        total += buf.length;
        if (total > 100 * 1024) {
            throw new Error('PAYLOAD_TOO_LARGE');
        }
        chunks.push(buf);
    }
    if (chunks.length === 0) return {};
    const text = Buffer.concat(chunks).toString('utf-8').trim();
    if (!text) return {};
    const parsed = JSON.parse(text) as unknown;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : {};
}

function safeCompareSecret(input: string, expected: string): boolean {
    const hashA = crypto.createHash('sha256').update(input).digest();
    const hashB = crypto.createHash('sha256').update(expected).digest();
    return crypto.timingSafeEqual(hashA, hashB);
}

function sign(payload: string, secret: string): string {
    return crypto.createHmac('sha256', secret).update(payload).digest('hex');
}

function createAdminToken(secret: string): string {
    const exp = Date.now() + TOKEN_TTL_MS;
    const payload = `admin:${exp}`;
    const sig = sign(payload, secret);
    return Buffer.from(`${payload}:${sig}`).toString('base64url');
}

function verifyAdminToken(token: string | undefined, secret: string): boolean {
    if (!token || token.length > 512) return false;
    try {
        const decoded = Buffer.from(token, 'base64url').toString('utf-8');
        const parts = decoded.split(':');
        if (parts.length !== 3) return false;
        const [role, expStr, sig] = parts;
        if (role !== 'admin' || !expStr || !sig) return false;
        const exp = Number(expStr);
        if (!Number.isFinite(exp) || Date.now() > exp) return false;
        const expectedSig = sign(`${role}:${expStr}`, secret);
        const a = Buffer.from(sig, 'hex');
        const b = Buffer.from(expectedSig, 'hex');
        if (a.length === 0 || a.length !== b.length) return false;
        return crypto.timingSafeEqual(a, b);
    } catch {
        return false;
    }
}

function extractBearerToken(req: IncomingMessage): string | undefined {
    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) return undefined;
    return header.slice('Bearer '.length).trim();
}

function getClientIp(req: IncomingMessage): string {
    const fwd = req.headers['x-forwarded-for'];
    if (typeof fwd === 'string' && fwd.length > 0) {
        return fwd.split(',')[0]?.trim() || 'unknown';
    }
    return req.socket.remoteAddress ?? 'unknown';
}

function sanitizeName(raw: unknown): string {
    if (typeof raw !== 'string') return '';
    return raw.replace(/[\u0000-\u001F\u007F]/g, '').replace(/\s+/g, ' ').trim();
}

async function sbRest<T>(path: string): Promise<T> {
    const env = getEnv();
    const res = await fetch(`${env.supabaseUrl}/rest/v1/${path}`, {
        headers: {
            apikey: env.supabaseKey,
            Authorization: `Bearer ${env.supabaseKey}`,
            Accept: 'application/json',
        },
    });
    const data = (await res.json().catch(() => null)) as unknown;
    if (!res.ok) {
        const msg =
            data && typeof data === 'object' && 'message' in data
                ? String((data as { message: unknown }).message)
                : `Supabase error ${res.status}`;
        throw new Error(msg);
    }
    return data as T;
}

async function sbRpc<T>(fnName: string, args: Record<string, unknown>): Promise<T> {
    const env = getEnv();
    const res = await fetch(`${env.supabaseUrl}/rest/v1/rpc/${fnName}`, {
        method: 'POST',
        headers: {
            apikey: env.supabaseKey,
            Authorization: `Bearer ${env.supabaseKey}`,
            'Content-Type': 'application/json',
            Accept: 'application/json',
        },
        body: JSON.stringify({ p_secret: env.dbSecret, ...args }),
    });
    const data = (await res.json().catch(() => null)) as unknown;
    if (!res.ok) {
        const msg =
            data && typeof data === 'object' && 'message' in data
                ? String((data as { message: unknown }).message)
                : `RPC error ${res.status}`;
        throw new Error(msg);
    }
    return data as T;
}

async function fetchYearPayments(yearLabel: string): Promise<Record<string, number[]>> {
    const years = await sbRest<Array<{ id: string }>>(
        `years?select=id&label=eq.${encodeURIComponent(yearLabel)}`,
    );
    const yearId = years[0]?.id;
    if (!yearId) return {};

    const [boys, payments] = await Promise.all([
        sbRest<Array<{ id: string; number: number }>>('boys?select=id,number'),
        sbRest<Array<{ boy_id: string; month: number }>>(
            `payments?select=boy_id,month&year_id=eq.${encodeURIComponent(yearId)}&status=eq.paid&order=month.asc`,
        ),
    ]);

    const boyNumById = new Map(boys.map((b) => [b.id, b.number]));
    const out: Record<string, number[]> = {};
    for (const p of payments) {
        const num = boyNumById.get(p.boy_id);
        if (num === undefined) continue;
        const key = String(num);
        if (!out[key]) out[key] = [];
        out[key].push(p.month - 1);
    }
    return out;
}

async function fetchAllPayments(): Promise<Record<string, Record<string, number[]>>> {
    const [years, boys, payments] = await Promise.all([
        sbRest<Array<{ id: string; label: string }>>('years?select=id,label'),
        sbRest<Array<{ id: string; number: number }>>('boys?select=id,number'),
        sbRest<Array<{ boy_id: string; year_id: string; month: number }>>(
            'payments?select=boy_id,year_id,month&status=eq.paid&order=month.asc',
        ),
    ]);

    const yearById = new Map(years.map((y) => [y.id, y.label]));
    const boyNumById = new Map(boys.map((b) => [b.id, b.number]));
    const out: Record<string, Record<string, number[]>> = {};

    for (const p of payments) {
        const yLabel = yearById.get(p.year_id);
        const bNum = boyNumById.get(p.boy_id);
        if (!yLabel || bNum === undefined) continue;
        if (!out[yLabel]) out[yLabel] = {};
        const bKey = String(bNum);
        if (!out[yLabel][bKey]) out[yLabel][bKey] = [];
        out[yLabel][bKey].push(p.month - 1);
    }
    return out;
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const env = getEnv();
    const method = (req.method ?? 'GET').toUpperCase();
    const url = new URL(req.url ?? '/', 'http://localhost');
    const rawPath = url.searchParams.get('__path') ?? url.pathname.replace(/^\/api\/?/, '');
    const route = rawPath.replace(/^\/+|\/+$/g, '');
    const segments = route ? route.split('/') : [];

    const isAdmin = verifyAdminToken(extractBearerToken(req), env.tokenSecret);

    try {
        // GET /api/health
        if (method === 'GET' && route === 'health') {
            sendJson(res, 200, { ok: true, timestamp: new Date().toISOString() });
            return;
        }

        // GET /api/config
        if (method === 'GET' && route === 'config') {
            sendJson(res, 200, {
                fee: env.fee,
                months: MONTHS,
                yearFee: env.fee * MONTHS.length,
                instapayHandle: env.instapayHandle,
                instapayUrl: env.instapayUrl,
            });
            return;
        }

        // GET /api/auth/me
        if (method === 'GET' && route === 'auth/me') {
            sendJson(res, 200, { admin: isAdmin });
            return;
        }

        // POST /api/auth/login
        if (method === 'POST' && route === 'auth/login') {
            const ip = getClientIp(req);
            const now = Date.now();
            const record = loginAttempts.get(ip);
            if (record && now <= record.resetAt && record.count >= MAX_LOGIN_ATTEMPTS) {
                sendJson(res, 429, { error: 'محاولات كثيرة. استنى شوية وجرّب تاني.' });
                return;
            }

            const body = await readJsonBody(req);
            const code = typeof body.code === 'string' ? body.code.trim() : '';
            if (!code || !safeCompareSecret(code, env.adminCode)) {
                if (!record || now > record.resetAt) {
                    loginAttempts.set(ip, { count: 1, resetAt: now + LOGIN_WINDOW_MS });
                } else {
                    record.count += 1;
                }
                sendJson(res, 401, { error: 'الكود مش صح.' });
                return;
            }

            loginAttempts.delete(ip);
            sendJson(res, 200, { token: createAdminToken(env.tokenSecret), admin: true });
            return;
        }

        // GET /api/boys
        if (method === 'GET' && route === 'boys') {
            const rows = await sbRest<Array<{ number: number; full_name: string }>>(
                'boys?select=number,full_name&active=eq.true&order=number.asc',
            );
            sendJson(res, 200, { boys: rows.map((r) => ({ n: r.number, name: r.full_name })) });
            return;
        }

        // POST /api/boys (admin)
        if (method === 'POST' && route === 'boys') {
            if (!isAdmin) {
                sendJson(res, 401, { error: 'مطلوب تسجيل دخول القائد.' });
                return;
            }
            const body = await readJsonBody(req);
            const name = sanitizeName(body.name);
            if (!name || name.length > MAX_NAME_LENGTH) {
                sendJson(res, 400, { error: `اكتب اسم صحيح (بحد أقصى ${MAX_NAME_LENGTH} حرف).` });
                return;
            }
            const boy = await sbRpc<{ n: number; name: string }>('scout_add_boy', { p_name: name });
            sendJson(res, 201, { boy });
            return;
        }

        // PATCH /api/boys/:number (admin)
        if (method === 'PATCH' && segments[0] === 'boys' && segments.length === 2) {
            if (!isAdmin) {
                sendJson(res, 401, { error: 'مطلوب تسجيل دخول القائد.' });
                return;
            }
            const boyNumber = Number(segments[1]);
            const body = await readJsonBody(req);
            const name = sanitizeName(body.name);
            if (!Number.isInteger(boyNumber) || boyNumber <= 0) {
                sendJson(res, 400, { error: 'رقم الشبل غير صحيح.' });
                return;
            }
            if (!name || name.length > MAX_NAME_LENGTH) {
                sendJson(res, 400, { error: `اكتب اسم صحيح (بحد أقصى ${MAX_NAME_LENGTH} حرف).` });
                return;
            }
            const boy = await sbRpc<{ n: number; name: string } | null>('scout_rename_boy', {
                p_number: boyNumber,
                p_name: name,
            });
            if (!boy) {
                sendJson(res, 404, { error: 'الشبل مش موجود.' });
                return;
            }
            sendJson(res, 200, { boy });
            return;
        }

        // DELETE /api/boys/:number (admin)
        if (method === 'DELETE' && segments[0] === 'boys' && segments.length === 2) {
            if (!isAdmin) {
                sendJson(res, 401, { error: 'مطلوب تسجيل دخول القائد.' });
                return;
            }
            const boyNumber = Number(segments[1]);
            if (!Number.isInteger(boyNumber) || boyNumber <= 0) {
                sendJson(res, 400, { error: 'رقم الشبل غير صحيح.' });
                return;
            }
            const deleted = await sbRpc<boolean>('scout_delete_boy', { p_number: boyNumber });
            if (!deleted) {
                sendJson(res, 404, { error: 'الشبل مش موجود.' });
                return;
            }
            sendJson(res, 200, { deleted: boyNumber });
            return;
        }

        // GET /api/years
        if (method === 'GET' && route === 'years') {
            const rows = await sbRest<Array<{ label: string }>>('years?select=label&order=label.asc');
            sendJson(res, 200, { years: rows.map((r) => r.label) });
            return;
        }

        // POST /api/years (admin)
        if (method === 'POST' && route === 'years') {
            if (!isAdmin) {
                sendJson(res, 401, { error: 'مطلوب تسجيل دخول القائد.' });
                return;
            }
            const body = await readJsonBody(req);
            const yearNum = Number(body.year);
            if (!Number.isInteger(yearNum) || yearNum < MIN_YEAR || yearNum > MAX_YEAR) {
                sendJson(res, 400, { error: `السنة لازم تكون رقم صحيح بداية من ${MIN_YEAR}.` });
                return;
            }
            const years = await sbRpc<string[]>('scout_add_year', { p_year: String(yearNum) });
            sendJson(res, 201, { year: String(yearNum), years });
            return;
        }

        // DELETE /api/years/:year (admin)
        if (method === 'DELETE' && segments[0] === 'years' && segments.length === 2) {
            if (!isAdmin) {
                sendJson(res, 401, { error: 'مطلوب تسجيل دخول القائد.' });
                return;
            }
            const yearStr = segments[1] ?? '';
            if (!/^\d{4}$/.test(yearStr)) {
                sendJson(res, 400, { error: 'السنة غير صالحة.' });
                return;
            }
            const years = await sbRpc<string[]>('scout_delete_year', { p_year: yearStr });
            sendJson(res, 200, { deleted: yearStr, years });
            return;
        }

        // GET /api/payments?year=YYYY
        if (method === 'GET' && route === 'payments') {
            const yearParam = url.searchParams.get('year');
            if (yearParam !== null) {
                const yearNum = Number(yearParam);
                if (!Number.isInteger(yearNum) || yearNum < MIN_YEAR || yearNum > MAX_YEAR) {
                    sendJson(res, 400, { error: 'السنة غير صحيحة.' });
                    return;
                }
                const records = await fetchYearPayments(String(yearNum));
                sendJson(res, 200, { year: String(yearNum), records });
                return;
            }
            const records = await fetchAllPayments();
            sendJson(res, 200, { records });
            return;
        }

        // POST /api/payments/toggle (admin)
        if (method === 'POST' && route === 'payments/toggle') {
            if (!isAdmin) {
                sendJson(res, 401, { error: 'مطلوب تسجيل دخول القائد.' });
                return;
            }
            const body = await readJsonBody(req);
            const boyNumber = Number(body.boyNumber);
            const yearNum = Number(body.year);
            const month = Number(body.month);

            if (!Number.isInteger(boyNumber) || boyNumber <= 0) {
                sendJson(res, 400, { error: 'رقم الشبل غير صحيح.' });
                return;
            }
            if (!Number.isInteger(yearNum) || yearNum < MIN_YEAR || yearNum > MAX_YEAR) {
                sendJson(res, 400, { error: 'السنة غير صحيحة.' });
                return;
            }
            if (!Number.isInteger(month) || month < 0 || month >= MONTHS.length) {
                sendJson(res, 400, { error: 'الشهر غير صحيح.' });
                return;
            }

            const result = await sbRpc<{ paid: boolean; months: number[] }>('scout_toggle_payment', {
                p_boy_number: boyNumber,
                p_year: String(yearNum),
                p_month: month,
            });
            sendJson(res, 200, {
                boyNumber,
                year: String(yearNum),
                month,
                paid: result.paid,
                months: result.months,
            });
            return;
        }

        // GET /api/payments/backup (admin)
        if (method === 'GET' && route === 'payments/backup') {
            if (!isAdmin) {
                sendJson(res, 401, { error: 'مطلوب تسجيل دخول القائد.' });
                return;
            }
            const records = await fetchAllPayments();
            sendJson(res, 200, { records });
            return;
        }

        // POST /api/payments/restore (admin)
        if (method === 'POST' && route === 'payments/restore') {
            if (!isAdmin) {
                sendJson(res, 401, { error: 'مطلوب تسجيل دخول القائد.' });
                return;
            }
            const body = await readJsonBody(req);
            const raw = body.records;
            if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
                sendJson(res, 400, { error: 'النسخة مش صالحة.' });
                return;
            }
            await sbRpc<boolean>('scout_restore_payments', { p_records: raw });
            const records = await fetchAllPayments();
            sendJson(res, 200, { restored: true, records });
            return;
        }

        sendJson(res, 404, { error: 'المسار غير موجود.' });
    } catch (err) {
        if (err instanceof Error && err.message === 'PAYLOAD_TOO_LARGE') {
            sendJson(res, 413, { error: 'حجم البيانات كبير جداً.' });
            return;
        }
        if (err instanceof Error && err.message.includes('duplicate key')) {
            sendJson(res, 409, { error: 'القيمة موجودة بالفعل.' });
            return;
        }
        if (err instanceof Error && err.message.includes('At least one year')) {
            sendJson(res, 400, { error: 'لازم يكون في سنة واحدة على الأقل.' });
            return;
        }
        console.error('API error:', err);
        sendJson(res, 500, { error: 'حصل خطأ في السيرفر.' });
    }
}
