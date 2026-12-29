import { config } from '../config.js';

const RECEIPT_FILENAME_REGEX = /^[a-zA-Z0-9_-]+\.(jpg|png|webp)$/;
const AVATAR_IMAGE_REGEX = /^\/images\/[a-zA-Z0-9_./-]+\.(jpg|jpeg|png|webp)$/;

export function sanitizeText(raw: unknown, maxLength: number): string {
    if (typeof raw !== 'string') return '';
    return raw.replace(/[\u0000-\u001F\u007F]/g, '').replace(/\s+/g, ' ').trim().slice(0, maxLength);
}

export function sanitizePhone(raw: unknown): string | null {
    if (typeof raw !== 'string') return null;
    const digits = raw
        .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
        .replace(/\D/g, '')
        .slice(0, 15);
    return digits || null;
}

export function isAllowedReceiptUrl(url: string): boolean {
    if (url.length > 500 || /[\u0000-\u001F\u007F\s]/.test(url)) return false;

    if (url.startsWith('/api/receipts/file/')) {
        const filename = url.slice('/api/receipts/file/'.length);
        return RECEIPT_FILENAME_REGEX.test(filename);
    }

    if (config.supabaseUrl) {
        const prefix = `${config.supabaseUrl}/storage/v1/object/public/receipts/`;
        if (url.startsWith(prefix)) {
            const filename = url.slice(prefix.length);
            return RECEIPT_FILENAME_REGEX.test(filename);
        }
    }

    return false;
}

export function parseReceiptUrl(raw: unknown): { valid: boolean; value: string | null } {
    if (raw === undefined || raw === null || raw === '') {
        return { valid: true, value: null };
    }
    if (typeof raw !== 'string') {
        return { valid: false, value: null };
    }
    const trimmed = raw.trim();
    if (!trimmed) {
        return { valid: true, value: null };
    }
    if (!isAllowedReceiptUrl(trimmed)) {
        return { valid: false, value: null };
    }
    return { valid: true, value: trimmed };
}

export function sanitizeAvatarUrl(raw: unknown): string | null | undefined {
    if (raw === undefined) return undefined;
    if (raw === null || raw === '') return null;
    if (typeof raw !== 'string') return undefined;
    const trimmed = raw.trim();
    if (trimmed.length > 500 || /[\s\u0000-\u001F\u007F]/.test(trimmed)) return undefined;
    if (trimmed.includes('..')) return undefined;
    if (isAllowedReceiptUrl(trimmed) || AVATAR_IMAGE_REGEX.test(trimmed)) {
        return trimmed;
    }
    return undefined;
}

export function verifyImageMagicBytes(buffer: Buffer, mimeType: string): boolean {
    if (buffer.length < 12) return false;
    if (mimeType === 'image/jpeg') {
        return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    }
    if (mimeType === 'image/png') {
        return (
            buffer[0] === 0x89 &&
            buffer[1] === 0x50 &&
            buffer[2] === 0x4e &&
            buffer[3] === 0x47 &&
            buffer[4] === 0x0d &&
            buffer[5] === 0x0a &&
            buffer[6] === 0x1a &&
            buffer[7] === 0x0a
        );
    }
    if (mimeType === 'image/webp') {
        return (
            buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
            buffer.subarray(8, 12).toString('ascii') === 'WEBP'
        );
    }
    return false;
}
