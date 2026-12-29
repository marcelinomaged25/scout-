import { money, monthsPhrase } from './format';

export interface BuildWhatsAppReceiptParams {
    boyName: string;
    year: string;
    paidMonths: number[];
    months: string[];
    fee: number;
    methodLabel: string;
    leaderName?: string | null;
    phone?: string | null;
}

export interface DownloadReceiptPngParams {
    boyName: string;
    year: string;
    paidMonths: number[];
    months: string[];
    fee: number;
    methodLabel: string;
    leaderName?: string | null;
    dateLabel?: string | null;
}

function toWhatsAppPhone(raw?: string | null): string {
    if (!raw) return '';
    const digits = raw.replace(/\D/g, '');
    if (!digits) return '';
    if (digits.startsWith('01') && digits.length === 11) return `2${digits}`;
    if (digits.startsWith('20') && digits.length === 12) return digits;
    return digits;
}

function normalizeMonths(indices: number[]): number[] {
    return Array.from(new Set(indices)).sort((a, b) => a - b);
}

export function buildWhatsAppReceiptUrl({
    boyName,
    year,
    paidMonths,
    months,
    fee,
    methodLabel,
    leaderName,
    phone,
}: BuildWhatsAppReceiptParams): string {
    const sorted = normalizeMonths(paidMonths);
    const total = sorted.length * fee;
    const monthsText = sorted.length > 0 ? monthsPhrase(sorted, months) : 'لا توجد شهور مسددة';
    const trimmedLeader = leaderName?.trim();

    const lines = [
        '✅ إيصال سداد اشتراك — فريق أشبال',
        `الفرد: ${boyName}`,
        `السنة: ${year}`,
        `الشهور المدفوعة: ${monthsText}`,
        `الإجمالي: ${money(total)}`,
        `طريقة الدفع: ${methodLabel}`,
    ];

    if (trimmedLeader) {
        lines.push(`المستلم: ${trimmedLeader}`);
    }

    lines.push('شكراً لالتزامكم!');

    const message = lines.join('\n');
    const intlPhone = toWhatsAppPhone(phone);
    return `https://wa.me/${intlPhone}?text=${encodeURIComponent(message)}`;
}

function drawRoundedRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    width: number,
    height: number,
    radius: number,
): void {
    const r = Math.min(radius, width / 2, height / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + width - r, y);
    ctx.quadraticCurveTo(x + width, y, x + width, y + r);
    ctx.lineTo(x + width, y + height - r);
    ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
    ctx.lineTo(x + r, y + height);
    ctx.quadraticCurveTo(x, y + height, x, y + height - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
}

function drawTopRoundedRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    width: number,
    height: number,
    radius: number,
): void {
    const r = Math.min(radius, width / 2, height);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + width - r, y);
    ctx.quadraticCurveTo(x + width, y, x + width, y + r);
    ctx.lineTo(x + width, y + height);
    ctx.lineTo(x, y + height);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
}

function wrapRtlText(
    ctx: CanvasRenderingContext2D,
    text: string,
    maxWidth: number,
    maxLines: number,
): string[] {
    const words = text.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) return ['—'];

    const lines: string[] = [];
    let current = words[0];

    for (let i = 1; i < words.length; i += 1) {
        const candidate = `${current} ${words[i]}`;
        if (ctx.measureText(candidate).width <= maxWidth) {
            current = candidate;
        } else {
            lines.push(current);
            current = words[i];
            if (lines.length === maxLines - 1) {
                const rest = words.slice(i).join(' ');
                if (ctx.measureText(rest).width <= maxWidth) {
                    lines.push(rest);
                } else {
                    let clipped = rest;
                    while (clipped.length > 1 && ctx.measureText(`${clipped}...`).width > maxWidth) {
                        clipped = clipped.slice(0, -1);
                    }
                    lines.push(`${clipped.trim()}...`);
                }
                return lines;
            }
        }
    }

    lines.push(current);
    return lines;
}

function renderReceiptCanvas({
    boyName,
    year,
    paidMonths,
    months,
    fee,
    methodLabel,
    leaderName,
    dateLabel,
}: DownloadReceiptPngParams): { canvas: HTMLCanvasElement; filename: string } | null {
    const width = 900;
    const height = 620;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const sorted = normalizeMonths(paidMonths);
    const total = sorted.length * fee;
    const monthNames = sorted.map((index) => months[index] ?? '').filter(Boolean);
    const monthsDisplay = monthNames.length > 0 ? monthNames.join(' ، ') : 'لا توجد شهور مسددة';
    const resolvedDate =
        dateLabel?.trim() ||
        new Intl.DateTimeFormat('ar-EG', {
            year: 'numeric',
            month: 'long',
            day: 'numeric',
        }).format(new Date());
    const resolvedLeader = leaderName?.trim() || 'إدارة الفريق';

    const fontFamily = '"Cairo", "Segoe UI", Tahoma, Arial, sans-serif';

    // Outer canvas background
    ctx.fillStyle = '#f2f4f8';
    ctx.fillRect(0, 0, width, height);

    const cardX = 36;
    const cardY = 30;
    const cardW = width - 72;
    const cardH = height - 60;
    const cardRadius = 26;

    // Hard Neo-Brutalist offset shadow
    drawRoundedRect(ctx, cardX + 8, cardY + 8, cardW, cardH, cardRadius);
    ctx.fillStyle = '#111111';
    ctx.fill();

    // Main white card surface
    drawRoundedRect(ctx, cardX, cardY, cardW, cardH, cardRadius);
    ctx.fillStyle = '#ffffff';
    ctx.fill();

    // Cobalt Blue header banner
    const headerH = 148;
    drawTopRoundedRect(ctx, cardX, cardY, cardW, headerH, cardRadius);
    ctx.fillStyle = '#1446d2';
    ctx.fill();

    // Header bottom divider border
    ctx.beginPath();
    ctx.moveTo(cardX, cardY + headerH);
    ctx.lineTo(cardX + cardW, cardY + headerH);
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#111111';
    ctx.stroke();

    // Outer black border of the card
    drawRoundedRect(ctx, cardX, cardY, cardW, cardH, cardRadius);
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#111111';
    ctx.stroke();

    // Configure RTL text rendering
    ctx.direction = 'rtl';
    ctx.textBaseline = 'middle';

    // Team name (right-aligned in header)
    const rightEdge = cardX + cardW - 36;
    const leftEdge = cardX + 36;

    ctx.fillStyle = '#ffffff';
    ctx.font = `900 42px ${fontFamily}`;
    ctx.textAlign = 'right';
    ctx.fillText('فريق أشبال', rightEdge, cardY + 56);

    // Hot coral pink pill: إيصال سداد اشتراك
    const pillW = 248;
    const pillH = 44;
    const pillX = rightEdge - pillW;
    const pillY = cardY + 88;

    drawRoundedRect(ctx, pillX + 3, pillY + 3, pillW, pillH, 999);
    ctx.fillStyle = '#111111';
    ctx.fill();

    drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 999);
    ctx.fillStyle = '#ff407d';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#111111';
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = `800 22px ${fontFamily}`;
    ctx.textAlign = 'center';
    ctx.fillText('إيصال سداد اشتراك', pillX + pillW / 2, pillY + pillH / 2 + 1);

    // Year pill on the left side of header
    const yearPillW = 166;
    const yearPillH = 52;
    const yearPillX = leftEdge;
    const yearPillY = cardY + (headerH - yearPillH) / 2;

    drawRoundedRect(ctx, yearPillX + 4, yearPillY + 4, yearPillW, yearPillH, 999);
    ctx.fillStyle = '#111111';
    ctx.fill();

    drawRoundedRect(ctx, yearPillX, yearPillY, yearPillW, yearPillH, 999);
    ctx.fillStyle = '#ffe4ed';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#111111';
    ctx.stroke();

    ctx.fillStyle = '#111111';
    ctx.font = `900 24px ${fontFamily}`;
    ctx.textAlign = 'center';
    ctx.fillText(`سنة ${year}`, yearPillX + yearPillW / 2, yearPillY + yearPillH / 2 + 1);

    // Body section: Member name + Green total badge
    const bodyTop = cardY + headerH + 30;

    // Green total badge on left
    const badgeW = 250;
    const badgeH = 104;
    const badgeX = leftEdge;
    const badgeY = bodyTop;

    drawRoundedRect(ctx, badgeX + 4, badgeY + 4, badgeW, badgeH, 22);
    ctx.fillStyle = '#111111';
    ctx.fill();

    drawRoundedRect(ctx, badgeX, badgeY, badgeW, badgeH, 22);
    ctx.fillStyle = '#16a34a';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#111111';
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = `700 18px ${fontFamily}`;
    ctx.textAlign = 'center';
    ctx.fillText('إجمالي المدفوع', badgeX + badgeW / 2, badgeY + 30);

    ctx.font = `900 34px ${fontFamily}`;
    ctx.fillText(money(total), badgeX + badgeW / 2, badgeY + 70);

    // Member info on right
    const memberMaxW = cardW - 72 - badgeW - 28;
    ctx.textAlign = 'right';
    ctx.fillStyle = '#52525b';
    ctx.font = `700 19px ${fontFamily}`;
    ctx.fillText('اسم الفرد', rightEdge, bodyTop + 20);

    ctx.fillStyle = '#111111';
    ctx.font = `900 34px ${fontFamily}`;
    const nameLines = wrapRtlText(ctx, boyName, memberMaxW, 2);
    nameLines.forEach((line, idx) => {
        ctx.fillText(line, rightEdge, bodyTop + 58 + idx * 38);
    });

    // Paid months box
    const monthsBoxX = leftEdge;
    const monthsBoxY = bodyTop + 128;
    const monthsBoxW = cardW - 72;
    const monthsBoxH = 114;

    drawRoundedRect(ctx, monthsBoxX, monthsBoxY, monthsBoxW, monthsBoxH, 20);
    ctx.fillStyle = '#f2f4f8';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#111111';
    ctx.stroke();

    ctx.fillStyle = '#1446d2';
    ctx.font = `800 19px ${fontFamily}`;
    ctx.textAlign = 'right';
    ctx.fillText(
        `الشهور المدفوعة (${sorted.length} ${sorted.length === 1 ? 'شهر' : 'شهور'})`,
        monthsBoxX + monthsBoxW - 22,
        monthsBoxY + 28,
    );

    ctx.fillStyle = '#111111';
    ctx.font = `700 22px ${fontFamily}`;
    const wrappedMonths = wrapRtlText(ctx, monthsDisplay, monthsBoxW - 44, 2);
    wrappedMonths.forEach((line, idx) => {
        ctx.fillText(line, monthsBoxX + monthsBoxW - 22, monthsBoxY + 64 + idx * 30);
    });

    // Footer metadata row (3 pills: method, date, leader)
    const footerY = monthsBoxY + monthsBoxH + 26;
    const gap = 16;
    const colW = (monthsBoxW - gap * 2) / 3;
    const colH = 82;

    const metaItems = [
        { label: 'طريقة الدفع', value: methodLabel },
        { label: 'تاريخ السداد', value: resolvedDate },
        { label: 'المستلم', value: resolvedLeader },
    ];

    metaItems.forEach((item, index) => {
        // Place index 0 on the right for RTL flow
        const boxX = monthsBoxX + (2 - index) * (colW + gap);

        drawRoundedRect(ctx, boxX, footerY, colW, colH, 18);
        ctx.fillStyle = index === 0 ? '#ffe4ed' : '#ffffff';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#111111';
        ctx.stroke();

        ctx.textAlign = 'right';
        ctx.fillStyle = '#52525b';
        ctx.font = `700 16px ${fontFamily}`;
        ctx.fillText(item.label, boxX + colW - 18, footerY + 26);

        ctx.fillStyle = '#111111';
        ctx.font = `800 20px ${fontFamily}`;
        const valueLine = wrapRtlText(ctx, item.value, colW - 36, 1)[0];
        ctx.fillText(valueLine, boxX + colW - 18, footerY + 56);
    });

    // Subtle footer note
    ctx.textAlign = 'center';
    ctx.fillStyle = '#52525b';
    ctx.font = `700 15px ${fontFamily}`;
    ctx.fillText('شكراً لالتزامكم — إيصال رسمي صادر من نظام اشتراكات فريق أشبال', width / 2, cardY + cardH - 18);

    const safeBoyName = boyName.trim().replace(/[\\/:*?"<>|]/g, '-');
    const filename = `ايصال-${safeBoyName || 'فرد'}-${year}.png`;

    return { canvas, filename };
}

export function downloadReceiptPng(params: DownloadReceiptPngParams): void {
    const rendered = renderReceiptCanvas(params);
    if (!rendered) return;
    const { canvas, filename } = rendered;

    const link = document.createElement('a');
    link.download = filename;
    link.href = canvas.toDataURL('image/png');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
}

export async function sendReceiptImageToWhatsApp(
    params: DownloadReceiptPngParams & { phone?: string | null },
): Promise<'shared' | 'downloaded-and-opened'> {
    const rendered = renderReceiptCanvas(params);
    const waUrl = buildWhatsAppReceiptUrl({
        boyName: params.boyName,
        year: params.year,
        paidMonths: params.paidMonths,
        months: params.months,
        fee: params.fee,
        methodLabel: params.methodLabel,
        leaderName: params.leaderName,
        phone: params.phone,
    });

    if (rendered) {
        const { canvas, filename } = rendered;
        const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
        if (blob) {
            const file = new File([blob], filename, { type: 'image/png' });
            const nav = navigator as Navigator & {
                canShare?: (data?: ShareData) => boolean;
            };
            if (typeof nav.share === 'function' && nav.canShare?.({ files: [file] })) {
                try {
                    await nav.share({
                        files: [file],
                        title: `إيصال اشتراك — ${params.boyName}`,
                        text: `✅ إيصال سداد اشتراك فريق أشبال — ${params.boyName} (سنة ${params.year})`,
                    });
                    return 'shared';
                } catch (err) {
                    if (err instanceof Error && err.name === 'AbortError') {
                        return 'shared';
                    }
                }
            }

            // Fallback (desktop browsers): auto-save PNG and open WhatsApp chat
            const objectUrl = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.download = filename;
            link.href = objectUrl;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            window.setTimeout(() => URL.revokeObjectURL(objectUrl), 4000);
        }
    }

    window.open(waUrl, '_blank', 'noopener,noreferrer');
    return 'downloaded-and-opened';
}
