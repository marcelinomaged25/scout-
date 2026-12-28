export interface Boy {
    n: number;
    name: string;
}

export type YearRecords = Record<string, number[]>;
export type Records = Record<string, YearRecords>;

export interface AppConfig {
    fee: number;
    months: readonly string[];
    yearFee: number;
    instapayNumber: string;
    instapayUrl: string;
}
