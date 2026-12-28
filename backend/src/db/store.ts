import { config, MIN_YEAR } from '../config.js';
import type { Boy, PendingRequest, Records, YearRecords } from '../types/index.js';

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
    async listBoys(includePhones = false): Promise<Boy[]> {
        if (useSupabase()) {
            const cols = includePhones
                ? 'number,full_name,avatar_url,phone1,phone2'
                : 'number,full_name,avatar_url';
            const rows = await sbRest<
                Array<{
                    number: number;
                    full_name: string;
                    avatar_url?: string | null;
                    phone1?: string | null;
                    phone2?: string | null;
                }>
            >(`boys?select=${cols}&active=eq.true&order=number.asc`);
            return rows.map((r) =>
                includePhones
                    ? {
                          n: r.number,
                          name: r.full_name,
                          avatarUrl: r.avatar_url ?? null,
                          phone1: r.phone1 ?? null,
                          phone2: r.phone2 ?? null,
                      }
                    : {
                          n: r.number,
                          name: r.full_name,
                          avatarUrl: r.avatar_url ?? null,
                      },
            );
        }
        const db = await getLocalDb();
        if (includePhones) {
            return db
                .prepare(
                    'SELECT number AS n, name, avatar_url AS avatarUrl, phone1, phone2 FROM boys ORDER BY number ASC',
                )
                .all() as unknown as Boy[];
        }
        return db
            .prepare('SELECT number AS n, name, avatar_url AS avatarUrl FROM boys ORDER BY number ASC')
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

    async updateBoy(
        boyNumber: number,
        fields: { name: string; phone1?: string | null; phone2?: string | null; avatarUrl?: string | null },
    ): Promise<Boy | null> {
        if (useSupabase()) {
            return sbRpc<Boy | null>('scout_update_boy', {
                p_number: boyNumber,
                p_name: fields.name,
                p_phone1: fields.phone1 ?? null,
                p_phone2: fields.phone2 ?? null,
                p_avatar_url: fields.avatarUrl ?? null,
            });
        }
        const db = await getLocalDb();
        const existing = db
            .prepare('SELECT avatar_url FROM boys WHERE number = ?')
            .get(boyNumber) as { avatar_url: string | null } | undefined;
        if (!existing) return null;

        const nextAvatar = fields.avatarUrl !== undefined ? fields.avatarUrl : existing.avatar_url;
        const nextP1 = fields.phone1 ?? null;
        const nextP2 = fields.phone2 ?? null;
        db.prepare('UPDATE boys SET name = ?, phone1 = ?, phone2 = ?, avatar_url = ? WHERE number = ?').run(
            fields.name,
            nextP1,
            nextP2,
            nextAvatar,
            boyNumber,
        );
        return { n: boyNumber, name: fields.name, phone1: nextP1, phone2: nextP2, avatarUrl: nextAvatar };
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

    async ensureYear(yearNum: number): Promise<void> {
        const current = await this.listYears();
        if (current.includes(String(yearNum))) return;
        try {
            await this.addYear(yearNum);
        } catch (err) {
            if (err instanceof Error && (err.message === 'DUPLICATE_YEAR' || err.message.includes('duplicate key'))) {
                return;
            }
            throw err;
        }
    },

    async getBoyHistory(
        boyNumber: number,
        beforeYear: number,
    ): Promise<Array<{ year: string; months: number[]; paidCount: number; totalPaid: number }>> {
        if (beforeYear <= MIN_YEAR) {
            return [];
        }

        const paidByYear = new Map<number, number[]>();
        for (let y = beforeYear - 1; y >= MIN_YEAR; y -= 1) {
            paidByYear.set(y, []);
        }

        if (useSupabase()) {
            const [years, boys] = await Promise.all([
                sbRest<Array<{ id: string; label: string }>>('years?select=id,label'),
                sbRest<Array<{ id: string; number: number }>>(
                    `boys?select=id,number&number=eq.${encodeURIComponent(String(boyNumber))}`,
                ),
            ]);
            const boyId = boys[0]?.id;
            if (boyId) {
                const yearById = new Map(years.map((y) => [y.id, Number(y.label)]));
                const payments = await sbRest<Array<{ year_id: string; month: number }>>(
                    `payments?select=year_id,month&boy_id=eq.${encodeURIComponent(boyId)}&status=eq.paid&order=month.asc`,
                );
                for (const p of payments) {
                    const yNum = yearById.get(p.year_id);
                    if (yNum === undefined || yNum < MIN_YEAR || yNum >= beforeYear) continue;
                    const list = paidByYear.get(yNum) ?? [];
                    list.push(p.month - 1);
                    paidByYear.set(yNum, list);
                }
            }
        } else {
            const db = await getLocalDb();
            const rows = db
                .prepare(
                    "SELECT year, month FROM payments WHERE boy_number = ? AND year >= ? AND year < ? AND status = 'paid' ORDER BY year DESC, month ASC",
                )
                .all(boyNumber, MIN_YEAR, beforeYear) as Array<{ year: number; month: number }>;
            for (const row of rows) {
                const list = paidByYear.get(row.year) ?? [];
                list.push(row.month);
                paidByYear.set(row.year, list);
            }
        }

        return [...paidByYear.entries()]
            .sort((a, b) => b[0] - a[0])
            .map(([y, months]) => {
                const sorted = [...new Set(months)].sort((a, b) => a - b);
                return {
                    year: String(y),
                    months: sorted,
                    paidCount: sorted.length,
                    totalPaid: sorted.length * config.fee,
                };
            });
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

    async getYearPayments(yearNum: number): Promise<{ paid: YearRecords; pending: YearRecords }> {
        const paid: YearRecords = {};
        const pending: YearRecords = {};

        if (useSupabase()) {
            const years = await sbRest<Array<{ id: string }>>(
                `years?select=id&label=eq.${encodeURIComponent(String(yearNum))}`,
            );
            const yearId = years[0]?.id;
            if (!yearId) return { paid, pending };

            const [boys, payments] = await Promise.all([
                sbRest<Array<{ id: string; number: number }>>('boys?select=id,number'),
                sbRest<Array<{ boy_id: string; month: number; status: string }>>(
                    `payments?select=boy_id,month,status&year_id=eq.${encodeURIComponent(yearId)}&order=month.asc`,
                ),
            ]);

            const boyNumById = new Map(boys.map((b) => [b.id, b.number]));
            for (const p of payments) {
                const num = boyNumById.get(p.boy_id);
                if (num === undefined) continue;
                const key = String(num);
                const target = p.status === 'pending' ? pending : paid;
                if (!target[key]) target[key] = [];
                target[key].push(p.month - 1);
            }
            return { paid, pending };
        }

        const db = await getLocalDb();
        const rows = db
            .prepare(
                'SELECT boy_number, month, status FROM payments WHERE year = ? ORDER BY boy_number ASC, month ASC',
            )
            .all(yearNum) as { boy_number: number; month: number; status: string }[];
        for (const row of rows) {
            const key = String(row.boy_number);
            const target = row.status === 'pending' ? pending : paid;
            if (!target[key]) target[key] = [];
            target[key].push(row.month);
        }
        return { paid, pending };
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
            .prepare(
                "SELECT year, boy_number, month FROM payments WHERE status = 'paid' ORDER BY year ASC, boy_number ASC, month ASC",
            )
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

    async submitPending(
        boyNumber: number,
        yearNum: number,
        months: number[],
        note: string | null,
        receiptUrl: string | null = null,
    ): Promise<number[]> {
        if (useSupabase()) {
            return sbRpc<number[]>('scout_submit_pending', {
                p_boy_number: boyNumber,
                p_year: String(yearNum),
                p_months: months,
                p_note: note,
                p_receipt_url: receiptUrl,
            });
        }

        const db = await getLocalDb();
        const boyExists = db.prepare('SELECT 1 FROM boys WHERE number = ?').get(boyNumber);
        if (!boyExists) throw new Error('BOY_NOT_FOUND');

        const insertStmt = db.prepare(
            "INSERT OR IGNORE INTO payments (boy_number, year, month, status, note, receipt_url) VALUES (?, ?, ?, 'pending', ?, ?)",
        );
        const updateNoteStmt = db.prepare(
            "UPDATE payments SET note = ? WHERE boy_number = ? AND year = ? AND month = ? AND status = 'pending'",
        );
        const updateReceiptStmt = db.prepare(
            "UPDATE payments SET receipt_url = ? WHERE boy_number = ? AND year = ? AND month = ? AND status = 'pending'",
        );

        for (const m of months) {
            insertStmt.run(boyNumber, yearNum, m, note, receiptUrl);
            if (note) {
                updateNoteStmt.run(note, boyNumber, yearNum, m);
            }
            if (receiptUrl) {
                updateReceiptStmt.run(receiptUrl, boyNumber, yearNum, m);
            }
        }

        return (
            db
                .prepare(
                    "SELECT month FROM payments WHERE boy_number = ? AND year = ? AND status = 'pending' ORDER BY month ASC",
                )
                .all(boyNumber, yearNum) as { month: number }[]
        ).map((r) => r.month);
    },

    async listPendingRequests(): Promise<PendingRequest[]> {
        const grouped = new Map<string, PendingRequest>();

        if (useSupabase()) {
            const [years, boys, payments] = await Promise.all([
                sbRest<Array<{ id: string; label: string }>>('years?select=id,label'),
                sbRest<Array<{ id: string; number: number; full_name: string }>>('boys?select=id,number,full_name'),
                sbRest<
                    Array<{
                        boy_id: string;
                        year_id: string;
                        month: number;
                        note: string | null;
                        receipt_url: string | null;
                    }>
                >('payments?select=boy_id,year_id,month,note,receipt_url&status=eq.pending&order=month.asc'),
            ]);

            const yearById = new Map(years.map((y) => [y.id, y.label]));
            const boyById = new Map(boys.map((b) => [b.id, { n: b.number, name: b.full_name }]));

            for (const p of payments) {
                const yLabel = yearById.get(p.year_id);
                const boy = boyById.get(p.boy_id);
                if (!yLabel || !boy) continue;
                const key = `${yLabel}:${boy.n}:${p.note ?? ''}:${p.receipt_url ?? ''}`;
                const existing = grouped.get(key);
                if (existing) {
                    existing.months.push(p.month - 1);
                    existing.amount = existing.months.length * config.fee;
                } else {
                    grouped.set(key, {
                        boyNumber: boy.n,
                        boyName: boy.name,
                        year: yLabel,
                        months: [p.month - 1],
                        note: p.note,
                        receiptUrl: p.receipt_url ?? null,
                        amount: config.fee,
                    });
                }
            }
            return [...grouped.values()];
        }

        const db = await getLocalDb();
        const rows = db
            .prepare(
                `SELECT p.year, p.boy_number, b.name AS boy_name, p.month, p.note, p.receipt_url
                 FROM payments p
                 JOIN boys b ON b.number = p.boy_number
                 WHERE p.status = 'pending'
                 ORDER BY p.year ASC, p.boy_number ASC, p.month ASC`,
            )
            .all() as Array<{
            year: number;
            boy_number: number;
            boy_name: string;
            month: number;
            note: string | null;
            receipt_url: string | null;
        }>;

        for (const r of rows) {
            const yLabel = String(r.year);
            const key = `${yLabel}:${r.boy_number}:${r.note ?? ''}:${r.receipt_url ?? ''}`;
            const existing = grouped.get(key);
            if (existing) {
                existing.months.push(r.month);
                existing.amount = existing.months.length * config.fee;
            } else {
                grouped.set(key, {
                    boyNumber: r.boy_number,
                    boyName: r.boy_name,
                    year: yLabel,
                    months: [r.month],
                    note: r.note,
                    receiptUrl: r.receipt_url ?? null,
                    amount: config.fee,
                });
            }
        }
        return [...grouped.values()];
    },

    async approvePending(boyNumber: number, yearNum: number, months: number[]): Promise<number[]> {
        if (useSupabase()) {
            return sbRpc<number[]>('scout_approve_pending', {
                p_boy_number: boyNumber,
                p_year: String(yearNum),
                p_months: months,
            });
        }

        const db = await getLocalDb();
        const stmt = db.prepare(
            "UPDATE payments SET status = 'paid', paid_at = datetime('now') WHERE boy_number = ? AND year = ? AND month = ? AND status = 'pending'",
        );
        for (const m of months) {
            stmt.run(boyNumber, yearNum, m);
        }
        return (
            db
                .prepare(
                    "SELECT month FROM payments WHERE boy_number = ? AND year = ? AND status = 'paid' ORDER BY month ASC",
                )
                .all(boyNumber, yearNum) as { month: number }[]
        ).map((r) => r.month);
    },

    async rejectPending(boyNumber: number, yearNum: number, months: number[]): Promise<void> {
        if (useSupabase()) {
            await sbRpc<boolean>('scout_reject_pending', {
                p_boy_number: boyNumber,
                p_year: String(yearNum),
                p_months: months,
            });
            return;
        }

        const db = await getLocalDb();
        const stmt = db.prepare(
            "DELETE FROM payments WHERE boy_number = ? AND year = ? AND month = ? AND status = 'pending'",
        );
        for (const m of months) {
            stmt.run(boyNumber, yearNum, m);
        }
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
            .prepare('SELECT id, status FROM payments WHERE boy_number = ? AND year = ? AND month = ?')
            .get(boyNumber, yearNum, month) as { id: number; status: string } | undefined;

        let paid: boolean;
        if (existing && existing.status === 'paid') {
            db.prepare('DELETE FROM payments WHERE id = ?').run(existing.id);
            paid = false;
        } else if (existing) {
            db.prepare("UPDATE payments SET status = 'paid', paid_at = datetime('now') WHERE id = ?").run(
                existing.id,
            );
            paid = true;
        } else {
            db.prepare(
                "INSERT INTO payments (boy_number, year, month, status) VALUES (?, ?, ?, 'paid')",
            ).run(boyNumber, yearNum, month);
            paid = true;
        }

        const boyMonths = (
            db
                .prepare(
                    "SELECT month FROM payments WHERE boy_number = ? AND year = ? AND status = 'paid' ORDER BY month ASC",
                )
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
                "INSERT OR IGNORE INTO payments (boy_number, year, month, status) VALUES (?, ?, ?, 'paid')",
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
