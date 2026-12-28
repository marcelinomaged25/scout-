import { money } from './format';

export interface BuildWhatsAppReminderParams {
    boyName: string;
    year: string;
    paidMonths: number[];
    months: string[];
    fee: number;
    siteUrl: string;
}

export function buildWhatsAppReminderUrl({
    boyName,
    year,
    paidMonths,
    months,
    fee,
    siteUrl,
}: BuildWhatsAppReminderParams): string {
    const paidSet = new Set(paidMonths);
    const unpaidIndices = months
        .map((_, index) => index)
        .filter((index) => !paidSet.has(index));

    const unpaidCount = unpaidIndices.length;
    const trimmedUrl = siteUrl.trim();

    let message: string;
    if (unpaidCount === 0) {
        message = `سلام ونعمة، نشكركم على سداد اشتراك الشبل ${boyName} لسنة ${year} بالكامل (فريق أشبال). يمكنك المتابعة من هنا: ${trimmedUrl}`;
    } else {
        const remainingAmount = unpaidCount * fee;
        const unpaidList = unpaidIndices
            .map((index) => months[index] ?? '')
            .filter(Boolean)
            .join('، ');

        message = `سلام ونعمة، تذكير باشتراك الشبل ${boyName} لسنة ${year} (فريق أشبال). المتبقي ${money(remainingAmount)} عن ${unpaidCount} شهر (${unpaidList}). يمكنك المتابعة والتحويل مباشرة من هنا: ${trimmedUrl}`;
    }

    return `https://wa.me/?text=${encodeURIComponent(message)}`;
}
