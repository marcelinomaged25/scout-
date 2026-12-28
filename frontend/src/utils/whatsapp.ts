import { getOpenMonthsCount, money, monthsPhrase } from './format';

export interface BuildWhatsAppReminderParams {
    boyName: string;
    year: string;
    paidMonths: number[];
    months: string[];
    fee: number;
    siteUrl: string;
    phone?: string | null;
}

function toWhatsAppPhone(raw?: string | null): string {
    if (!raw) return '';
    const digits = raw.replace(/\D/g, '');
    if (!digits) return '';
    if (digits.startsWith('01') && digits.length === 11) return `2${digits}`;
    if (digits.startsWith('20') && digits.length === 12) return digits;
    return digits;
}

export function buildWhatsAppReminderUrl({
    boyName,
    year,
    paidMonths,
    months,
    fee,
    siteUrl,
    phone,
}: BuildWhatsAppReminderParams): string {
    const paidSet = new Set(paidMonths);
    const openCount = Math.min(months.length, getOpenMonthsCount(year));
    const unpaidIndices: number[] = [];

    for (let i = 0; i < openCount; i += 1) {
        if (!paidSet.has(i)) {
            unpaidIndices.push(i);
        }
    }

    const unpaidCount = unpaidIndices.length;
    const message =
        unpaidCount === 0
            ? `سلام ونعمة، نشكركم على سداد اشتراك الفرد ${boyName} لسنة ${year} حتى الآن (فريق أشبال). ${siteUrl}`
            : `سلام ونعمة، تذكير باشتراك الفرد ${boyName} لسنة ${year} (فريق أشبال). المتبقي ${money(unpaidCount * fee)} عن ${monthsPhrase(unpaidIndices, months)}. يمكنك المتابعة والتحويل مباشرة من هنا: ${siteUrl}`;

    const intlPhone = toWhatsAppPhone(phone);
    return `https://wa.me/${intlPhone}?text=${encodeURIComponent(message)}`;
}

export function buildPeriodWhatsAppUrl({
    boyName,
    year,
    dueMonths,
    months,
    fee,
    siteUrl,
    phone,
}: {
    boyName: string;
    year: string;
    dueMonths: number[];
    months: string[];
    fee: number;
    siteUrl: string;
    phone?: string | null;
}): string {
    const amount = money(dueMonths.length * fee);
    const phrase = monthsPhrase(dueMonths, months);
    const message = `سلام ونعمة، تذكير باشتراك الفرد ${boyName} (فريق أشبال): مطلوب ${amount} عن ${phrase} ${year}. يمكنك المتابعة والتحويل مباشرة عبر إنستاباي من هنا: ${siteUrl}`;
    const intlPhone = toWhatsAppPhone(phone);
    return `https://wa.me/${intlPhone}?text=${encodeURIComponent(message)}`;
}
