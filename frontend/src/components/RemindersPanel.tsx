import { useMemo, useState } from 'react';
import type { Boy, YearRecords } from '../types';
import { money, monthsPhrase } from '../utils/format';
import { buildPeriodWhatsAppUrl } from '../utils/whatsapp';

export type ReminderInterval = 1 | 3;

const QUARTERS = [
    { index: 0, label: 'الربع الأول (يناير – مارس)', months: [0, 1, 2] },
    { index: 1, label: 'الربع الثاني (أبريل – يونيو)', months: [3, 4, 5] },
    { index: 2, label: 'الربع الثالث (يوليو – سبتمبر)', months: [6, 7, 8] },
    { index: 3, label: 'الربع الرابع (أكتوبر – ديسمبر)', months: [9, 10, 11] },
];

export function RemindersPanel({
    boys,
    year,
    yearRecords,
    months,
    fee,
    interval,
    onIntervalChange,
    periodIndex,
    onPeriodIndexChange,
}: {
    boys: Boy[];
    year: string;
    yearRecords: YearRecords;
    months: string[];
    fee: number;
    interval: ReminderInterval;
    onIntervalChange: (next: ReminderInterval) => void;
    periodIndex: number;
    onPeriodIndexChange: (next: number) => void;
}) {
    const [sentSet, setSentSet] = useState<Record<string, boolean>>({});

    const targetMonths = useMemo(() => {
        if (interval === 1) {
            const idx = Math.max(0, Math.min(months.length - 1, periodIndex));
            return [idx];
        }
        const q = QUARTERS[Math.max(0, Math.min(3, periodIndex))] ?? QUARTERS[0];
        return q.months;
    }, [interval, periodIndex, months.length]);

    const dueItems = useMemo(() => {
        return boys
            .map((boy) => {
                const paid = yearRecords[String(boy.n)] ?? [];
                const dueMonths = targetMonths.filter((m) => !paid.includes(m));
                return { boy, dueMonths, amount: dueMonths.length * fee };
            })
            .filter((item) => item.dueMonths.length > 0);
    }, [boys, yearRecords, targetMonths, fee]);

    const siteUrl = typeof window !== 'undefined' ? window.location.origin : '';
    const periodLabel =
        interval === 1
            ? `شهر ${months[targetMonths[0] ?? 0] ?? ''}`
            : (QUARTERS[periodIndex]?.label ?? 'الربع الأول');

    function markSent(boyNumber: number) {
        const key = `${year}:${interval}:${periodIndex}:${boyNumber}`;
        setSentSet((prev) => ({ ...prev, [key]: true }));
    }

    return (
        <div className="app-reminders">
            <div className="app-reminders-controls">
                <div className="app-reminders-switch" role="group" aria-label="فترة التذكير">
                    <span className="app-admin-label">التذكير:</span>
                    <button
                        type="button"
                        className={`app-pill${interval === 1 ? ' is-active' : ''}`}
                        onClick={() => {
                            onIntervalChange(1);
                            onPeriodIndexChange(new Date().getMonth());
                        }}
                    >
                        كل شهر
                    </button>
                    <button
                        type="button"
                        className={`app-pill${interval === 3 ? ' is-active' : ''}`}
                        onClick={() => {
                            onIntervalChange(3);
                            onPeriodIndexChange(Math.floor(new Date().getMonth() / 3));
                        }}
                    >
                        كل 3 شهور
                    </button>
                </div>

                {interval === 1 ? (
                    <select
                        className="app-month-filter"
                        aria-label="اختار الشهر"
                        value={targetMonths[0] ?? 0}
                        onChange={(e) => onPeriodIndexChange(Number(e.target.value))}
                    >
                        {months.map((m, idx) => (
                            <option key={m} value={idx}>
                                شهر {m} {year}
                            </option>
                        ))}
                    </select>
                ) : (
                    <select
                        className="app-month-filter"
                        aria-label="اختار الربع"
                        value={Math.max(0, Math.min(3, periodIndex))}
                        onChange={(e) => onPeriodIndexChange(Number(e.target.value))}
                    >
                        {QUARTERS.map((q) => (
                            <option key={q.index} value={q.index}>
                                {q.label} — {year}
                            </option>
                        ))}
                    </select>
                )}
            </div>

            <div className="app-reminder-banner">
                <strong>
                    تنبيه ({periodLabel}): {dueItems.length} فرد لم يسددوا بعد
                </strong>
                <span>
                    إجمالي المطلوب في هذه الفترة:{' '}
                    {money(dueItems.reduce((sum, item) => sum + item.amount, 0))}
                </span>
            </div>

            {dueItems.length === 0 ? (
                <p className="app-empty">ممتاز! كل الفريق سدد اشتراك {periodLabel}.</p>
            ) : (
                <div className="app-pending-list">
                    {dueItems.map(({ boy, dueMonths, amount }) => {
                        const sentKey = `${year}:${interval}:${periodIndex}:${boy.n}`;
                        const isSent = Boolean(sentSet[sentKey]);
                        const url1 = buildPeriodWhatsAppUrl({
                            boyName: boy.name,
                            year,
                            dueMonths,
                            months,
                            fee,
                            siteUrl,
                            phone: boy.phone1,
                        });
                        const url2 = boy.phone2
                            ? buildPeriodWhatsAppUrl({
                                  boyName: boy.name,
                                  year,
                                  dueMonths,
                                  months,
                                  fee,
                                  siteUrl,
                                  phone: boy.phone2,
                              })
                            : null;

                        return (
                            <div
                                key={boy.n}
                                className={`app-pending-card${isSent ? ' is-sent' : ''}`}
                            >
                                <div className="app-pending-info">
                                    <div className="app-pending-head">
                                        {boy.avatarUrl ? (
                                            <img
                                                className="app-row-avatar"
                                                src={boy.avatarUrl}
                                                alt={boy.name}
                                                loading="lazy"
                                            />
                                        ) : (
                                            <span className="app-avatar-fallback" aria-hidden="true">
                                                {boy.name.trim().charAt(0)}
                                            </span>
                                        )}
                                        <strong>{boy.name}</strong>
                                        {isSent ? <span className="app-row-badge is-done">تم الإرسال ✓</span> : null}
                                    </div>
                                    <p className="app-pending-detail">
                                        مطلوب <strong>{money(amount)}</strong> عن {monthsPhrase(dueMonths, months)}{' '}
                                        {year}
                                    </p>
                                </div>

                                <div className="app-pending-actions">
                                    {boy.phone1 ? (
                                        <a
                                            className="app-btn-call"
                                            href={`tel:${boy.phone1}`}
                                            title={boy.phone1}
                                        >
                                            {boy.phone2 ? 'اتصال 1' : 'اتصال'}
                                        </a>
                                    ) : null}
                                    {boy.phone2 ? (
                                        <a
                                            className="app-btn-call"
                                            href={`tel:${boy.phone2}`}
                                            title={boy.phone2}
                                        >
                                            اتصال 2
                                        </a>
                                    ) : null}
                                    <a
                                        className="app-btn-whatsapp"
                                        href={url1}
                                        target="_blank"
                                        rel="noreferrer"
                                        title={boy.phone1 ?? undefined}
                                        onClick={() => markSent(boy.n)}
                                    >
                                        {url2 ? 'واتساب 1' : 'ابعت واتساب'}
                                    </a>
                                    {url2 ? (
                                        <a
                                            className="app-btn-whatsapp"
                                            href={url2}
                                            target="_blank"
                                            rel="noreferrer"
                                            title={boy.phone2 ?? undefined}
                                            onClick={() => markSent(boy.n)}
                                        >
                                            واتساب 2
                                        </a>
                                    ) : null}
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
