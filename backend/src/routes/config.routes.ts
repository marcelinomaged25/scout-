import { Router } from 'express';
import { config } from '../config.js';

export const configRouter = Router();

configRouter.get('/', (_req, res) => {
    res.json({
        fee: config.fee,
        months: config.months,
        yearFee: config.fee * config.months.length,
        instapayHandle: config.instapayHandle,
        instapayUrl: config.instapayUrl,
    });
});
