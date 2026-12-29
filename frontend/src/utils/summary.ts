import type { Boy, YearPaymentMeta, YearRecords } from '../types';
import { money } from './format';

export interface BuildMonthlyLeaderSummaryParams {
    year: string;
    monthIndex: number;
    months: string[];
    boys: Boy[];
    yearRecords: YearRecords;
    yearMeta?: YearPaymentMeta;
    fee: number;
    totalExpenses: number;
    totalSupport?: number;
}

export function buildMonthlyLeaderSummary({
    year,
    monthIndex,
    months,
    boys,
    yearRecords,
    yearMeta,
    fee,
    totalExpenses,
    totalSupport = 0,
}: BuildMonthlyLeaderSummaryParams): string {
    const safeMonthIndex = Math.max(0, Math.min(monthIndex, Math.max(0, months.length - 1)));
    const monthName = months[safeMonthIndex] ?? `شهر ${safeMonthIndex + 1}`;

    const totalBoys = boys.length;
    let paidThisMonth = 0;
    let yearPaidMonthsCount = 0;
    let cashMonthsCount = 0;
    let instapayMonthsCount = 0;

    for (const boy of boys) {
        const key = String(boy.n);
        const paidList = Array.from(new Set(yearRecords[key] ?? []));
        const boyMeta = yearMeta?.[key];

        if (paidList.includes(safeMonthIndex)) {
            paidThisMonth += 1;
        }

        for (const m of paidList) {
            yearPaidMonthsCount += 1;
            const method = boyMeta?.[m]?.method;
            if (method === 'instapay') {
                instapayMonthsCount += 1;
            } else {
                cashMonthsCount += 1;
            }
        }
    }

    const unpaidThisMonth = Math.max(0, totalBoys - paidThisMonth);
    const monthCollected = paidThisMonth * fee;
    const monthRate = totalBoys > 0 ? Math.round((paidThisMonth / totalBoys) * 100) : 0;

    const yearCollected = yearPaidMonthsCount * fee;
    const cashCollected = cashMonthsCount * fee;
    const instapayCollected = instapayMonthsCount * fee;
    const netBalance = yearCollected + totalSupport - totalExpenses;

    const lines = [
        `📊 ملخص اشتراكات فريق أشبال — ${monthName} ${year}`,
        '',
        `🗓️ موقف شهر ${monthName}:`,
        `• سدد الاشتراك: ${paidThisMonth} من ${totalBoys} فرد (${monthRate}%)`,
        `• لم يسدد بعد: ${unpaidThisMonth} فرد`,
        `• إجمالي تحصيل الشهر: ${money(monthCollected)}`,
        '',
        `💰 ملخص الخزينة لسنة ${year}:`,
        `• إجمالي المحصّل (اشتراكات): ${money(yearCollected)}`,
        `• كاش: ${money(cashCollected)} | إنستاباي: ${money(instapayCollected)}`,
        ...(totalSupport > 0 ? [`• الدعم والتبرعات: +${money(totalSupport)}`] : []),
        `• إجمالي المصروفات: ${money(totalExpenses)}`,
        `• صافي رصيد الخزينة: ${money(netBalance)}`,
    ];

    return lines.join('\n');
}
