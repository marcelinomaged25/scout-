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
        .replace(/\s+/g, ' ')
        .trim();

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
