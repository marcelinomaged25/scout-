import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from '../config.js';
import { store } from '../db/store.js';
import type { TelegramConfig } from '../types/index.js';

const SETTINGS_KEY = 'telegram_config';
const TELEGRAM_API_BASE = 'https://api.telegram.org';
const REQUEST_TIMEOUT_MS = 8000;
const PHOTO_UPLOAD_TIMEOUT_MS = 10000;

const BOT_TOKEN_REGEX = /^\d+:[A-Za-z0-9_-]{20,}$/;
const CHAT_ID_REGEX = /^-?\d{5,20}$/;
const RECEIPT_FILENAME_REGEX = /^[a-zA-Z0-9_-]+\.(jpg|png|webp)$/;

const EXT_TO_MIME: Record<string, string> = {
    jpg: 'image/jpeg',
    png: 'image/png',
    webp: 'image/webp',
};

const __dirname = path.dirname(fileURLToPath(import.meta.url));

interface StoredTelegramConfig {
    enabled: boolean;
    botToken: string;
    chatId: string;
    notifyOnPending: boolean;
    notifyOnExpense: boolean;
}

interface ResolvedTelegramConfig extends StoredTelegramConfig {
    source: 'database' | 'env' | 'none';
    dbBotToken: string;
    dbChatId: string;
}

interface TelegramApiResponse<T = unknown> {
    ok: boolean;
    result?: T;
    description?: string;
    error_code?: number;
}

interface TelegramChat {
    id: number | string;
    title?: string;
    first_name?: string;
    last_name?: string;
    username?: string;
}

interface TelegramUpdate {
    update_id: number;
    message?: { chat?: TelegramChat };
    my_chat_member?: { chat?: TelegramChat };
    channel_post?: { chat?: TelegramChat };
}

interface TelegramSentMessage {
    message_id: number;
    from?: { username?: string };
}

export interface SaveTelegramConfigInput {
    enabled?: boolean;
    botToken?: string;
    clearToken?: boolean;
    chatId?: string;
    notifyOnPending?: boolean;
    notifyOnExpense?: boolean;
}

export interface PendingTransferNotificationPayload {
    boyNumber: number;
    boyName: string;
    year: string;
    months: number[];
    amount: number;
    note: string | null;
    receiptUrl: string | null;
}

export interface ExpenseNotificationPayload {
    kind?: 'expense' | 'support';
    title: string;
    amount: number;
    category: string;
    spentBy: string;
    year: number;
}

export class TelegramError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'TelegramError';
    }
}

function escapeHtml(value: string): string {
    return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

export function maskToken(token: string): string {
    const trimmed = token.trim();
    if (!trimmed) return '';

    const colonIdx = trimmed.indexOf(':');
    if (colonIdx > 0) {
        const prefix = trimmed.slice(0, colonIdx);
        const secret = trimmed.slice(colonIdx + 1);
        if (secret.length <= 6) {
            return `${prefix}:***`;
        }
        return `${prefix}:${secret.slice(0, 2)}...${secret.slice(-3)}`;
    }

    if (trimmed.length <= 8) return '***';
    return `${trimmed.slice(0, 4)}...${trimmed.slice(-3)}`;
}

function parseStoredConfig(raw: string | null): Partial<StoredTelegramConfig> | null {
    if (!raw) return null;
    try {
        const parsed: unknown = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
            return null;
        }
        return parsed as Partial<StoredTelegramConfig>;
    } catch {
        return null;
    }
}

async function resolveRawConfig(): Promise<ResolvedTelegramConfig> {
    const rawSetting = await store.getSetting(SETTINGS_KEY);
    const stored = parseStoredConfig(rawSetting);

    const dbBotToken = typeof stored?.botToken === 'string' ? stored.botToken.trim() : '';
    const dbChatId = typeof stored?.chatId === 'string' ? stored.chatId.trim() : '';

    const envBotToken = (config.telegramBotToken ?? '').trim();
    const envChatId = (config.telegramChatId ?? '').trim();

    const botToken = dbBotToken || envBotToken;
    const chatId = dbChatId || envChatId;

    let source: 'database' | 'env' | 'none' = 'none';
    if (dbBotToken || dbChatId) {
        source = 'database';
    } else if (envBotToken || envChatId) {
        source = 'env';
    }

    const enabled =
        typeof stored?.enabled === 'boolean'
            ? stored.enabled
            : Boolean(botToken && chatId);
    const notifyOnPending =
        typeof stored?.notifyOnPending === 'boolean' ? stored.notifyOnPending : true;
    const notifyOnExpense =
        typeof stored?.notifyOnExpense === 'boolean' ? stored.notifyOnExpense : true;

    return {
        enabled,
        botToken,
        chatId,
        notifyOnPending,
        notifyOnExpense,
        source,
        dbBotToken,
        dbChatId,
    };
}

function mapTelegramApiError(status: number, description?: string): string {
    if (status === 401) {
        return 'الـ Bot Token غير صحيح. تأكد منه من @BotFather.';
    }
    if (status === 403) {
        return 'البوت محظور من المحادثة.';
    }
    const lowerDesc = (description ?? '').toLowerCase();
    if (
        status === 400 &&
        (lowerDesc.includes('chat not found') ||
            lowerDesc.includes('chat_id') ||
            lowerDesc.includes('peer_id_invalid'))
    ) {
        return 'الـ Chat ID غير صحيح أو لسه مبعتش /start للبوت.';
    }
    if (status === 429) {
        return 'تم إرسال رسايل كتير لتليجرام. استنى شوية وجرّب تاني.';
    }
    if (description) {
        return `تعذر الإرسال عبر تليجرام: ${description}`;
    }
    return `تعذر الاتصال بتليجرام (كود ${status}).`;
}

async function callTelegramJson<T>(
    botToken: string,
    method: string,
    body?: Record<string, unknown>,
    timeoutMs: number = REQUEST_TIMEOUT_MS,
): Promise<{ status: number; data: TelegramApiResponse<T> }> {
    const url = `${TELEGRAM_API_BASE}/bot${botToken}/${method}`;
    let res: Response;
    try {
        res = await fetch(url, {
            method: body ? 'POST' : 'GET',
            headers: body ? { 'Content-Type': 'application/json' } : undefined,
            body: body ? JSON.stringify(body) : undefined,
            signal: AbortSignal.timeout(timeoutMs),
        });
    } catch {
        throw new TelegramError('تعذر الاتصال بخوادم تليجرام. تأكد من الاتصال بالإنترنت وجرّب تاني.');
    }

    let data: TelegramApiResponse<T>;
    try {
        data = (await res.json()) as TelegramApiResponse<T>;
    } catch {
        data = { ok: false };
    }

    return { status: res.status, data };
}

function buildReplyMarkup(): { inline_keyboard: { text: string; url: string }[][] } | undefined {
    const appUrl = (config.appUrl ?? '').trim();
    if (!appUrl) return undefined;
    if (!appUrl.startsWith('https://') && !appUrl.startsWith('http://')) {
        return undefined;
    }
    return {
        inline_keyboard: [[{ text: '🔗 فتح طلبات التأكيد', url: appUrl }]],
    };
}

async function readLocalReceiptFile(receiptUrl: string): Promise<{ buffer: Buffer; filename: string; mimeType: string } | null> {
    const rawName = receiptUrl.slice('/api/receipts/file/'.length);
    const basename = path.basename(rawName);
    if (!RECEIPT_FILENAME_REGEX.test(basename)) {
        return null;
    }

    const candidates = [
        path.resolve(process.cwd(), 'uploads', 'receipts', basename),
        path.resolve(path.dirname(config.dbPath), '..', 'backend', 'uploads', 'receipts', basename),
        path.resolve(__dirname, '..', '..', 'uploads', 'receipts', basename),
    ];

    for (const filePath of candidates) {
        try {
            const buffer = await fs.readFile(filePath);
            const ext = basename.split('.').pop()?.toLowerCase() ?? '';
            const mimeType = EXT_TO_MIME[ext] ?? 'application/octet-stream';
            return { buffer, filename: basename, mimeType };
        } catch {
            // Try next candidate path
        }
    }

    return null;
}

async function sendLocalPhoto(
    botToken: string,
    chatId: string,
    caption: string,
    file: { buffer: Buffer; filename: string; mimeType: string },
    replyMarkup?: { inline_keyboard: { text: string; url: string }[][] },
): Promise<boolean> {
    const formData = new FormData();
    formData.append('chat_id', chatId);
    formData.append('caption', caption);
    formData.append('parse_mode', 'HTML');
    if (replyMarkup) {
        formData.append('reply_markup', JSON.stringify(replyMarkup));
    }
    formData.append('photo', new Blob([new Uint8Array(file.buffer)], { type: file.mimeType }), file.filename);

    const res = await fetch(`${TELEGRAM_API_BASE}/bot${botToken}/sendPhoto`, {
        method: 'POST',
        body: formData,
        signal: AbortSignal.timeout(PHOTO_UPLOAD_TIMEOUT_MS),
    });
    const data = (await res.json().catch(() => ({ ok: false }))) as TelegramApiResponse;
    return res.ok && data.ok;
}

export const telegramService = {
    async getConfig(): Promise<TelegramConfig> {
        const raw = await resolveRawConfig();
        return {
            enabled: raw.enabled,
            botTokenMasked: maskToken(raw.botToken),
            hasToken: Boolean(raw.botToken),
            chatId: raw.chatId,
            notifyOnPending: raw.notifyOnPending,
            notifyOnExpense: raw.notifyOnExpense,
            source: raw.source,
        };
    },

    async saveConfig(input: SaveTelegramConfigInput): Promise<TelegramConfig> {
        const raw = await resolveRawConfig();

        let nextBotToken = raw.dbBotToken;
        if (input.clearToken === true) {
            nextBotToken = '';
        } else if (input.botToken !== undefined) {
            if (typeof input.botToken !== 'string') {
                throw new TelegramError('صيغة الـ Bot Token غير صحيحة.');
            }
            const trimmedToken = input.botToken.trim();
            if (trimmedToken !== '') {
                if (!BOT_TOKEN_REGEX.test(trimmedToken)) {
                    throw new TelegramError('الـ Bot Token غير صحيح. تأكد من نسخه كامل من @BotFather.');
                }
                nextBotToken = trimmedToken;
            }
        }

        let nextChatId = raw.dbChatId;
        if (input.chatId !== undefined) {
            if (typeof input.chatId !== 'string') {
                throw new TelegramError('صيغة الـ Chat ID غير صحيحة.');
            }
            const trimmedChatId = input.chatId.trim();
            if (trimmedChatId !== '' && !CHAT_ID_REGEX.test(trimmedChatId)) {
                throw new TelegramError('الـ Chat ID غير صحيح. لازم يكون أرقام فقط (وممكن يبدأ بـ - للمجموعات).');
            }
            nextChatId = trimmedChatId;
        }

        const toSave: StoredTelegramConfig = {
            enabled: typeof input.enabled === 'boolean' ? input.enabled : raw.enabled,
            botToken: nextBotToken,
            chatId: nextChatId,
            notifyOnPending:
                typeof input.notifyOnPending === 'boolean' ? input.notifyOnPending : raw.notifyOnPending,
            notifyOnExpense:
                typeof input.notifyOnExpense === 'boolean' ? input.notifyOnExpense : raw.notifyOnExpense,
        };

        await store.setSetting(SETTINGS_KEY, JSON.stringify(toSave));
        return this.getConfig();
    },

    async detectChatId(botTokenInput?: string): Promise<{ chatId: string; chatTitle: string; username: string | null }> {
        const raw = await resolveRawConfig();
        const providedToken = typeof botTokenInput === 'string' ? botTokenInput.trim() : '';

        if (providedToken && !BOT_TOKEN_REGEX.test(providedToken)) {
            throw new TelegramError('الـ Bot Token غير صحيح. تأكد منه من @BotFather.');
        }

        const token = providedToken || raw.botToken;
        if (!token) {
            throw new TelegramError('أدخل الـ Bot Token الأول عشان نقدر نكتشف المحادثة.');
        }

        const { status, data } = await callTelegramJson<TelegramUpdate[]>(
            token,
            'getUpdates?limit=20',
            undefined,
            REQUEST_TIMEOUT_MS,
        );

        if (status === 401) {
            throw new TelegramError('الـ Bot Token غير صحيح. تأكد منه من @BotFather.');
        }
        if (status < 200 || status >= 300 || !data.ok) {
            throw new TelegramError(mapTelegramApiError(status, data.description));
        }

        const updates = Array.isArray(data.result) ? [...data.result] : [];
        updates.sort((a, b) => b.update_id - a.update_id);

        let foundChat: TelegramChat | undefined;
        for (const update of updates) {
            const chat =
                update.message?.chat ??
                update.my_chat_member?.chat ??
                update.channel_post?.chat;
            if (chat && chat.id !== undefined && chat.id !== null) {
                foundChat = chat;
                break;
            }
        }

        if (!foundChat) {
            throw new TelegramError(
                'مفيش رسايل وصلت للبوت لسه. افتح البوت على تليجرام وابعتله /start وبعدين دوس اكتشاف تاني.',
            );
        }

        const chatTitle =
            foundChat.title?.trim() ||
            [foundChat.first_name, foundChat.last_name].filter(Boolean).join(' ').trim() ||
            (foundChat.username ? `@${foundChat.username}` : `Chat ${foundChat.id}`);

        return {
            chatId: String(foundChat.id),
            chatTitle,
            username: foundChat.username ? foundChat.username : null,
        };
    },

    async sendTestMessage(): Promise<{ ok: true; botUsername?: string }> {
        const raw = await resolveRawConfig();
        if (!raw.botToken) {
            throw new TelegramError('الـ Bot Token غير مضبوط. أدخل التوكن واحفظ الإعدادات الأول.');
        }
        if (!raw.chatId) {
            throw new TelegramError('الـ Chat ID غير مضبوط. أدخل الـ Chat ID أو استخدم الاكتشاف التلقائي الأول.');
        }

        const text =
            '✅ <b>تم ربط إشعارات فريق أشبال بنجاح!</b>\n\n' +
            'أي طلب تحويل إنستاباي جديد هيوصلك هنا فوراً مع صورة الإيصال وتفاصيل الشهور.';

        const { status, data } = await callTelegramJson<TelegramSentMessage>(raw.botToken, 'sendMessage', {
            chat_id: raw.chatId,
            text,
            parse_mode: 'HTML',
        });

        if (status < 200 || status >= 300 || !data.ok) {
            throw new TelegramError(mapTelegramApiError(status, data.description));
        }

        const botUsername = data.result?.from?.username;
        return botUsername ? { ok: true, botUsername } : { ok: true };
    },

    async notifyPendingTransfer(payload: PendingTransferNotificationPayload): Promise<void> {
        try {
            const raw = await resolveRawConfig();
            if (!raw.enabled || !raw.notifyOnPending || !raw.botToken || !raw.chatId) {
                return;
            }

            const monthNames = payload.months
                .map((m) => config.months[m] ?? String(m + 1))
                .join('، ');

            const lines = [
                '🔔 <b>طلب تأكيد اشتراك جديد — فريق أشبال</b>',
                '',
                `👤 <b>الفرد:</b> #${payload.boyNumber} — ${escapeHtml(payload.boyName)}`,
                `📅 <b>الشهور:</b> ${escapeHtml(monthNames)} (سنة ${escapeHtml(String(payload.year))})`,
                `💰 <b>المبلغ:</b> ${payload.amount} جنيه (إنستاباي)`,
            ];

            if (payload.note && payload.note.trim()) {
                lines.push(`📝 <b>المرجع:</b> ${escapeHtml(payload.note.trim())}`);
            }

            const messageText = lines.join('\n');
            const replyMarkup = buildReplyMarkup();

            if (payload.receiptUrl) {
                try {
                    if (payload.receiptUrl.startsWith('https://')) {
                        const body: Record<string, unknown> = {
                            chat_id: raw.chatId,
                            photo: payload.receiptUrl,
                            caption: messageText,
                            parse_mode: 'HTML',
                        };
                        if (replyMarkup) {
                            body.reply_markup = replyMarkup;
                        }
                        const { status, data } = await callTelegramJson(
                            raw.botToken,
                            'sendPhoto',
                            body,
                            PHOTO_UPLOAD_TIMEOUT_MS,
                        );
                        if (status >= 200 && status < 300 && data.ok) {
                            return;
                        }
                        console.error(
                            '[Telegram] sendPhoto (URL) failed, falling back to sendMessage:',
                            status,
                            data.description,
                        );
                    } else if (payload.receiptUrl.startsWith('/api/receipts/file/')) {
                        const localFile = await readLocalReceiptFile(payload.receiptUrl);
                        if (localFile) {
                            const sent = await sendLocalPhoto(
                                raw.botToken,
                                raw.chatId,
                                messageText,
                                localFile,
                                replyMarkup,
                            );
                            if (sent) {
                                return;
                            }
                            console.error('[Telegram] sendPhoto (local file) failed, falling back to sendMessage.');
                        } else {
                            console.error(
                                '[Telegram] Local receipt file not found, falling back to sendMessage:',
                                payload.receiptUrl,
                            );
                        }
                    }
                } catch (photoErr) {
                    console.error('[Telegram] sendPhoto error, falling back to sendMessage:', photoErr);
                }
            }

            const body: Record<string, unknown> = {
                chat_id: raw.chatId,
                text: messageText,
                parse_mode: 'HTML',
            };
            if (replyMarkup) {
                body.reply_markup = replyMarkup;
            }
            const { status, data } = await callTelegramJson(raw.botToken, 'sendMessage', body);
            if (status < 200 || status >= 300 || !data.ok) {
                console.error('[Telegram] sendMessage failed for pending transfer:', status, data.description);
            }
        } catch (err) {
            console.error('[Telegram] notifyPendingTransfer error:', err);
        }
    },

    async notifyExpense(payload: ExpenseNotificationPayload): Promise<void> {
        try {
            const raw = await resolveRawConfig();
            if (!raw.enabled || !raw.notifyOnExpense || !raw.botToken || !raw.chatId) {
                return;
            }

            const isSupport = payload.kind === 'support';
            const text = [
                isSupport
                    ? '💚 <b>دعم جديد — خزنة فريق أشبال</b>'
                    : '💸 <b>مصروف جديد — خزنة فريق أشبال</b>',
                '',
                `🏷️ <b>البند:</b> ${escapeHtml(payload.title)}`,
                `📂 <b>التصنيف:</b> ${escapeHtml(payload.category)}`,
                `💰 <b>المبلغ:</b> ${isSupport ? '+' : '-'}${payload.amount} جنيه`,
                `👤 <b>بواسطة:</b> ${escapeHtml(payload.spentBy)}`,
                `📅 <b>السنة:</b> ${payload.year}`,
            ].join('\n');

            const { status, data } = await callTelegramJson(raw.botToken, 'sendMessage', {
                chat_id: raw.chatId,
                text,
                parse_mode: 'HTML',
            });

            if (status < 200 || status >= 300 || !data.ok) {
                console.error('[Telegram] sendMessage failed for expense:', status, data.description);
            }
        } catch (err) {
            console.error('[Telegram] notifyExpense error:', err);
        }
    },
};
