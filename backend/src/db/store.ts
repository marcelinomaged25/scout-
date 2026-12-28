import { config } from '../config.js';
import type { Boy, Records, YearRecords } from '../types/index.js';

export const useSupabase = (): boolean => Boolean(config.supabaseUrl && config.supabaseKey);

async function sbRest<T>(path: string): Promise<T> {
    const res = await fetch(`${config.supabaseUrl}/rest/v1/${path}`, {
        headers: {
            apikey: config.supabaseKey,
            Authorization: `Bearer ${config.supabaseKey}`,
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
    const res = await fetch(`${config.supabaseUrl}/rest/v1/rpc/${fnName}`, {
        method: 'POST',
        headers: {
            apikey: config.supabaseKey,
            Authorization: `Bearer ${config.supabaseKey}`,
            'Content-Type': 'application/json',
            Accept: 'application/json',
        },
        body: JSON.stringify({ p_secret: config.supabaseApiSecret, ...args }),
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

async function getLocalDb() {
    const mod = await import('./connection.js');
    return mod.getDb();
}

export const store = {
    async listBoys(): Promise<Boy[]> {
        if (useSupabase()) {
            const rows = await sbRest<Array<{ number: number; full_name: string }>>(
                'boys?select=number,full_name&active=eq.true&order=number.asc',
            );
            return rows.map((r) => ({ n: r.number, name: r.full_name }));
        }
        const db = await getLocalDb();
        return db
            .prepare('SELECT number AS n, name FROM boys ORDER BY number ASC')
            .all() as unknown as Boy[];
    },

    async addBoy(name: string): Promise<Boy> {
        if (useSupabase()) {
            return sbRpc<Boy>('scout_add_boy', { p_name: name });
        }
        const db = await getLocalDb();
        const maxRow = db.prepare('SELECT COALESCE(MAX(number), 0) AS maxNum FROM boys').get() as {
            maxNum: number;
        };
        const nextNumber = maxRow.maxNum + 1;
        db.prepare('INSERT INTO boys (number, name) VALUES (?, ?)').run(nextNumber, name);
        return { n: nextNumber, name };
    },

    async renameBoy(boyNumber: number, name: string): Promise<Boy | null> {
        if (useSupabase()) {
            return sbRpc<Boy | null>('scout_rename_boy', { p_number: boyNumber, p_name: name });
        }
        const db = await getLocalDb();
        const result = db.prepare('UPDATE boys SET name = ? WHERE number = ?').run(name, boyNumber);
        return result.changes === 0 ? null : { n: boyNumber, name };
    },

    async deleteBoy(boyNumber: number): Promise<boolean> {
        if (useSupabase()) {
            return sbRpc<boolean>('scout_delete_boy', { p_number: boyNumber });
        }
        const db = await getLocalDb();
        const result = db.prepare('DELETE FROM boys WHERE number = ?').run(boyNumber);
        return result.changes > 0;
    },

    async listYears(): Promise<string[]> {
        if (useSupabase()) {
            const rows = await sbRest<Array<{ label: string }>>('years?select=label&order=label.asc');
            return rows.map((r) => r.label);
        }
        const db = await getLocalDb();
        const rows = db.prepare('SELECT year FROM years ORDER BY year ASC').all() as Array<{ year: number }>;
        return rows.map((r) => String(r.year));
    },

    async addYear(yearNum: number): Promise<string[]> {
        if (useSupabase()) {
            return sbRpc<string[]>('scout_add_year', { p_year: String(yearNum) });
        }
        const db = await getLocalDb();
        const existing = db.prepare('SELECT year FROM years WHERE year = ?').get(yearNum);
        if (existing) {
            throw new Error('DUPLICATE_YEAR');
        }
        db.prepare('INSERT INTO years (year) VALUES (?)').run(yearNum);
        return this.listYears();
    },

    async deleteYear(yearStr: string): Promise<string[]> {
        if (useSupabase()) {
            return sbRpc<string[]>('scout_delete_year', { p_year: yearStr });
        }
        const yearNum = Number(yearStr);
        const current = await this.listYears();
        if (!current.includes(yearStr)) {
            throw new Error('YEAR_NOT_FOUND');
        }
        if (current.length <= 1) {
            throw new Error('MIN_ONE_YEAR');
        }
        const db = await getLocalDb();
        db.exec('BEGIN');
        try {
            db.prepare('DELETE FROM payments WHERE year = ?').run(yearNum);
            db.prepare('DELETE FROM years WHERE year = ?').run(yearNum);
            db.exec('COMMIT');
        } catch (err) {
            db.exec('ROLLBACK');
            throw err;
        }
        return this.listYears();
    },

    async getYearRecords(yearNum: number): Promise<YearRecords> {
        if (useSupabase()) {
            const years = await sbRest<Array<{ id: string }>>(
                `years?select=id&label=eq.${encodeURIComponent(String(yearNum))}`,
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
            const out: YearRecords = {};
            for (const p of payments) {
                const num = boyNumById.get(p.boy_id);
                if (num === undefined) continue;
                const key = String(num);
                if (!out[key]) out[key] = [];
                out[key].push(p.month - 1);
            }
            return out;
        }

        const db = await getLocalDb();
        const rows = db
            .prepare('SELECT boy_number, month FROM payments WHERE year = ? ORDER BY boy_number ASC, month ASC')
            .all(yearNum) as { boy_number: number; month: number }[];
        const out: YearRecords = {};
        for (const row of rows) {
            const key = String(row.boy_number);
            if (!out[key]) out[key] = [];
            out[key].push(row.month);
        }
        return out;
    },

    async getAllRecords(): Promise<Records> {
        if (useSupabase()) {
            const [years, boys, payments] = await Promise.all([
                sbRest<Array<{ id: string; label: string }>>('years?select=id,label'),
                sbRest<Array<{ id: string; number: number }>>('boys?select=id,number'),
                sbRest<Array<{ boy_id: string; year_id: string; month: number }>>(
                    'payments?select=boy_id,year_id,month&status=eq.paid&order=month.asc',
                ),
            ]);

            const yearById = new Map(years.map((y) => [y.id, y.label]));
            const boyNumById = new Map(boys.map((b) => [b.id, b.number]));
            const out: Records = {};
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

        const db = await getLocalDb();
        const rows = db
            .prepare('SELECT year, boy_number, month FROM payments ORDER BY year ASC, boy_number ASC, month ASC')
            .all() as { year: number; boy_number: number; month: number }[];
        const out: Records = {};
        for (const row of rows) {
            const y = String(row.year);
            const b = String(row.boy_number);
            if (!out[y]) out[y] = {};
            if (!out[y][b]) out[y][b] = [];
            out[y][b].push(row.month);
        }
        return out;
    },

    async togglePayment(
        boyNumber: number,
        yearNum: number,
        month: number,
    ): Promise<{ paid: boolean; months: number[] }> {
        if (useSupabase()) {
            return sbRpc<{ paid: boolean; months: number[] }>('scout_toggle_payment', {
                p_boy_number: boyNumber,
                p_year: String(yearNum),
                p_month: month,
            });
        }

        const db = await getLocalDb();
        const boyExists = db.prepare('SELECT 1 FROM boys WHERE number = ?').get(boyNumber);
        if (!boyExists) {
            throw new Error('BOY_NOT_FOUND');
        }
        const existing = db
            .prepare('SELECT id FROM payments WHERE boy_number = ? AND year = ? AND month = ?')
            .get(boyNumber, yearNum, month) as { id: number } | undefined;

        let paid: boolean;
        if (existing) {
            db.prepare('DELETE FROM payments WHERE id = ?').run(existing.id);
            paid = false;
        } else {
            db.prepare('INSERT INTO payments (boy_number, year, month) VALUES (?, ?, ?)').run(
                boyNumber,
                yearNum,
                month,
            );
            paid = true;
        }

        const boyMonths = (
            db
                .prepare('SELECT month FROM payments WHERE boy_number = ? AND year = ? ORDER BY month ASC')
                .all(boyNumber, yearNum) as { month: number }[]
        ).map((r) => r.month);

        return { paid, months: boyMonths };
    },

    async restorePayments(
        rawRecords: Record<string, unknown>,
        parsed: Array<{ year: number; boyNumber: number; month: number }>,
    ): Promise<Records> {
        if (useSupabase()) {
            await sbRpc<boolean>('scout_restore_payments', { p_records: rawRecords });
            return this.getAllRecords();
        }

        const db = await getLocalDb();
        const validBoys = new Set(
            (db.prepare('SELECT number FROM boys').all() as { number: number }[]).map((r) => r.number),
        );

        db.exec('BEGIN');
        try {
            db.exec('DELETE FROM payments');
            const insertYearStmt = db.prepare('INSERT OR IGNORE INTO years (year) VALUES (?)');
            const insertStmt = db.prepare(
                'INSERT OR IGNORE INTO payments (boy_number, year, month) VALUES (?, ?, ?)',
            );
            for (const entry of parsed) {
                if (validBoys.has(entry.boyNumber)) {
                    insertYearStmt.run(entry.year);
                    insertStmt.run(entry.boyNumber, entry.year, entry.month);
                }
            }
            db.exec('COMMIT');
        } catch (err) {
            db.exec('ROLLBACK');
            throw err;
        }

        return this.getAllRecords();
    },
};
