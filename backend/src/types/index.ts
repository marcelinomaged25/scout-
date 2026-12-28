export interface Boy {
    n: number;
    name: string;
    avatarUrl?: string | null;
    phone1?: string | null;
    phone2?: string | null;
}

export type YearRecords = Record<string, number[]>;
export type Records = Record<string, YearRecords>;

export interface PendingRequest {
    boyNumber: number;
    boyName: string;
    year: string;
    months: number[];
    note: string | null;
    receiptUrl: string | null;
    amount: number;
}
