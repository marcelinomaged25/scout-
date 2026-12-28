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
