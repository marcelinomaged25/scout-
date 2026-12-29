import { config, MIN_YEAR } from '../config.js';
import type {
    AuditEntry,
    Boy,
    Expense,
    ExpenseKind,
    Leader,
    LeaderRole,
    LeaderWithCode,
    PaymentMethod,
    PendingRequest,
    Records,
    YearPaymentMeta,
    YearRecords,
} from '../types/index.js';
import { BOY_PROFILES_SEED, type BoyProfileExtra } from './boyProfilesSeed.js';

export interface BoyInput {
    name: string;
    phone1?: string | null;
    phone2?: string | null;
    avatarUrl?: string | null;
    address?: string | null;
    birthDate?: string | null;
    confessionFather?: string | null;
    notes?: string | null;
}

const BOY_PROFILES_SETTING_KEY = 'boy_profiles_v1';
type StoredProfilesMap = Record<string, Partial<BoyProfileExtra>>;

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

async function loadSupabaseBoyProfilesOverrides(): Promise<StoredProfilesMap> {
    try {
        const raw = await store.getSetting(BOY_PROFILES_SETTING_KEY);
        if (!raw) return {};
        const parsed = JSON.parse(raw) as unknown;
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
        return parsed as StoredProfilesMap;
    } catch {
        return {};
    }
}

function mergeBoyProfileExtra(boyNumber: number, overrides: StoredProfilesMap): BoyProfileExtra {
    const seed = BOY_PROFILES_SEED[boyNumber];
    const custom = overrides[String(boyNumber)];
    return {
        address: custom && 'address' in custom ? (custom.address ?? null) : (seed?.address ?? null),
        birthDate: custom && 'birthDate' in custom ? (custom.birthDate ?? null) : (seed?.birthDate ?? null),
        confessionFather:
            custom && 'confessionFather' in custom
                ? (custom.confessionFather ?? null)
                : (seed?.confessionFather ?? null),
        notes: custom && 'notes' in custom ? (custom.notes ?? null) : (seed?.notes ?? null),
    };
}

async function saveSupabaseBoyProfileExtra(
    boyNumber: number,
    extra: Partial<BoyProfileExtra>,
): Promise<BoyProfileExtra> {
    const overrides = await loadSupabaseBoyProfilesOverrides();
    const current = mergeBoyProfileExtra(boyNumber, overrides);
    const next: BoyProfileExtra = {
        address: extra.address !== undefined ? extra.address : current.address,
        birthDate: extra.birthDate !== undefined ? extra.birthDate : current.birthDate,
        confessionFather:
            extra.confessionFather !== undefined ? extra.confessionFather : current.confessionFather,
        notes: extra.notes !== undefined ? extra.notes : current.notes,
    };
    overrides[String(boyNumber)] = next;
    await store.setSetting(BOY_PROFILES_SETTING_KEY, JSON.stringify(overrides));
    return next;
}

export const store = {
    async listBoys(includePrivate = false): Promise<Boy[]> {
        if (useSupabase()) {
            const cols = includePrivate
                ? 'number,full_name,avatar_url,phone1,phone2'
                : 'number,full_name,avatar_url';
            const [rows, overrides] = await Promise.all([
                sbRest<
                    Array<{
                        number: number;
                        full_name: string;
                        avatar_url?: string | null;
                        phone1?: string | null;
                        phone2?: string | null;
                    }>
                >(`boys?select=${cols}&active=eq.true&order=number.asc`),
                includePrivate ? loadSupabaseBoyProfilesOverrides() : Promise.resolve<StoredProfilesMap>({}),
            ]);
            return rows.map((r) => {
                if (!includePrivate) {
                    return {
                        n: r.number,
                        name: r.full_name,
                        avatarUrl: r.avatar_url ?? null,
                    };
                }
                const extra = mergeBoyProfileExtra(r.number, overrides);
                return {
                    n: r.number,
                    name: r.full_name,
                    avatarUrl: r.avatar_url ?? null,
                    phone1: r.phone1 ?? null,
                    phone2: r.phone2 ?? null,
                    address: extra.address,
                    birthDate: extra.birthDate,
                    confessionFather: extra.confessionFather,
                    notes: extra.notes,
                };
            });
        }
        const db = await getLocalDb();
        if (includePrivate) {
            return db
                .prepare(
                    `SELECT number AS n, name, avatar_url AS avatarUrl, phone1, phone2,
                            address, birth_date AS birthDate, confession_father AS confessionFather, notes
                     FROM boys ORDER BY number ASC`,
                )
                .all() as unknown as Boy[];
        }
        return db
            .prepare('SELECT number AS n, name, avatar_url AS avatarUrl FROM boys ORDER BY number ASC')
            .all() as unknown as Boy[];
    },

    async addBoy(input: string | BoyInput): Promise<Boy> {
        const fields: BoyInput = typeof input === 'string' ? { name: input } : input;
        const phone1 = fields.phone1 ?? null;
        const phone2 = fields.phone2 ?? null;
        const avatarUrl = fields.avatarUrl ?? null;
        const address = fields.address ?? null;
        const birthDate = fields.birthDate ?? null;
        const confessionFather = fields.confessionFather ?? null;
        const notes = fields.notes ?? null;

        if (useSupabase()) {
            let created = await sbRpc<Boy>('scout_add_boy', { p_name: fields.name });
            if (phone1 !== null || phone2 !== null || avatarUrl !== null) {
                const updated = await sbRpc<Boy | null>('scout_update_boy', {
                    p_number: created.n,
                    p_name: fields.name,
                    p_phone1: phone1,
                    p_phone2: phone2,
                    p_avatar_url: avatarUrl,
                });
                if (updated) {
                    created = updated;
                }
            }
            let extra: BoyProfileExtra = { address, birthDate, confessionFather, notes };
            if (address !== null || birthDate !== null || confessionFather !== null || notes !== null) {
                extra = await saveSupabaseBoyProfileExtra(created.n, extra);
            }
            return {
                n: created.n,
                name: created.name,
                avatarUrl: created.avatarUrl ?? avatarUrl,
                phone1: created.phone1 ?? phone1,
                phone2: created.phone2 ?? phone2,
                address: extra.address,
                birthDate: extra.birthDate,
                confessionFather: extra.confessionFather,
                notes: extra.notes,
            };
        }
        const db = await getLocalDb();
        const maxRow = db.prepare('SELECT COALESCE(MAX(number), 0) AS maxNum FROM boys').get() as {
            maxNum: number;
        };
        const nextNumber = maxRow.maxNum + 1;
        db.prepare(
            `INSERT INTO boys (number, name, phone1, phone2, avatar_url, address, birth_date, confession_father, notes)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        ).run(nextNumber, fields.name, phone1, phone2, avatarUrl, address, birthDate, confessionFather, notes);
        return {
            n: nextNumber,
            name: fields.name,
            avatarUrl,
            phone1,
            phone2,
            address,
            birthDate,
            confessionFather,
            notes,
        };
    },

    async updateBoy(boyNumber: number, fields: BoyInput): Promise<Boy | null> {
        if (useSupabase()) {
            let nextAvatar = fields.avatarUrl;
            if (nextAvatar === undefined) {
                const rows = await sbRest<Array<{ avatar_url?: string | null }>>(
                    `boys?select=avatar_url&number=eq.${encodeURIComponent(String(boyNumber))}`,
                ).catch(() => []);
                nextAvatar = rows[0]?.avatar_url ?? null;
            }
            const updated = await sbRpc<Boy | null>('scout_update_boy', {
                p_number: boyNumber,
                p_name: fields.name,
                p_phone1: fields.phone1 ?? null,
                p_phone2: fields.phone2 ?? null,
                p_avatar_url: nextAvatar ?? null,
            });
            if (!updated) return null;
            const extra = await saveSupabaseBoyProfileExtra(boyNumber, {
                address: fields.address,
                birthDate: fields.birthDate,
                confessionFather: fields.confessionFather,
                notes: fields.notes,
            });
            return {
                ...updated,
                avatarUrl: updated.avatarUrl ?? nextAvatar ?? null,
                phone1: updated.phone1 ?? fields.phone1 ?? null,
                phone2: updated.phone2 ?? fields.phone2 ?? null,
                address: extra.address,
                birthDate: extra.birthDate,
                confessionFather: extra.confessionFather,
                notes: extra.notes,
            };
        }
        const db = await getLocalDb();
        const existing = db
            .prepare('SELECT avatar_url, address, birth_date, confession_father, notes FROM boys WHERE number = ?')
            .get(boyNumber) as
            | {
                  avatar_url: string | null;
                  address: string | null;
                  birth_date: string | null;
                  confession_father: string | null;
                  notes: string | null;
              }
            | undefined;
        if (!existing) return null;

        const nextAvatar = fields.avatarUrl !== undefined ? fields.avatarUrl : existing.avatar_url;
        const nextP1 = fields.phone1 ?? null;
        const nextP2 = fields.phone2 ?? null;
        const nextAddress = fields.address !== undefined ? fields.address : existing.address;
        const nextBirthDate = fields.birthDate !== undefined ? fields.birthDate : existing.birth_date;
        const nextConfessionFather =
            fields.confessionFather !== undefined ? fields.confessionFather : existing.confession_father;
        const nextNotes = fields.notes !== undefined ? fields.notes : existing.notes;

        db.prepare(
            `UPDATE boys
             SET name = ?, phone1 = ?, phone2 = ?, avatar_url = ?,
                 address = ?, birth_date = ?, confession_father = ?, notes = ?
             WHERE number = ?`,
        ).run(
            fields.name,
            nextP1,
            nextP2,
            nextAvatar,
            nextAddress,
            nextBirthDate,
            nextConfessionFather,
            nextNotes,
            boyNumber,
        );
        return {
            n: boyNumber,
            name: fields.name,
            phone1: nextP1,
            phone2: nextP2,
            avatarUrl: nextAvatar,
            address: nextAddress,
            birthDate: nextBirthDate,
            confessionFather: nextConfessionFather,
            notes: nextNotes,
        };
    },

    async deleteBoy(boyNumber: number): Promise<boolean> {
        if (useSupabase()) {
            const deleted = await sbRpc<boolean>('scout_delete_boy', { p_number: boyNumber });
            if (deleted) {
                loadSupabaseBoyProfilesOverrides()
                    .then(async (overrides) => {
                        if (String(boyNumber) in overrides) {
                            delete overrides[String(boyNumber)];
                            await store.setSetting(BOY_PROFILES_SETTING_KEY, JSON.stringify(overrides));
                        }
                    })
                    .catch(() => {});
            }
            return deleted;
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

    async getYearPayments(
        yearNum: number,
    ): Promise<{ paid: YearRecords; pending: YearRecords; meta: YearPaymentMeta }> {
        const paid: YearRecords = {};
        const pending: YearRecords = {};
        const meta: YearPaymentMeta = {};

        if (useSupabase()) {
            const years = await sbRest<Array<{ id: string }>>(
                `years?select=id&label=eq.${encodeURIComponent(String(yearNum))}`,
            );
            const yearId = years[0]?.id;
            if (!yearId) return { paid, pending, meta };

            const [boys, payments] = await Promise.all([
                sbRest<Array<{ id: string; number: number }>>('boys?select=id,number'),
                sbRest<
                    Array<{
                        boy_id: string;
                        month: number;
                        status: string;
                        payment_method?: string | null;
                        paid_at?: string | null;
                        recorded_by?: string | null;
                    }>
                >(
                    `payments?select=boy_id,month,status,payment_method,paid_at,recorded_by&year_id=eq.${encodeURIComponent(yearId)}&order=month.asc`,
                ),
            ]);

            const boyNumById = new Map(boys.map((b) => [b.id, b.number]));
            for (const p of payments) {
                const num = boyNumById.get(p.boy_id);
                if (num === undefined) continue;
                const key = String(num);
                const mIdx = p.month - 1;
                if (p.status === 'pending') {
                    if (!pending[key]) pending[key] = [];
                    pending[key].push(mIdx);
                } else {
                    if (!paid[key]) paid[key] = [];
                    paid[key].push(mIdx);
                    if (!meta[key]) meta[key] = {};
                    meta[key][mIdx] = {
                        method: p.payment_method === 'instapay' ? 'instapay' : 'cash',
                        paidAt: p.paid_at ?? '',
                        recordedBy: p.recorded_by ?? null,
                    };
                }
            }
            return { paid, pending, meta };
        }

        const db = await getLocalDb();
        const rows = db
            .prepare(
                'SELECT boy_number, month, status, payment_method, paid_at, recorded_by FROM payments WHERE year = ? ORDER BY boy_number ASC, month ASC',
            )
            .all(yearNum) as Array<{
            boy_number: number;
            month: number;
            status: string;
            payment_method: string | null;
            paid_at: string | null;
            recorded_by: string | null;
        }>;
        for (const row of rows) {
            const key = String(row.boy_number);
            if (row.status === 'pending') {
                if (!pending[key]) pending[key] = [];
                pending[key].push(row.month);
            } else {
                if (!paid[key]) paid[key] = [];
                paid[key].push(row.month);
                if (!meta[key]) meta[key] = {};
                meta[key][row.month] = {
                    method: row.payment_method === 'instapay' ? 'instapay' : 'cash',
                    paidAt: row.paid_at ?? '',
                    recordedBy: row.recorded_by ?? null,
                };
            }
        }
        return { paid, pending, meta };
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
            "INSERT OR IGNORE INTO payments (boy_number, year, month, status, payment_method, note, receipt_url) VALUES (?, ?, ?, 'pending', 'instapay', ?, ?)",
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

    async approvePending(
        boyNumber: number,
        yearNum: number,
        months: number[],
        leaderName: string | null = null,
    ): Promise<number[]> {
        if (useSupabase()) {
            return sbRpc<number[]>('scout_approve_pending_v2', {
                p_boy_number: boyNumber,
                p_year: String(yearNum),
                p_months: months,
                p_leader_name: leaderName,
            });
        }

        const db = await getLocalDb();
        const stmt = db.prepare(
            "UPDATE payments SET status = 'paid', payment_method = 'instapay', recorded_by = ?, paid_at = datetime('now') WHERE boy_number = ? AND year = ? AND month = ? AND status = 'pending'",
        );
        for (const m of months) {
            stmt.run(leaderName, boyNumber, yearNum, m);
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
        method: PaymentMethod = 'cash',
        leaderName: string | null = null,
    ): Promise<{ paid: boolean; months: number[] }> {
        if (useSupabase()) {
            return sbRpc<{ paid: boolean; months: number[] }>('scout_toggle_payment_v2', {
                p_boy_number: boyNumber,
                p_year: String(yearNum),
                p_month: month,
                p_method: method,
                p_leader_name: leaderName,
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
            db.prepare(
                "UPDATE payments SET status = 'paid', payment_method = ?, recorded_by = ?, paid_at = datetime('now') WHERE id = ?",
            ).run(method, leaderName, existing.id);
            paid = true;
        } else {
            db.prepare(
                "INSERT INTO payments (boy_number, year, month, status, payment_method, recorded_by, paid_at) VALUES (?, ?, ?, 'paid', ?, ?, datetime('now'))",
            ).run(boyNumber, yearNum, month, method, leaderName);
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

    async listExpenses(yearNum: number): Promise<Expense[]> {
        if (useSupabase()) {
            return sbRpc<Expense[]>('scout_list_expenses', { p_year: yearNum });
        }
        const db = await getLocalDb();
        const rows = db
            .prepare(
                'SELECT id, year, kind, title, amount, category, spent_by, spent_at FROM expenses WHERE year = ? ORDER BY spent_at DESC, id DESC',
            )
            .all(yearNum) as Array<{
            id: number;
            year: number;
            kind: string;
            title: string;
            amount: number;
            category: string;
            spent_by: string | null;
            spent_at: string;
        }>;
        return rows.map((r) => ({
            id: String(r.id),
            year: r.year,
            kind: r.kind === 'support' ? 'support' : 'expense',
            title: r.title,
            amount: r.amount,
            category: r.category,
            spentBy: r.spent_by,
            spentAt: r.spent_at,
        }));
    },

    async addExpense(
        yearNum: number,
        title: string,
        amount: number,
        category: string,
        spentBy: string | null,
        kind: ExpenseKind = 'expense',
    ): Promise<Expense> {
        const cleanKind: ExpenseKind = kind === 'support' ? 'support' : 'expense';
        const cleanCategory = category.trim() || (cleanKind === 'support' ? 'دعم' : 'عام');
        if (useSupabase()) {
            return sbRpc<Expense>('scout_add_expense', {
                p_year: yearNum,
                p_title: title,
                p_amount: amount,
                p_category: cleanCategory,
                p_spent_by: spentBy,
                p_kind: cleanKind,
            });
        }
        const db = await getLocalDb();
        const result = db
            .prepare('INSERT INTO expenses (year, kind, title, amount, category, spent_by) VALUES (?, ?, ?, ?, ?, ?)')
            .run(yearNum, cleanKind, title, amount, cleanCategory, spentBy);
        const insertedId = Number(result.lastInsertRowid);
        const row = db
            .prepare('SELECT id, year, kind, title, amount, category, spent_by, spent_at FROM expenses WHERE id = ?')
            .get(insertedId) as {
            id: number;
            year: number;
            kind: string;
            title: string;
            amount: number;
            category: string;
            spent_by: string | null;
            spent_at: string;
        };
        return {
            id: String(row.id),
            year: row.year,
            kind: row.kind === 'support' ? 'support' : 'expense',
            title: row.title,
            amount: row.amount,
            category: row.category,
            spentBy: row.spent_by,
            spentAt: row.spent_at,
        };
    },

    async deleteExpense(id: string): Promise<boolean> {
        if (useSupabase()) {
            return sbRpc<boolean>('scout_delete_expense', { p_id: id });
        }
        if (!/^\d+$/.test(id)) return false;
        const db = await getLocalDb();
        const result = db.prepare('DELETE FROM expenses WHERE id = ?').run(Number(id));
        return result.changes > 0;
    },

    async listLeadersWithCodes(): Promise<LeaderWithCode[]> {
        if (useSupabase()) {
            return sbRpc<LeaderWithCode[]>('scout_list_leaders', {});
        }
        const db = await getLocalDb();
        const rows = db
            .prepare('SELECT id, name, code, role, active, created_at FROM leaders ORDER BY created_at ASC, id ASC')
            .all() as Array<{
            id: number;
            name: string;
            code: string;
            role: string;
            active: number;
            created_at: string;
        }>;
        return rows.map((r) => ({
            id: String(r.id),
            name: r.name,
            code: r.code,
            role: r.role === 'owner' ? 'owner' : 'leader',
            active: Boolean(r.active),
            createdAt: r.created_at,
        }));
    },

    async listLeaders(): Promise<Leader[]> {
        const leaders = await this.listLeadersWithCodes();
        return leaders.map(({ code: _code, ...rest }) => rest);
    },

    async addLeader(name: string, code: string, role: LeaderRole = 'leader'): Promise<Leader> {
        if (useSupabase()) {
            return sbRpc<Leader>('scout_add_leader', {
                p_name: name,
                p_code: code,
                p_role: role,
            });
        }
        const db = await getLocalDb();
        const existing = db.prepare('SELECT 1 FROM leaders WHERE code = ?').get(code);
        if (existing) {
            throw new Error('DUPLICATE_CODE');
        }
        const result = db
            .prepare('INSERT INTO leaders (name, code, role, active) VALUES (?, ?, ?, 1)')
            .run(name, code, role);
        const insertedId = Number(result.lastInsertRowid);
        const row = db
            .prepare('SELECT id, name, role, active, created_at FROM leaders WHERE id = ?')
            .get(insertedId) as {
            id: number;
            name: string;
            role: string;
            active: number;
            created_at: string;
        };
        return {
            id: String(row.id),
            name: row.name,
            role: row.role === 'owner' ? 'owner' : 'leader',
            active: Boolean(row.active),
            createdAt: row.created_at,
        };
    },

    async deleteLeader(id: string): Promise<boolean> {
        if (useSupabase()) {
            return sbRpc<boolean>('scout_delete_leader', { p_id: id });
        }
        if (!/^\d+$/.test(id)) return false;
        const db = await getLocalDb();
        const result = db.prepare("DELETE FROM leaders WHERE id = ? AND role <> 'owner'").run(Number(id));
        return result.changes > 0;
    },

    async addAudit(leaderName: string, action: string, details: string): Promise<void> {
        if (useSupabase()) {
            await sbRpc<null>('scout_add_audit', {
                p_leader_name: leaderName,
                p_action: action,
                p_details: details,
            });
            return;
        }
        const db = await getLocalDb();
        db.prepare('INSERT INTO audit_log (leader_name, action, details) VALUES (?, ?, ?)').run(
            leaderName,
            action,
            details,
        );
    },

    async listAudit(limit = 60): Promise<AuditEntry[]> {
        const safeLimit = Math.max(1, Math.min(200, Math.floor(limit)));
        if (useSupabase()) {
            return sbRpc<AuditEntry[]>('scout_list_audit', { p_limit: safeLimit });
        }
        const db = await getLocalDb();
        const rows = db
            .prepare(
                'SELECT id, leader_name, action, details, created_at FROM audit_log ORDER BY created_at DESC, id DESC LIMIT ?',
            )
            .all(safeLimit) as Array<{
            id: number;
            leader_name: string;
            action: string;
            details: string;
            created_at: string;
        }>;
        return rows.map((r) => ({
            id: String(r.id),
            leaderName: r.leader_name,
            action: r.action,
            details: r.details,
            createdAt: r.created_at,
        }));
    },

    async getSetting(key: string): Promise<string | null> {
        if (useSupabase()) {
            const val = await sbRpc<string | null>('scout_get_setting', { p_key: key });
            return val ?? null;
        }
        const db = await getLocalDb();
        const row = db.prepare('SELECT value FROM app_settings WHERE key = ?').get(key) as
            | { value: string }
            | undefined;
        return row ? row.value : null;
    },

    async setSetting(key: string, value: string): Promise<void> {
        if (useSupabase()) {
            await sbRpc<null>('scout_set_setting', { p_key: key, p_value: value });
            return;
        }
        const db = await getLocalDb();
        db.prepare(
            "INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, datetime('now')) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')",
        ).run(key, value);
    },
};
