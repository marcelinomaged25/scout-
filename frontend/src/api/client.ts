import type {
    AppConfig,
    AuditEntry,
    Boy,
    BoyYearHistory,
    Expense,
    ExpenseKind,
    Leader,
    LeaderRole,
    PaymentMethod,
    PendingRequest,
    Records,
    TelegramConfig,
    YearPaymentMeta,
    YearRecords,
} from '../types';

const TOKEN_STORAGE_KEY = 'shb-admin-token.v1';
const API_BASE = `${(import.meta.env.VITE_API_URL ?? '').replace(/\/+$/, '')}/api`;

export function getStoredToken(): string | null {
    try {
        window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    } catch {
        // Ignore storage errors
    }
    try {
        return window.sessionStorage.getItem(TOKEN_STORAGE_KEY);
    } catch {
        return null;
    }
}

export function setStoredToken(token: string | null) {
    try {
        window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    } catch {
        // Ignore storage errors
    }
    try {
        if (token) window.sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
        else window.sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    } catch {
        // Ignore storage errors
    }
}

export function getStoredSessionHint(): { admin: boolean; leaderName?: string; role?: LeaderRole } {
    const token = getStoredToken();
    if (!token || !token.includes('.')) return { admin: false };
    try {
        const [payloadPart] = token.split('.');
        if (!payloadPart) return { admin: false };
        const base64 = payloadPart.replace(/-/g, '+').replace(/_/g, '/');
        const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
        const binary = window.atob(padded);
        const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
        const decoded = JSON.parse(new TextDecoder().decode(bytes)) as {
            role?: unknown;
            name?: unknown;
            exp?: unknown;
        };
        const exp = Number(decoded.exp);
        if (!Number.isFinite(exp) || Date.now() > exp) return { admin: false };
        if (decoded.role !== 'owner' && decoded.role !== 'leader') return { admin: false };
        if (typeof decoded.name !== 'string' || !decoded.name.trim()) return { admin: false };
        return { admin: true, leaderName: decoded.name, role: decoded.role };
    } catch {
        return { admin: false };
    }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
    const token = getStoredToken();
    const headers = new Headers(options.headers);
    if (options.body && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
    }
    if (token) {
        headers.set('Authorization', `Bearer ${token}`);
    }

    const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
        throw new Error(typeof data.error === 'string' ? data.error : 'حصل خطأ في الاتصال بالسيرفر.');
    }
    return data as T;
}

export const api = {
    getConfig: () => request<AppConfig>('/config'),

    checkAuth: () => request<{ admin: boolean; leaderName?: string; role?: LeaderRole }>('/auth/me'),

    login: (name: string, password: string) =>
        request<{ token: string; admin: boolean; leaderName?: string; role?: LeaderRole }>('/auth/login', {
            method: 'POST',
            body: JSON.stringify({ name, password }),
        }),

    getBoys: () => request<{ boys: Boy[] }>('/boys'),

    addBoy: (payload: {
        name: string;
        phone1?: string | null;
        phone2?: string | null;
        avatarUrl?: string | null;
        address?: string | null;
        birthDate?: string | null;
        confessionFather?: string | null;
        notes?: string | null;
    }) =>
        request<{ boy: Boy }>('/boys', {
            method: 'POST',
            body: JSON.stringify(payload),
        }),

    updateBoy: (
        boyNumber: number,
        payload: {
            name: string;
            phone1?: string | null;
            phone2?: string | null;
            avatarUrl?: string | null;
            address?: string | null;
            birthDate?: string | null;
            confessionFather?: string | null;
            notes?: string | null;
        },
    ) =>
        request<{ boy: Boy }>(`/boys/${boyNumber}`, {
            method: 'PATCH',
            body: JSON.stringify(payload),
        }),

    deleteBoy: (boyNumber: number) =>
        request<{ deleted: number }>(`/boys/${boyNumber}`, {
            method: 'DELETE',
        }),

    getYears: () => request<{ currentYear?: string; years: string[] }>('/years'),

    getBoyHistory: (boyNumber: number) =>
        request<{ boyNumber: number; currentYear: string; history: BoyYearHistory[] }>(
            `/payments/history/${boyNumber}`,
        ),

    getPaymentsByYear: (year: string) =>
        request<{ year: string; records: YearRecords; pending?: YearRecords; meta?: YearPaymentMeta }>(
            `/payments?year=${encodeURIComponent(year)}`,
        ),

    uploadReceipt: (dataUrl: string) =>
        request<{ url: string }>('/receipts', {
            method: 'POST',
            body: JSON.stringify({ dataUrl }),
        }),

    submitPending: (boyNumber: number, year: string, months: number[], note: string, receiptUrl?: string) =>
        request<{ boyNumber: number; year: string; pendingMonths: number[] }>('/payments/submit', {
            method: 'POST',
            body: JSON.stringify({ boyNumber, year: Number(year), months, note, receiptUrl }),
        }),

    getPendingRequests: () => request<{ requests: PendingRequest[] }>('/payments/pending'),

    approvePending: (boyNumber: number, year: string, months: number[]) =>
        request<{ boyNumber: number; year: string; paidMonths: number[] }>('/payments/pending/approve', {
            method: 'POST',
            body: JSON.stringify({ boyNumber, year: Number(year), months }),
        }),

    rejectPending: (boyNumber: number, year: string, months: number[]) =>
        request<{ boyNumber: number; year: string; rejected: number[] }>('/payments/pending/reject', {
            method: 'POST',
            body: JSON.stringify({ boyNumber, year: Number(year), months }),
        }),

    togglePayment: (boyNumber: number, year: string, month: number, method: PaymentMethod = 'cash') =>
        request<{ boyNumber: number; year: string; month: number; paid: boolean; months: number[] }>(
            '/payments/toggle',
            {
                method: 'POST',
                body: JSON.stringify({ boyNumber, year: Number(year), month, method }),
            },
        ),

    getBackup: () => request<{ records: Records }>('/payments/backup'),

    restoreBackup: (records: Records) =>
        request<{ restored: boolean; records: Records }>('/payments/restore', {
            method: 'POST',
            body: JSON.stringify({ records }),
        }),

    // Expenses & Support (Team Treasury)
    getExpenses: (year: string) =>
        request<{ year: number; expenses: Expense[]; totalExpenses: number; totalSupport?: number }>(
            `/expenses?year=${encodeURIComponent(year)}`,
        ),

    addExpense: (payload: { year: number; kind?: ExpenseKind; title: string; amount: number; category: string }) =>
        request<{ expense: Expense }>('/expenses', {
            method: 'POST',
            body: JSON.stringify(payload),
        }),

    deleteExpense: (id: string) =>
        request<{ deleted: string }>(`/expenses/${encodeURIComponent(id)}`, {
            method: 'DELETE',
        }),

    // Multi-Leader & Audit Log
    getLeaders: () => request<{ leaders: Leader[] }>('/leaders'),

    addLeader: (name: string, password: string) =>
        request<{ leader: Leader }>('/leaders', {
            method: 'POST',
            body: JSON.stringify({ name, password }),
        }),

    deleteLeader: (id: string) =>
        request<{ deleted: string }>(`/leaders/${encodeURIComponent(id)}`, {
            method: 'DELETE',
        }),

    getAuditLog: () => request<{ entries: AuditEntry[] }>('/leaders/audit'),

    // Telegram Notifications
    getTelegramConfig: () => request<{ config: TelegramConfig }>('/telegram'),

    saveTelegramConfig: (payload: {
        enabled: boolean;
        botToken?: string;
        chatId: string;
        notifyOnPending: boolean;
        notifyOnExpense: boolean;
        notifyOnOverdue?: boolean;
        overdueInterval?: 1 | 3;
    }) =>
        request<{ config: TelegramConfig }>('/telegram/config', {
            method: 'POST',
            body: JSON.stringify(payload),
        }),

    detectTelegramChat: (botToken?: string) =>
        request<{ chatId: string; chatTitle: string; username: string | null }>('/telegram/detect-chat', {
            method: 'POST',
            body: JSON.stringify({ botToken }),
        }),

    testTelegram: () =>
        request<{ ok: boolean }>('/telegram/test', {
            method: 'POST',
        }),

    sendTelegramOverdue: () =>
        request<{ ok: boolean; sent: boolean; overdueCount?: number; totalAmount?: number }>(
            '/telegram/send-overdue',
            {
                method: 'POST',
            },
        ),
};
