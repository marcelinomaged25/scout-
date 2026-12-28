import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Router } from 'express';
import { config } from '../config.js';
import { useSupabase } from '../db/store.js';

export const receiptsRouter = Router();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const localUploadsDir = path.resolve(__dirname, '..', '..', 'uploads', 'receipts');

const MAX_BYTES = 2 * 1024 * 1024; // 2MB
const UPLOAD_WINDOW_MS = 1000 * 60 * 15; // 15 minutes
const MAX_UPLOADS = 15;
const uploadAttempts = new Map<string, { count: number; resetAt: number }>();

const DATA_URL_REGEX = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/;
const FILENAME_REGEX = /^[a-zA-Z0-9_-]+\.(jpg|png|webp)$/;

const MIME_TO_EXT: Record<string, string> = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
};

const EXT_TO_MIME: Record<string, string> = {
    jpg: 'image/jpeg',
    png: 'image/png',
    webp: 'image/webp',
};

function checkUploadRateLimit(ip: string): boolean {
    const now = Date.now();
    const rec = uploadAttempts.get(ip);
    if (!rec || now > rec.resetAt) {
        uploadAttempts.set(ip, { count: 1, resetAt: now + UPLOAD_WINDOW_MS });
        return true;
    }
    if (rec.count >= MAX_UPLOADS) return false;
    rec.count += 1;
    return true;
}

receiptsRouter.post('/', async (req, res, next) => {
    try {
        const ip = req.ip ?? 'unknown';
        if (!checkUploadRateLimit(ip)) {
            res.status(429).json({ error: 'تم رفع صور كتير. استنى شوية وجرّب تاني.' });
            return;
        }

        const dataUrl = req.body?.dataUrl;
        if (typeof dataUrl !== 'string') {
            res.status(400).json({ error: 'صورة الإيصال مطلوبة.' });
            return;
        }

        const match = DATA_URL_REGEX.exec(dataUrl.trim());
        const mimeType = match?.[1];
        const rawBase64 = match?.[2];
        const ext = mimeType ? MIME_TO_EXT[mimeType] : undefined;
        if (!mimeType || !rawBase64 || !ext) {
            res.status(400).json({ error: 'صيغة الصورة غير مدعومة. استخدم JPG أو PNG أو WebP.' });
            return;
        }

        const base64Data = rawBase64.replace(/\s+/g, '');
        const buffer = Buffer.from(base64Data, 'base64');

        if (buffer.length === 0) {
            res.status(400).json({ error: 'ملف الصورة فارغ.' });
            return;
        }
        if (buffer.length > MAX_BYTES) {
            res.status(413).json({ error: 'حجم الصورة أكبر من الحد المسموح (2 ميجابايت).' });
            return;
        }

        const filename = `${Date.now()}_${crypto.randomBytes(6).toString('hex')}.${ext}`;

        if (useSupabase()) {
            const uploadRes = await fetch(
                `${config.supabaseUrl}/storage/v1/object/receipts/${filename}`,
                {
                    method: 'POST',
                    headers: {
                        apikey: config.supabaseKey,
                        Authorization: `Bearer ${config.supabaseKey}`,
                        'Content-Type': mimeType,
                        'x-upsert': 'false',
                    },
                    body: new Uint8Array(buffer),
                },
            );

            if (!uploadRes.ok) {
                const errText = await uploadRes.text().catch(() => '');
                throw new Error(`Supabase storage upload failed (${uploadRes.status}): ${errText}`);
            }

            res.status(201).json({
                url: `${config.supabaseUrl}/storage/v1/object/public/receipts/${filename}`,
            });
            return;
        }

        fs.mkdirSync(localUploadsDir, { recursive: true });
        const filePath = path.join(localUploadsDir, filename);
        fs.writeFileSync(filePath, buffer);

        res.status(201).json({
            url: `/api/receipts/file/${filename}`,
        });
    } catch (err) {
        next(err);
    }
});

receiptsRouter.get('/file/:filename', (req, res) => {
    const { filename } = req.params;
    if (!FILENAME_REGEX.test(filename)) {
        res.status(400).json({ error: 'اسم الملف غير صالح.' });
        return;
    }

    const filePath = path.resolve(localUploadsDir, filename);
    if (!filePath.startsWith(localUploadsDir + path.sep) && filePath !== localUploadsDir) {
        res.status(400).json({ error: 'اسم الملف غير صالح.' });
        return;
    }

    if (!fs.existsSync(filePath)) {
        res.status(404).json({ error: 'صورة الإيصال غير موجودة.' });
        return;
    }

    const ext = filename.split('.').pop() ?? '';
    const mimeType = EXT_TO_MIME[ext] ?? 'application/octet-stream';
    res.setHeader('Content-Type', mimeType);
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.sendFile(filePath);
});
