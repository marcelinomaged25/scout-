export interface Boy {
    n: number;
    name: string;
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
