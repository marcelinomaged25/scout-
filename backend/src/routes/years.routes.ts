import { Router } from 'express';
import { getActiveYear } from '../config.js';
import { store } from '../db/store.js';

export const yearsRouter = Router();

yearsRouter.get('/', async (_req, res, next) => {
    try {
        const activeYear = getActiveYear();
        await store.ensureYear(activeYear);
        const years = await store.listYears();
        res.json({ currentYear: String(activeYear), years });
    } catch (err) {
        next(err);
    }
});
