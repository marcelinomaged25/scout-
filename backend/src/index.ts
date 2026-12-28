import cors from 'cors';
import express from 'express';
import { config } from './config.js';
import { getDb } from './db/connection.js';
import { apiRouter } from './routes/index.js';

// Initialize SQLite database & run schema/seed on startup
getDb();

const app = express();

app.disable('x-powered-by');
app.set('trust proxy', 1);

// Security headers
app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-site');
    if (config.isProduction) {
        res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    next();
});

app.use(
    cors({
        origin(origin, callback) {
            if (!origin || config.corsOrigins.includes('*') || config.corsOrigins.includes(origin)) {
                callback(null, true);
                return;
            }
            callback(new Error('Not allowed by CORS'));
        },
        methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
        allowedHeaders: ['Content-Type', 'Authorization'],
    }),
);

app.use(express.json({ limit: '100kb' }));

app.use('/api', apiRouter);

app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    if (err instanceof Error && err.message === 'Not allowed by CORS') {
        res.status(403).json({ error: 'مصدر الطلب غير مصرح به.' });
        return;
    }
    console.error('Unhandled backend error:', err);
    res.status(500).json({ error: 'حصل خطأ في السيرفر.' });
});

app.listen(config.port, () => {
    console.log(`Scout API running on http://localhost:${config.port}`);
    console.log(`SQLite database: ${config.dbPath}`);
});
