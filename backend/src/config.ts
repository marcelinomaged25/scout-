import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..', '..');

dotenv.config({ path: path.join(rootDir, '.env') });

export const MONTHS = [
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

export const MIN_YEAR = 2027;
export const MAX_YEAR = 2100;

export function getActiveYear(now: Date = new Date()): number {
    return Math.max(MIN_YEAR, Math.min(MAX_YEAR, now.getFullYear()));
}

const isProduction = process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);
const defaultSecret = 'shabbal-local-dev-secret-change-in-prod';
const tokenSecret = process.env.TOKEN_SECRET ?? defaultSecret;

if (isProduction && tokenSecret === defaultSecret) {
    console.warn('[SECURITY] TOKEN_SECRET is using the default value in production. Set a strong secret.');
}

const corsOrigins = (process.env.CORS_ORIGIN ?? 'http://localhost:5173')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

export const config = {
    isProduction,
    isVercel: Boolean(process.env.VERCEL),
    port: Number(process.env.PORT ?? 4000),
    fee: Number(process.env.MONTHLY_FEE ?? 15),
    months: MONTHS,
    instapayHandle: process.env.INSTAPAY_HANDLE ?? 'marcelino_maged@instapay',
    instapayUrl: process.env.INSTAPAY_URL ?? 'https://ipn.eg/S/marcelino_maged/instapay/9aNmmZ',
    adminCode: process.env.ADMIN_CODE ?? '4420',
    tokenSecret,
    corsOrigins,
    supabaseUrl: (process.env.SUPABASE_URL ?? '').replace(/\/+$/, ''),
    supabaseKey: process.env.SUPABASE_ANON_KEY ?? '',
    supabaseApiSecret: process.env.SUPABASE_API_SECRET ?? '',
    telegramBotToken: (process.env.TELEGRAM_BOT_TOKEN ?? '').trim(),
    telegramChatId: (process.env.TELEGRAM_CHAT_ID ?? '').trim(),
    appUrl: (process.env.APP_URL ?? '').replace(/\/+$/, ''),
    dbPath: process.env.DB_PATH
        ? path.resolve(rootDir, process.env.DB_PATH)
        : path.join(rootDir, 'database', 'shabbal.db'),
    schemaPath: path.join(rootDir, 'database', 'schema.sql'),
    seedPath: path.join(rootDir, 'database', 'seed.sql'),
};
