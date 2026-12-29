import { Router } from 'express';
import { authRouter } from './auth.routes.js';
import { boysRouter } from './boys.routes.js';
import { configRouter } from './config.routes.js';
import { expensesRouter } from './expenses.routes.js';
import { leadersRouter } from './leaders.routes.js';
import { paymentsRouter } from './payments.routes.js';
import { receiptsRouter } from './receipts.routes.js';
import { telegramRouter } from './telegram.routes.js';
import { yearsRouter } from './years.routes.js';

export const apiRouter = Router();

apiRouter.get('/health', (_req, res) => {
    res.json({ ok: true, timestamp: new Date().toISOString() });
});

apiRouter.use('/config', configRouter);
apiRouter.use('/auth', authRouter);
apiRouter.use('/boys', boysRouter);
apiRouter.use('/payments', paymentsRouter);
apiRouter.use('/receipts', receiptsRouter);
apiRouter.use('/years', yearsRouter);
apiRouter.use('/expenses', expensesRouter);
apiRouter.use('/leaders', leadersRouter);
apiRouter.use('/telegram', telegramRouter);
