import type { Boy, YearRecords } from '../types';

export interface ExportYearToCsvParams {
    year: string;
    boys: Boy[];
    yearRecords: YearRecords;
    months: string[];
    fee: number;
}

const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;

function escapeCsvCell(value: string | number): string {
    if (typeof value === 'number') {
        return Number.isFinite(value) ? String(value) : '';
    }

    const safe = FORMULA_PREFIX_RE.test(value) ? `'${value}` : value;
    if (/[",\r\n]/.test(safe)) {
        return `"${safe.replace(/"/g, '""')}"`;
    }
    return safe;
}

export function exportYearToCsv({
    year,
    boys,
    yearRecords,
    months,
    fee,
}: ExportYearToCsvParams): void {
    const header: string[] = [
        'رقم الشبل',
        'الاسم',
        ...months,
        'الشهور المدفوعة',
        'المحصّل (جنيه)',
        'المتبقي (جنيه)',
    ];

    const rows: (string | number)[][] = boys.map((boy) => {
        const rawPaid = yearRecords[String(boy.n)] ?? [];
        const paidSet = new Set(
            rawPaid.filter((index) => index >= 0 && index < months.length),
        );
        const paidCount = paidSet.size;
        const collected = paidCount * fee;
        const remaining = Math.max(0, (months.length - paidCount) * fee);

        const monthCells = months.map((_, index) => (paidSet.has(index) ? '✓' : ''));

        return [boy.n, boy.name, ...monthCells, paidCount, collected, remaining];
    });

    const csvLines = [header, ...rows].map((row) =>
        row.map((cell) => escapeCsvCell(cell)).join(','),
    );
    const csvContent = `\uFEFF${csvLines.join('\r\n')}\r\n`;

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `فريق-اشبال-${year}.csv`;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
}
