export interface Boy {
    n: number;
    name: string;
    avatarUrl?: string | null;
    phone1?: string | null;
    phone2?: string | null;
    address?: string | null;
    birthDate?: string | null;
    confessionFather?: string | null;
    notes?: string | null;
}

export type PaymentMethod = 'cash' | 'instapay';

export interface PaymentMeta {
    method: PaymentMethod;
    paidAt: string;
    recordedBy: string | null;
}

export type YearRecords = Record<string, number[]>;
export type YearPaymentMeta = Record<string, Record<number, PaymentMeta>>;
export type Records = Record<string, YearRecords>;

export interface AppConfig {
    fee: number;
    months: string[];
    yearFee: number;
    instapayHandle: string;
    instapayUrl: string;
}

export interface PendingRequest {
    boyNumber: number;
    boyName: string;
    year: string;
    months: number[];
    note: string | null;
    receiptUrl?: string | null;
    amount: number;
}

export interface BoyYearHistory {
    year: string;
    months: number[];
    paidCount: number;
    totalPaid: number;
}

export type ExpenseKind = 'expense' | 'support';

export interface Expense {
    id: string;
    year: number;
    kind: ExpenseKind;
    title: string;
    amount: number;
    category: string;
    spentBy: string | null;
    spentAt: string;
}

export type LeaderRole = 'owner' | 'leader';

export interface Leader {
    id: string;
    name: string;
    role: LeaderRole;
    active: boolean;
    createdAt: string;
}

export interface AuditEntry {
    id: string;
    leaderName: string;
    action: string;
    details: string;
    createdAt: string;
}

export interface TelegramConfig {
    enabled: boolean;
    botTokenMasked: string;
    hasToken: boolean;
    chatId: string;
    notifyOnPending: boolean;
    notifyOnExpense: boolean;
    notifyOnOverdue: boolean;
    overdueInterval: 1 | 3;
    source: 'database' | 'env' | 'none';
}
