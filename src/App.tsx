import { useCallback, useEffect, useMemo, useState } from 'react';

/* =========================================================
   أشبال ذو النجمين، صفحة اشتراكات الفريق
   صفحة واحدة فيها واجهتين: واجهة الآباء، وواجهة القائد بكود.
   البيانات محفوظة في المتصفح (localStorage) على الجهاز اللي
   بيتفتح منه الصفحة. راجع README للمزيد.
   ========================================================= */

/* ---------- القيم اللي تتغيّر ---------- */

/* اشتراك الشبل: 15 جنيه في الشهر، 12 شهر في السنة */
const FEE = 15;
const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const YEAR_FEE = FEE * MONTHS.length;

/* رقم إنستاباي اللي الآباء بيحوّلوا عليه */
const INSTAPAY_NUMBER = '01206465486';

/* لو عندك لينك دفع من تطبيق إنستاباي، حطه هنا بين علامتي التنصيص */
const INSTAPAY_URL = '';

/* كود المسؤول: غيّره من هنا. القيمة دي هي اللي بتفتح لوحة القائد */
const ADMIN_CODE = '4420';

const CURRENT_YEAR = new Date().getFullYear();

/* ---------- الفريق ---------- */

type Boy = { n: number; name: string };

/* الأسماء بس، من غير أي بيانات شخصية تانية */
const BOYS: Boy[] = [
    { n: 1, name: 'ابانوب سامح' },
    { n: 2, name: 'ابانوب سيمون عادل' },
    { n: 3, name: 'افرام يوحنا' },
    { n: 4, name: 'اندي سيمون عادل' },
    { n: 5, name: 'انطوني عاطف' },
    { n: 6, name: 'اولافي مدحت' },
    { n: 7, name: 'استيفين رامز' },
    { n: 8, name: 'ارثانيوس هاني' },
    { n: 9, name: 'بيشوي اسحق' },
    { n: 10, name: 'بيشوي عادل' },
    { n: 11, name: 'بيشوي مينا' },
    { n: 12, name: 'باتريك عياد' },
    { n: 13, name: 'جون ايمن' },
    { n: 14, name: 'جوناثان جورج' },
    { n: 15, name: 'جاستن جرجس' },
    { n: 16, name: 'جوثام مدحت' },
    { n: 17, name: 'جوفاني يوسف' },
    { n: 18, name: 'روفان ماجد' },
    { n: 19, name: 'روبن روميل' },
    { n: 20, name: 'روماني ريجان' },
    { n: 21, name: 'شنودة رزق' },
    { n: 22, name: 'شنودة رامي' },
    { n: 23, name: 'شنودة عماد' },
    { n: 24, name: 'شنودة مخلص' },
    { n: 25, name: 'فيلوباتير بيشوي' },
    { n: 26, name: 'فيلوباتير هاني' },
    { n: 27, name: 'فلتاوس تامر' },
    { n: 28, name: 'كاراس ريمون' },
    { n: 29, name: 'كاراس فادي' },
    { n: 30, name: 'كاراس ماجد' },
    { n: 31, name: 'كاراس مينا خليل' },
    { n: 32, name: 'كارلوس رامي' },
    { n: 33, name: 'كيرلس صفوت' },
    { n: 34, name: 'كيرلس مينا' },
    { n: 35, name: 'كريستيانو فادي' },
    { n: 36, name: 'كريستيانو عماد' },
    { n: 37, name: 'كيفين روماني' },
    { n: 38, name: 'كيفين مايكل' },
    { n: 39, name: 'كيفين هاني' },
    { n: 40, name: 'مارسلينو عادل' },
    { n: 41, name: 'مارسلينو مينا موريس' },
    { n: 42, name: 'يوساب روماني' },
    { n: 43, name: 'يوسف جورج' },
];

/* ---------- التخزين ---------- */

type YearRecords = Record<string, number[]>;
type Records = Record<string, YearRecords>;

const STORAGE_KEY = 'shb-payments.v1';
const UNLOCK_KEY = 'shb-unlock.v1';
const ROSTER_KEY = 'shb-roster.v1';

function readStore<T>(key: string, fallback: T): T {
    try {
        const raw = window.localStorage.getItem(key);
        if (!raw) return fallback;
        return JSON.parse(raw) as T;
    } catch {
        return fallback;
    }
}

function writeStore(key: string, value: unknown) {
    try {
        window.localStorage.setItem(key, JSON.stringify(value));
    } catch {
        /* التخزين مقفول، التغييرات بتفضل في الذاكرة بس */
    }
}

function useStored<T>(key: string, fallback: T) {
    const [value, setValue] = useState<T>(() => readStore(key, fallback));
    useEffect(() => {
        writeStore(key, value);
    }, [key, value]);
    return [value, setValue] as const;
}

/* ---------- مساعدات ---------- */

const normalize = (value: string) =>
    value
        .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]/g, '')
        .replace(/[أإآٱ]/g, 'ا')
        .replace(/ى/g, 'ي')
        .replace(/ئ/g, 'ي')
        .replace(/ؤ/g, 'و')
        .replace(/ة/g, 'ه')
        .replace(/\s+/g, ' ')
        .trim();

const money = (value: number) => `${value.toLocaleString('en-US')} جنيه`;

const monthLabel = (index: number) => MONTHS[index] ?? '';

function monthsPhrase(indices: number[]) {
    const names = indices.map(monthLabel);
    if (names.length === 0) return '';
    if (names.length === 1) return `شهر ${names[0]}`;
    if (names.length === 2) return `شهري ${names[0]} و${names[1]}`;
    return `شهور ${names.join(' و')}`;
}

function paymentMessage(name: string, months: number[], year: string) {
    return `${name} دفع ${months.length * FEE} جنيه عن ${monthsPhrase(months)} ${year}`;
}

function parseBackup(text: string): Records | null {
    let raw: unknown;
    try {
        raw = JSON.parse(text);
    } catch {
        return null;
    }
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const out: Records = {};
    for (const [year, boys] of Object.entries(raw as Record<string, unknown>)) {
        if (!/^\d{4}$/.test(year)) return null;
        if (!boys || typeof boys !== 'object' || Array.isArray(boys)) return null;
        const yearOut: YearRecords = {};
        for (const [key, value] of Object.entries(boys as Record<string, unknown>)) {
            if (!/^\d{1,3}$/.test(key) || !Array.isArray(value)) return null;
            const clean = value.filter((month): month is number => typeof month === 'number' && month >= 0 && month < MONTHS.length);
            if (clean.length) yearOut[key] = [...new Set(clean)].sort((a, b) => a - b);
        }
        out[year] = yearOut;
    }
    return out;
}

/* ---------- عناصر صغيرة ---------- */

function Stars({ size = 18 }: { size?: number }) {
    return (
        <span className="shb-stars" aria-hidden="true">
            <svg width={size} height={size} viewBox="0 0 24 24">
                <path d="M12 2.4l2.7 6.2 6.7.6-5.1 4.5 1.5 6.6-5.8-3.5-5.8 3.5 1.5-6.6L2.6 9.2l6.7-.6z" fill="currentColor" />
            </svg>
            <svg width={size * 0.72} height={size * 0.72} viewBox="0 0 24 24">
                <path d="M12 2.4l2.7 6.2 6.7.6-5.1 4.5 1.5 6.6-5.8-3.5-5.8 3.5 1.5-6.6L2.6 9.2l6.7-.6z" fill="currentColor" />
            </svg>
        </span>
    );
}

function CopyButton({ text, label, compact }: { text: string; label: string; compact?: boolean }) {
    const [done, setDone] = useState(false);

    const copy = useCallback(async () => {
        try {
            await navigator.clipboard.writeText(text);
            setDone(true);
            window.setTimeout(() => setDone(false), 2000);
        } catch {
            /* النسخ مش متاح، المستخدم يقدر يحدد النص بنفسه */
        }
    }, [text]);

    return (
        <button type="button" className={`shb-copy${compact ? ' is-compact' : ''}`} onClick={copy}>
            <span className="shb-copy-icon" aria-hidden="true">⧉</span>
            {done ? 'تم النسخ' : label}
        </button>
    );
}

function Field({ label, value, onChange }: { label: string; value: string; onChange: (next: string) => void }) {
    return (
        <label className="shb-field">
            <span className="shb-field-label">{label}</span>
            <input className="shb-field-input" value={value} onChange={(event) => onChange(event.target.value)} />
        </label>
    );
}

function Choice({ label, options, value, onChange }: {
    label: string;
    options: { value: string; label: string }[];
    value: string;
    onChange: (next: string) => void;
}) {
    return (
        <div className="shb-choice">
            <span className="shb-field-label">{label}</span>
            <div className="shb-choice-row" role="group" aria-label={label}>
                {options.map((option) => (
                    <button
                        key={option.value}
                        type="button"
                        className={`shb-choice-btn${option.value === value ? ' is-on' : ''}`}
                        aria-pressed={option.value === value}
                        onClick={() => onChange(option.value)}
                    >
                        {option.label}
                    </button>
                ))}
            </div>
        </div>
    );
}

/* ---------- تفاصيل الشبل ---------- */

function BoyDetail({ boy, paid, picked, admin, year, onToggle }: {
    boy: Boy;
    paid: number[];
    picked: number[];
    admin: boolean;
    year: string;
    onToggle: (month: number) => void;
}) {
    const paidCount = paid.length;
    const left = MONTHS.length - paidCount;
    const message = picked.length > 0 ? paymentMessage(boy.name, picked, year) : '';

    return (
        <div className="shb-detail">
            <div className="shb-tiles">
                <div className="shb-tile">
                    <span className="shb-tile-label">المدفوع</span>
                    <span className="shb-tile-value">{paidCount} من {MONTHS.length}</span>
                </div>
                <div className={`shb-tile${left === 0 ? ' is-done' : ''}`}>
                    <span className="shb-tile-label">الباقي</span>
                    <span className="shb-tile-value">{left === 0 ? 'مكتمل' : money(left * FEE)}</span>
                </div>
                <div className="shb-tile">
                    <span className="shb-tile-label">{admin ? 'اتحصّل' : 'اشتراك السنة'}</span>
                    <span className="shb-tile-value">{money(admin ? paidCount * FEE : YEAR_FEE)}</span>
                </div>
            </div>

            <div className="shb-months" role="group" aria-label={`شهور ${boy.name}`}>
                {MONTHS.map((month, index) => {
                    const isPaid = paid.includes(index);
                    const isPicked = picked.includes(index);
                    return (
                        <button
                            key={month}
                            type="button"
                            className={`shb-month${isPaid ? ' is-paid' : isPicked ? ' is-picked' : ''}`}
                            aria-pressed={isPaid || isPicked}
                            disabled={isPaid && !admin}
                            onClick={() => onToggle(index)}
                        >
                            <span className="shb-month-name">{month}</span>
                            {isPaid ? <span className="shb-month-mark" aria-hidden="true">✓</span> : null}
                        </button>
                    );
                })}
            </div>

            {admin ? (
                <p className="shb-hint">اضغط على الشهر عشان تسجّله مدفوع، واضغط عليه تاني عشان تشيله.</p>
            ) : (
                <>
                    <p className="shb-hint">الشهور اللي عليها علامة مدفوعة. علّم الشهور اللي هتدفع عنها عشان تطلعلك الرسالة.</p>
                    {message ? (
                        <>
                            <div className="shb-msg">
                                <p className="shb-msg-label">الرسالة الجاهزة</p>
                                <p className="shb-msg-text">{message}</p>
                                <CopyButton text={message} label="انسخ الرسالة" />
                            </div>
                            <div className="shb-pay">
                                <span className="shb-pay-label">رقم إنستاباي</span>
                                <span className="shb-pay-value" dir="ltr">{INSTAPAY_NUMBER}</span>
                                <CopyButton text={INSTAPAY_NUMBER} label="انسخ الرقم" compact />
                            </div>
                            <div className="shb-callout">
                                <p className="shb-callout-title">التحويل بيتأكد عند قائد الفريق</p>
                                <p className="shb-callout-body">ابعت الرسالة دي للقائد بعد التحويل، وهو بيأكد الدفع.</p>
                            </div>
                        </>
                    ) : null}
                </>
            )}
        </div>
    );
}

/* ---------- الصفحة ---------- */

export default function App() {
    const [unlocked, setUnlocked] = useStored<boolean>(UNLOCK_KEY, false);
    const admin = unlocked === true;

    const [records, setRecords] = useStored<Records>(STORAGE_KEY, {});
    const [roster, setRoster] = useStored<Boy[]>(ROSTER_KEY, BOYS);
    const [year, setYear] = useState(String(CURRENT_YEAR));
    const [query, setQuery] = useState('');
    const [filter, setFilter] = useState('all');
    const [open, setOpen] = useState<number | null>(null);
    const [picks, setPicks] = useState<Record<string, number[]>>({});
    const [code, setCode] = useState('');
    const [codeNote, setCodeNote] = useState('');
    const [restoreText, setRestoreText] = useState('');
    const [restoreNote, setRestoreNote] = useState('');
    const [newName, setNewName] = useState('');
    const [rosterNote, setRosterNote] = useState('');
    const [renaming, setRenaming] = useState<number | null>(null);
    const [renameText, setRenameText] = useState('');
    const [confirmDelete, setConfirmDelete] = useState<number | null>(null);

    const years = [String(CURRENT_YEAR - 1), String(CURRENT_YEAR), String(CURRENT_YEAR + 1)];

    const boys: Boy[] = useMemo(() => {
        if (!Array.isArray(roster) || roster.length === 0) return BOYS;
        const clean = roster.filter((boy) => boy && typeof boy.n === 'number' && typeof boy.name === 'string' && boy.name.trim());
        return clean.length ? clean : BOYS;
    }, [roster]);

    function addBoy() {
        const name = newName.trim();
        if (!name) {
            setRosterNote('اكتب اسم الشبل الأول.');
            return;
        }
        const nextNumber = boys.reduce((max, boy) => Math.max(max, boy.n), 0) + 1;
        setRoster([...boys, { n: nextNumber, name }]);
        setNewName('');
        setRosterNote('اتضاف الشبل.');
    }

    function renameBoy(n: number, name: string) {
        const clean = name.trim();
        if (!clean) {
            setRosterNote('الاسم مش فاضي.');
            return;
        }
        setRoster((previous) => {
            const list = (Array.isArray(previous) && previous.length ? previous : BOYS).map((boy) =>
                boy.n === n ? { ...boy, name: clean } : boy,
            );
            return list;
        });
        setRenaming(null);
        setRosterNote('اتغيّر الاسم.');
    }

    function deleteBoy(n: number) {
        setRoster((previous) => (Array.isArray(previous) && previous.length ? previous : BOYS).filter((boy) => boy.n !== n));
        setRecords((previous: Records) => {
            const next: Records = {};
            for (const [y, yearMap] of Object.entries(previous ?? {})) {
                const copy: YearRecords = { ...yearMap };
                delete copy[String(n)];
                next[y] = copy;
            }
            return next;
        });
        if (open === n) setOpen(null);
        setConfirmDelete(null);
        setRosterNote('اتمسح الشبل.');
    }

    const yearRecords: YearRecords = useMemo(() => {
        const found = records && typeof records === 'object' ? records[year] : undefined;
        return found && typeof found === 'object' && !Array.isArray(found) ? found : {};
    }, [records, year]);

    const paidFor = (n: number) => yearRecords[String(n)] ?? [];

    function toggleMonth(n: number, month: number) {
        if (admin) {
            setRecords((previous: Records) => {
                const current = (previous && previous[year]) || {};
                const next: YearRecords = { ...current };
                const set = new Set(current[String(n)] ?? []);
                if (set.has(month)) set.delete(month);
                else set.add(month);
                const list = [...set].sort((a, b) => a - b);
                if (list.length) next[String(n)] = list;
                else delete next[String(n)];
                return { ...previous, [year]: next };
            });
            return;
        }
        if (paidFor(n).includes(month)) return;
        setPicks((previous) => {
            const set = new Set(previous[String(n)] ?? []);
            if (set.has(month)) set.delete(month);
            else set.add(month);
            return { ...previous, [String(n)]: [...set].sort((a, b) => a - b) };
        });
    }

    const visible = useMemo(() => {
        const q = normalize(query);
        return boys.filter((boy) => {
            if (admin && filter === 'due' && (yearRecords[String(boy.n)] ?? []).length >= MONTHS.length) return false;
            if (!q) return true;
            return normalize(boy.name).includes(q);
        });
    }, [query, filter, admin, yearRecords, boys]);

    const paidMonths = useMemo(
        () => boys.reduce((sum, boy) => sum + (yearRecords[String(boy.n)] ?? []).length, 0),
        [yearRecords, boys],
    );
    const collected = paidMonths * FEE;
    const outstanding = boys.length * YEAR_FEE - collected;
    const doneBoys = boys.filter((boy) => (yearRecords[String(boy.n)] ?? []).length >= MONTHS.length).length;

    function tryUnlock() {
        if (code.trim() === ADMIN_CODE) {
            setUnlocked(true);
            setCode('');
            setCodeNote('');
            return;
        }
        setCodeNote('الكود مش صح.');
    }

    function restore() {
        const parsed = parseBackup(restoreText);
        if (!parsed) {
            setRestoreNote('النسخة مش صالحة. الصق النص كامل زي ما هو.');
            return;
        }
        setRecords(parsed);
        setRestoreText('');
        setRestoreNote('تم الاسترجاع.');
    }

    return (
        <main className="shb-page" lang="ar" dir="rtl">
            <header className="shb-head">
                <h1 className="shb-title">أشبال ذو النجمين</h1>
                <p className="shb-fact">{boys.length} شبل، {FEE} جنيه في الشهر</p>
                <p className="shb-intro">
                    مجموعة العذراء الكشفية بكنيسة العذراء مريم بأرض الشركة. اشتراك الشبل {FEE} جنيه في الشهر،{' '}
                    {MONTHS.length} شهر في السنة، يعني {YEAR_FEE} جنيه في السنة. اختار اسم الشبل تشوف الشهور المدفوعة
                    والباقي عليه، وحوّل على إنستاباي وابعت الرسالة الجاهزة.
                </p>
            </header>

            <section className="shb-hero">
                <div className="shb-hero-top">
                    <Stars size={22} />
                    <span className="shb-hero-kicker">مجموعة العذراء الكشفية</span>
                </div>
                <div className="shb-hero-fee">
                    <span className="shb-hero-amount">{YEAR_FEE}</span>
                    <span className="shb-hero-cur">جنيه في السنة</span>
                </div>
                <p className="shb-hero-sub">{FEE} جنيه في الشهر، {MONTHS.length} شهر، والسنة بتبدأ من يناير.</p>
                <div className="shb-hero-facts">
                    <div className="shb-hero-fact">
                        <span className="shb-hero-fact-value">{boys.length}</span>
                        <span className="shb-hero-fact-label">شبل في الفريق</span>
                    </div>
                    <div className="shb-hero-fact">
                        <span className="shb-hero-fact-value">{FEE}</span>
                        <span className="shb-hero-fact-label">جنيه في الشهر</span>
                    </div>
                    <div className="shb-hero-fact">
                        <span className="shb-hero-fact-value">{MONTHS.length}</span>
                        <span className="shb-hero-fact-label">شهر في السنة</span>
                    </div>
                </div>
            </section>

            {admin ? (
                <section className="shb-group">
                    <h2 className="shb-group-title">لوحة القائد</h2>
                    <Choice
                        label="السنة"
                        options={years.map((value) => ({ value, label: value }))}
                        value={year}
                        onChange={setYear}
                    />
                    <div className="shb-tiles shb-tiles-admin">
                        <div className="shb-tile">
                            <span className="shb-tile-label">المحصّل</span>
                            <span className="shb-tile-value">{money(collected)}</span>
                        </div>
                        <div className="shb-tile">
                            <span className="shb-tile-label">الباقي</span>
                            <span className="shb-tile-value">{money(outstanding)}</span>
                        </div>
                        <div className="shb-tile">
                            <span className="shb-tile-label">شهور مدفوعة</span>
                            <span className="shb-tile-value">{paidMonths} من {boys.length * MONTHS.length}</span>
                        </div>
                        <div className="shb-tile">
                            <span className="shb-tile-label">أكملوا السنة</span>
                            <span className="shb-tile-value">{doneBoys} من {boys.length}</span>
                        </div>
                    </div>
                    <div className="shb-callout">
                        <p className="shb-callout-title">التسجيل على الجهاز دا</p>
                        <p className="shb-callout-body">
                            الشهور المدفوعة محفوظة في المتصفح اللي بتفتح منه الصفحة. لو فتحتها من جهاز تاني مش هتلاقي
                            نفس التسجيل، فخد نسخة احتياطية من تحت كل فترة.
                        </p>
                    </div>
                </section>
            ) : null}

            {admin ? (
                <section className="shb-group">
                    <h2 className="shb-group-title">تعديل الفريق</h2>
                    <Field label="اسم الشبل الجديد" value={newName} onChange={setNewName} />
                    <button type="button" className="shb-btn is-quiet" onClick={addBoy}>ضيف شبل</button>
                    {rosterNote ? <p className="shb-hint">{rosterNote}</p> : null}
                    <div className="shb-roster">
                        {boys.map((boy) => (
                            <div key={boy.n} className="shb-roster-row">
                                <span className="shb-num">{boy.n}</span>
                                {renaming === boy.n ? (
                                    <>
                                        <Field label="الاسم" value={renameText} onChange={setRenameText} />
                                        <div className="shb-roster-actions">
                                            <button type="button" className="shb-btn" onClick={() => renameBoy(boy.n, renameText)}>احفظ الاسم</button>
                                            <button type="button" className="shb-btn is-quiet" onClick={() => setRenaming(null)}>إلغاء</button>
                                        </div>
                                    </>
                                ) : confirmDelete === boy.n ? (
                                    <>
                                        <span className="shb-roster-name">{boy.name}</span>
                                        <span className="shb-roster-warn">هيتشال من القائمة ومعاه شهوره المسجلة.</span>
                                        <div className="shb-roster-actions">
                                            <button type="button" className="shb-btn" onClick={() => deleteBoy(boy.n)}>أيوه، امسح</button>
                                            <button type="button" className="shb-btn is-quiet" onClick={() => setConfirmDelete(null)}>إلغاء</button>
                                        </div>
                                    </>
                                ) : (
                                    <>
                                        <span className="shb-roster-name">{boy.name}</span>
                                        <div className="shb-roster-actions">
                                            <button type="button" className="shb-btn is-quiet" onClick={() => { setRenaming(boy.n); setRenameText(boy.name); }}>
                                                غيّر الاسم
                                            </button>
                                            <button type="button" className="shb-btn is-quiet" onClick={() => setConfirmDelete(boy.n)}>امسح</button>
                                        </div>
                                    </>
                                )}
                            </div>
                        ))}
                    </div>
                    <p className="shb-hint">التعديل بيتحفظ في متصفح الجهاز دا زي تسجيل الدفع.</p>
                </section>
            ) : null}

            <div className="shb-paycard">
                <div className="shb-paycard-head">
                    <span className="shb-paycard-title">حوّل على إنستاباي</span>
                    <Stars size={16} />
                </div>
                <span className="shb-paycard-number" dir="ltr">{INSTAPAY_NUMBER}</span>
                <div className="shb-paycard-foot">
                    <CopyButton text={INSTAPAY_NUMBER} label="انسخ الرقم" compact />
                    <span className="shb-paycard-hint">رقم الموبايل، تحويل فوري</span>
                </div>
                {INSTAPAY_URL ? (
                    <a className="shb-link" href={INSTAPAY_URL} target="_blank" rel="noreferrer">افتح إنستاباي</a>
                ) : null}
            </div>

            <section className="shb-group">
                <h2 className="shb-group-title">طريقة الدفع</h2>
                <ol className="shb-steps">
                    <li className="shb-step">
                        <span className="shb-step-num">1</span>
                        <span className="shb-step-text">اختار اسم الشبل من القائمة تحت.</span>
                    </li>
                    <li className="shb-step">
                        <span className="shb-step-num">2</span>
                        <span className="shb-step-text">علّم الشهور اللي هتدفع عنها، {FEE} جنيه لكل شهر.</span>
                    </li>
                    <li className="shb-step">
                        <span className="shb-step-num">3</span>
                        <span className="shb-step-text">حوّل المبلغ على رقم إنستاباي، وابعت الرسالة الجاهزة للقائد.</span>
                    </li>
                </ol>
            </section>

            <section className="shb-group">
                <h2 className="shb-group-title">الفريق، {visible.length} شبل</h2>
                <Field label="دوّر على اسم الشبل" value={query} onChange={setQuery} />
                {admin ? (
                    <Choice
                        label="اعرض"
                        options={[
                            { value: 'all', label: 'الكل' },
                            { value: 'due', label: 'عليه باقي' },
                        ]}
                        value={filter}
                        onChange={setFilter}
                    />
                ) : null}

                {visible.length === 0 ? (
                    <p className="shb-hint">مفيش شبل بالاسم دا.</p>
                ) : (
                    <div className="shb-list">
                        {visible.map((boy) => {
                            const paid = paidFor(boy.n);
                            const isOpen = open === boy.n;
                            const left = MONTHS.length - paid.length;
                            return (
                                <div key={boy.n} className={`shb-boy-wrap${isOpen ? ' is-open' : ''}`}>
                                    <button
                                        type="button"
                                        className="shb-boy"
                                        aria-expanded={isOpen}
                                        onClick={() => setOpen(isOpen ? null : boy.n)}
                                    >
                                        <span className="shb-num">{boy.n}</span>
                                        <span className="shb-name">{boy.name}</span>
                                        <span className={`shb-amount${left === 0 ? ' is-done' : ''}`}>
                                            {left === 0 ? 'مكتمل' : `باقي ${left * FEE} جنيه`}
                                        </span>
                                        <span className="shb-chev" aria-hidden="true">▾</span>
                                    </button>
                                    {isOpen ? (
                                        <BoyDetail
                                            boy={boy}
                                            paid={paid}
                                            picked={picks[String(boy.n)] ?? []}
                                            admin={admin}
                                            year={year}
                                            onToggle={(month) => toggleMonth(boy.n, month)}
                                        />
                                    ) : null}
                                </div>
                            );
                        })}
                    </div>
                )}

                <div className="shb-callout">
                    <p className="shb-callout-title">حالة الدفع</p>
                    <p className="shb-callout-body">
                        الدفع بيتأكد عند قائد الفريق، والشهور اللي عليها علامة هي المدفوعة. لو مش متأكد من الباقي عليه،
                        اسأله قبل التحويل.
                    </p>
                </div>
            </section>

            {admin ? (
                <section className="shb-group">
                    <h2 className="shb-group-title">نسخة احتياطية</h2>
                    <p className="shb-text">
                        الشهور المدفوعة محفوظة على المتصفح اللي بتفتح منه الصفحة. خد نسخة كل فترة، عشان تفضل معاك لو
                        غيّرت الموبايل أو مسحت بيانات المتصفح.
                    </p>
                    <CopyButton text={JSON.stringify(records)} label="انسخ نسخة احتياطية" />
                    <Field label="الصق النسخة هنا للاسترجاع" value={restoreText} onChange={setRestoreText} />
                    <button type="button" className="shb-btn" onClick={restore}>استرجع النسخة</button>
                    {restoreNote ? <p className="shb-hint">{restoreNote}</p> : null}
                </section>
            ) : null}

            <div className="shb-admin">
                {admin ? (
                    <>
                        <button type="button" className="shb-btn is-quiet" onClick={() => setUnlocked(false)}>
                            اقفل وضع المسؤول
                        </button>
                        <span className="shb-admin-note">التسجيل بيظهر على الجهاز دا.</span>
                    </>
                ) : (
                    <>
                        <Field label="كود المسؤول" value={code} onChange={setCode} />
                        <button type="button" className="shb-btn is-quiet" onClick={tryUnlock}>دخول</button>
                        <span className="shb-admin-note">{codeNote || 'للقائد بس.'}</span>
                    </>
                )}
            </div>

            <footer className="shb-closing">
                الاشتراك {FEE} جنيه في الشهر، {MONTHS.length} شهر في السنة. التحويل بيتأكد عند قائد الفريق، والرسالة
                الجاهزة هي اللي بتوصله عشان يطابق الدفع.
            </footer>
        </main>
    );
}
