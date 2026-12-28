import { money } from '../utils/format';

export type AdminTab = 'payments' | 'reminders' | 'pending' | 'roster' | 'backup';

export function AdminDashboard({
    year,
    collected,
    outstanding,
    paidMonths,
    totalMonths,
    doneBoys,
    boysCount,
    pendingCount,
    remindersCount,
    activeTab,
    onTabChange,
}: {
    year: string;
    collected: number;
    outstanding: number;
    paidMonths: number;
    totalMonths: number;
    doneBoys: number;
    boysCount: number;
    pendingCount: number;
    remindersCount: number;
    activeTab: AdminTab;
    onTabChange: (tab: AdminTab) => void;
}) {
    const pct = totalMonths > 0 ? Math.round((paidMonths / totalMonths) * 100) : 0;

    return (
        <section className="app-admin" aria-label="لوحة القائد">
            <div className="app-admin-top">
                <div className="app-current-year-wrap">
                    <span className="app-current-year-badge">سنة {year}</span>
                </div>

                <div className="app-admin-tabs" role="tablist">
                    {[
                        { id: 'payments' as const, label: 'تسجيل الدفع' },
                        {
                            id: 'reminders' as const,
                            label: remindersCount > 0 ? `التنبيهات (${remindersCount})` : 'التنبيهات',
                        },
                        {
                            id: 'pending' as const,
                            label: pendingCount > 0 ? `طلبات التأكيد (${pendingCount})` : 'طلبات التأكيد',
                        },
                        { id: 'roster' as const, label: `إدارة الأسماء (${boysCount})` },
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
                </div>
                <div className="app-kpi">
                    <span>الباقي</span>
                    <strong>{money(outstanding)}</strong>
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
