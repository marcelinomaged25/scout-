import { useMemo, useState } from 'react';
import type { Boy, YearRecords } from '../types';
import {
    getDueReminderMonths,
    getNextReminderDateLabel,
    getOpenMonthsCount,
    money,
    monthsPhrase,
} from '../utils/format';
import { buildPeriodWhatsAppUrl } from '../utils/whatsapp';

export type ReminderInterval = 1 | 3;

export function RemindersPanel({
    boys,
    year,
    yearRecords,
    months,
    fee,
    interval,
    onIntervalChange,
}: {
    boys: Boy[];
    year: string;
    yearRecords: YearRecords;
    months: string[];
    fee: number;
    interval: ReminderInterval;
    onIntervalChange: (next: ReminderInterval) => void;
}) {
    const [sentSet, setSentSet] = useState<Record<string, boolean>>({});
    const [earlyPreview, setEarlyPreview] = useState(false);

    const overdueMonths = useMemo(() => getDueReminderMonths(year, interval), [year, interval]);
    const nextDateLabel = useMemo(
        () => getNextReminderDateLabel(year, interval, months),
        [year, interval, months],
    );

    const isBeforeFirstDue = overdueMonths.length === 0;
    const previewMonths = useMemo(() => {
        const openCount = getOpenMonthsCount(year);
        return Array.from({ length: openCount }, (_, i) => i);
    }, [year]);

    const activeTargetMonths = isBeforeFirstDue ? (earlyPreview ? previewMonths : []) : overdueMonths;

    const dueItems = useMemo(() => {
        if (activeTargetMonths.length === 0) return [];
        return boys
            .map((boy) => {
                const paid = yearRecords[String(boy.n)] ?? [];
                const dueMonths = activeTargetMonths.filter((m) => !paid.includes(m));
                return { boy, dueMonths, amount: dueMonths.length * fee };
            })
            .filter((item) => item.dueMonths.length > 0);
    }, [boys, yearRecords, activeTargetMonths, fee]);

    const siteUrl = typeof window !== 'undefined' ? window.location.origin : '';
    const lastDueMonthName =
        activeTargetMonths.length > 0
            ? (months[activeTargetMonths[activeTargetMonths.length - 1] ?? 0] ?? '')
            : '';
    const periodLabel = isBeforeFirstDue
        ? earlyPreview
            ? `مراجعة مبكرة (${monthsPhrase(previewMonths, months)})`
            : `سنة ${year}`
        : `حتى نهاية شهر ${lastDueMonthName} ${year}`;

    function markSent(boyNumber: number) {
        const key = `${year}:${interval}:${activeTargetMonths.length}:${boyNumber}`;
        setSentSet((prev) => ({ ...prev, [key]: true }));
    }

    return (
        <div className="app-reminders">
            <div className="app-reminders-controls">
                <div className="app-reminders-switch" role="group" aria-label="فترة التذكير">
                    <span className="app-admin-label">التذكير التراكمي:</span>
                    <button
                        type="button"
                        className={`app-pill${interval === 1 ? ' is-active' : ''}`}
                        onClick={() => onIntervalChange(1)}
                    >
                        آخر كل شهر
                    </button>
                    <button
                        type="button"
                        className={`app-pill${interval === 3 ? ' is-active' : ''}`}
                        onClick={() => onIntervalChange(3)}
                    >
                        آخر كل 3 شهور
                    </button>
                </div>

                <span className="app-history-sub">التنبيه القادم: {nextDateLabel}</span>
            </div>

            {isBeforeFirstDue && !earlyPreview ? (
                <div className="app-reminder-calm">
                    <strong>لا توجد تنبيهات متأخرة حالياً</strong>
                    <p>
                        أول تنبيه هيبدأ تلقائياً يوم <b>{nextDateLabel}</b> (آخر يوم في{' '}
                        {interval === 3 ? 'الربع' : 'الشهر'})، وهيتبعتلك كمان كشف المتأخرين على تليجرام
                        الساعة 8 مساءً بتوقيت مصر.
                    </p>
                    <button
                        type="button"
                        className="app-btn-ghost is-sm"
                        onClick={() => setEarlyPreview(true)}
                    >
                        عرض القائمة للمراجعة المبكرة
                    </button>
                </div>
            ) : (
                <>
                    <div className="app-reminder-banner">
                        <div>
                            <strong>
                                {isBeforeFirstDue
                                    ? `${periodLabel}: ${dueItems.length} فرد لم يسددوا بعد`
                                    : `متأخرات (${periodLabel}): ${dueItems.length} فرد لم يسددوا بعد`}
                            </strong>
                            <span style={{ display: 'block', marginTop: '4px' }}>
                                إجمالي المطلوب:{' '}
                                {money(dueItems.reduce((sum, item) => sum + item.amount, 0))}
                            </span>
                        </div>
                        {isBeforeFirstDue ? (
                            <button
                                type="button"
                                className="app-btn-ghost is-sm"
                                onClick={() => setEarlyPreview(false)}
                            >
                                إخفاء المراجعة المبكرة
                            </button>
                        ) : null}
                    </div>

                    {dueItems.length === 0 ? (
                        <p className="app-empty">ممتاز! كل الفريق سدد اشتراكات {periodLabel}.</p>
                    ) : (
                        <div className="app-pending-list">
                            {dueItems.map(({ boy, dueMonths, amount }) => {
                                const sentKey = `${year}:${interval}:${activeTargetMonths.length}:${boy.n}`;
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
                                                <span className="app-pending-amount">{money(amount)}</span>
                                                {isSent ? (
                                                    <span className="app-sent-tag">تم الإرسال ✓</span>
                                                ) : null}
                                            </div>
                                            <p className="app-pending-months">
                                                المطلوب: {monthsPhrase(dueMonths, months)} {year}
                                            </p>
                                            {boy.phone1 ? (
                                                <p className="app-pending-note">
                                                    تليفون: {boy.phone1}
                                                    {boy.phone2 ? ` • ${boy.phone2}` : ''}
                                                </p>
                                            ) : null}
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
                </>
            )}
        </div>
    );
}
