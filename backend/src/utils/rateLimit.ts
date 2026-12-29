export interface RateLimiter {
    consume(key: string): boolean;
    check(key: string): boolean;
    record(key: string): void;
    reset(key: string): void;
}

const MAX_TRACKED_KEYS = 2000;

export function createRateLimiter(windowMs: number, maxAttempts: number): RateLimiter {
    const store = new Map<string, { count: number; resetAt: number }>();

    function pruneIfNeeded(now: number): void {
        if (store.size < MAX_TRACKED_KEYS) return;
        for (const [k, v] of store.entries()) {
            if (now > v.resetAt) store.delete(k);
        }
        if (store.size >= MAX_TRACKED_KEYS) {
            store.clear();
        }
    }

    return {
        check(key: string): boolean {
            const now = Date.now();
            const rec = store.get(key);
            if (!rec || now > rec.resetAt) return true;
            return rec.count < maxAttempts;
        },

        record(key: string): void {
            const now = Date.now();
            pruneIfNeeded(now);
            const rec = store.get(key);
            if (!rec || now > rec.resetAt) {
                store.set(key, { count: 1, resetAt: now + windowMs });
            } else {
                rec.count += 1;
            }
        },

        consume(key: string): boolean {
            const now = Date.now();
            pruneIfNeeded(now);
            const rec = store.get(key);
            if (!rec || now > rec.resetAt) {
                store.set(key, { count: 1, resetAt: now + windowMs });
                return true;
            }
            if (rec.count >= maxAttempts) return false;
            rec.count += 1;
            return true;
        },

        reset(key: string): void {
            store.delete(key);
        },
    };
}
