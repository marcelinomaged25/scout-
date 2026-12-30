export const DEFAULT_MONTHS = [
    'يناير',
    'فبراير',
    'مارس',
    'أبريل',
    'مايو',
    'يونيو',
    'يوليو',
    'أغسطس',
    'سبتمبر',
    'أكتوبر',
    'نوفمبر',
    'ديسمبر',
];

export const normalize = (value: string) =>
    value
        .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]/g, '')
        .replace(/[أإآٱ]/g, 'ا')
        .replace(/ى/g, 'ي')
        .replace(/ئ/g, 'ي')
        .replace(/ؤ/g, 'و')
        .replace(/ة/g, 'ه')
        .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
        .replace(/\s+/g, ' ')
        .trim();

export function matchesBoy(boy: { n: number; name: string }, rawQuery: string): boolean {
    const q = normalize(rawQuery);
    if (!q) return false;
    if (/^\d+$/.test(q)) {
        return String(boy.n) === q;
    }
    const hay = normalize(boy.name);
    const tokens = q.split(' ').filter(Boolean);
    return tokens.every((token) => hay.includes(token));
}

export const money = (value: number) => `${value.toLocaleString('en-US')} جنيه`;

export function monthsPhrase(indices: number[], months: string[]) {
    const names = indices.map((index) => months[index] ?? '');
    if (names.length === 0) return '';
    if (names.length === 1) return `شهر ${names[0]}`;
    if (names.length === 2) return `شهري ${names[0]} و${names[1]}`;
    return `شهور ${names.join(' و')}`;
}

export function paymentMessage(name: string, pickedMonths: number[], year: string, fee: number, months: string[]) {
    return `${name} دفع ${pickedMonths.length * fee} جنيه عن ${monthsPhrase(pickedMonths, months)} ${year}`;
}

/**
 * Returns how many months (1..12) are currently open for payment in the given year.
 * - Past years: all 12 months open.
 * - Current year: Jan through current month open (1-based).
 * - Future years (e.g. 2027 before Jan 2027): January (1 month) open by default.
 */
export function getOpenMonthsCount(year: string, now: Date = new Date()): number {
    const targetYear = Number(year);
    const currentYear = now.getFullYear();
    if (!Number.isInteger(targetYear)) return 1;
    if (targetYear < currentYear) return 12;
    if (targetYear === currentYear) return Math.min(12, Math.max(1, now.getMonth() + 1));
    return 1;
}

/**
 * Total due/selected months scope:
 * open months (0..openCount-1) PLUS any advance months (>= openCount) that are paid or currently picked.
 */
export function getDueScopeCount(
    openCount: number,
    paid: number[],
    picked: number[] = [],
    maxMonths = 12,
): number {
    const advanceSet = new Set<number>();
    for (const m of paid) {
        if (m >= openCount && m < maxMonths) advanceSet.add(m);
    }
    for (const m of picked) {
        if (m >= openCount && m < maxMonths) advanceSet.add(m);
    }
    return Math.min(maxMonths, openCount + advanceSet.size);
}

/**
 * Returns cumulative month indices (0..11) in `year` that are overdue for reminders:
 * a month becomes due ONLY on its last day (e.g. Jan 31) or after it has ended.
 * For quarterly mode (interval = 3), months become due at the end of each quarter (Mar 31, Jun 30, Sep 30, Dec 31).
 */
export function getDueReminderMonths(
    year: string,
    interval: 1 | 3 = 1,
    now: Date = new Date(),
): number[] {
    const targetYear = Number(year);
    const curYear = now.getFullYear();
    if (!Number.isInteger(targetYear) || targetYear > curYear) {
        return [];
    }

    let endedCount = 12;
    if (targetYear === curYear) {
        const curMonth = now.getMonth(); // 0..11
        const curDay = now.getDate();
        const lastDayOfCurMonth = new Date(curYear, curMonth + 1, 0).getDate();
        endedCount = curDay >= lastDayOfCurMonth ? curMonth + 1 : curMonth;
    }

    if (endedCount <= 0) return [];

    const effectiveCount = interval === 3 ? Math.floor(endedCount / 3) * 3 : endedCount;
    if (effectiveCount <= 0) return [];

    return Array.from({ length: effectiveCount }, (_, i) => i);
}

/**
 * Returns a human-readable Arabic date for the next upcoming reminder trigger
 * (e.g. "31 يناير 2027" for monthly or "31 مارس 2027" for quarterly).
 */
export function getNextReminderDateLabel(
    year: string,
    interval: 1 | 3 = 1,
    months: string[] = DEFAULT_MONTHS,
    now: Date = new Date(),
): string {
    const targetYear = Number(year);
    const curYear = now.getFullYear();
    const safeYear = Number.isInteger(targetYear) ? targetYear : curYear;

    let nextMonthIdx: number;
    if (safeYear > curYear) {
        nextMonthIdx = interval === 3 ? 2 : 0;
    } else if (safeYear < curYear) {
        nextMonthIdx = 11;
    } else {
        const curMonth = now.getMonth();
        const curDay = now.getDate();
        const lastDay = new Date(curYear, curMonth + 1, 0).getDate();
        if (interval === 3) {
            const quarterEnd = Math.floor(curMonth / 3) * 3 + 2;
            const quarterLastDay = new Date(curYear, quarterEnd + 1, 0).getDate();
            nextMonthIdx =
                curMonth === quarterEnd && curDay >= quarterLastDay
                    ? Math.min(11, quarterEnd + 3)
                    : quarterEnd;
        } else {
            nextMonthIdx = curDay >= lastDay ? Math.min(11, curMonth + 1) : curMonth;
        }
    }

    const lastDayNum = new Date(safeYear, nextMonthIdx + 1, 0).getDate();
    const monthName = months[nextMonthIdx] ?? '';
    return `${lastDayNum} ${monthName} ${safeYear}`;
}
