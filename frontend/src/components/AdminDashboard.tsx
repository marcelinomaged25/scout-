import { useState } from 'react';
import { money } from '../utils/format';

export type AdminTab = 'payments' | 'reminders' | 'pending' | 'treasury' | 'backup';

export function AdminDashboard({
    year,
    leaderName,
    collected,
    cashCollected,
    instapayCollected,
    totalSupport,
    totalExpenses,
    outstanding,
    paidMonths,
    totalMonths,
    doneBoys,
    boysCount,
    pendingCount,
    activeTab,
    onTabChange,
    onCopyMonthlySummary,
    onBackToHub,
}: {
    year: string;
    leaderName: string;
    collected: number;
    cashCollected: number;
    instapayCollected: number;
    totalSupport: number;
    totalExpenses: number;
    outstanding: number;
    paidMonths: number;
    totalMonths: number;
    doneBoys: number;
    boysCount: number;
    pendingCount: number;
    activeTab: AdminTab;
    onTabChange: (tab: AdminTab) => void;
    onCopyMonthlySummary: () => Promise<void>;
    onBackToHub: () => void;
}) {
    const [copied, setCopied] = useState(false);
    const pct = totalMonths > 0 ? Math.round((paidMonths / totalMonths) * 100) : 0;
    const netBalance = collected + totalSupport - totalExpenses;
    const hasTreasuryActivity = totalExpenses > 0 || totalSupport > 0;

    async function handleCopy() {
        try {
            await onCopyMonthlySummary();
            setCopied(true);
            window.setTimeout(() => setCopied(false), 2400);
        } catch {
            // ignore clipboard failure
        }
    }

    return (
        <section className="app-admin" aria-label="الاشتراكات والخزنة">
            <div className="app-admin-top">
                <div className="app-current-year-wrap">
                    <button
                        type="button"
                        className="app-back-btn is-always"
                        onClick={onBackToHub}
                    >
                        → الأقسام الرئيسية
                    </button>
                    <span className="app-current-year-badge">سنة {year}</span>
                    <span className="app-leader-chip">مرحباً، {leaderName}</span>
                    <button type="button" className="app-summary-btn" onClick={handleCopy}>
                        {copied ? 'تم نسخ الملخص ✓' : 'نسخ ملخص الشهر'}
                    </button>
                </div>

                <div className="app-admin-tabs" role="tablist">
                    {[
                        { id: 'payments' as const, label: 'تسجيل الدفع' },
                        {
                            id: 'pending' as const,
                            label: pendingCount > 0 ? `طلبات التأكيد (${pendingCount})` : 'طلبات التأكيد',
                        },
                        { id: 'treasury' as const, label: 'الخزنة' },
                        { id: 'backup' as const, label: 'نسخة احتياطية' },
                    ].map((t) => (
                        <button
                            key={t.id}
                            type="button"
                            role="tab"
                            aria-selected={activeTab === t.id}
                            className={`app-pill${activeTab === t.id ? ' is-active' : ''}`}
                            onClick={() => onTabChange(t.id)}
                        >
                            {t.label}
                        </button>
                    ))}
                </div>
            </div>

            <div className="app-admin-stats">
                <div className="app-kpi">
                    <span>المحصّل ({year})</span>
                    <strong>{money(collected)}</strong>
                    <small className="app-kpi-sub">
                        كاش: {money(cashCollected)} • إنستاباي: {money(instapayCollected)}
                    </small>
                </div>
                <div className="app-kpi">
                    <span>{hasTreasuryActivity ? 'صافي الخزنة' : 'الباقي'}</span>
                    <strong>{money(hasTreasuryActivity ? netBalance : outstanding)}</strong>
                    {hasTreasuryActivity ? (
                        <small className="app-kpi-sub">
                            {totalSupport > 0 ? `دعم: +${money(totalSupport)} • ` : ''}
                            مصروفات: {money(totalExpenses)}
                        </small>
                    ) : null}
                </div>
                <div className="app-kpi">
                    <span>أكملوا السنة</span>
                    <strong>
                        {doneBoys} / {boysCount}
                    </strong>
                </div>
                <div className="app-kpi is-progress">
                    <div className="app-progress-head">
                        <span>نسبة التحصيل ({paidMonths}/{totalMonths})</span>
                        <strong>{pct}%</strong>
                    </div>
                    <div className="app-progress-track">
                        <div className="app-progress-fill" style={{ width: `${pct}%` }} />
                    </div>
                </div>
            </div>
        </section>
    );
}
