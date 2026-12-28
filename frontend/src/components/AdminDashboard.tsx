import { useState } from 'react';
import { money } from '../utils/format';

export type AdminTab = 'payments' | 'reminders' | 'pending' | 'roster' | 'backup';

export function AdminDashboard({
    year,
    years,
    onYearChange,
    onAddYear,
    onDeleteYear,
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
    years: string[];
    onYearChange: (year: string) => void;
    onAddYear: (year: number) => Promise<void>;
    onDeleteYear: (year: string) => Promise<void>;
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
    const [addingYear, setAddingYear] = useState(false);
    const [newYearInput, setNewYearInput] = useState('');
    const [confirmDeleteYear, setConfirmDeleteYear] = useState<string | null>(null);
    const [yearNote, setYearNote] = useState('');
    const [busy, setBusy] = useState(false);

    const pct = totalMonths > 0 ? Math.round((paidMonths / totalMonths) * 100) : 0;

    function openAddYear() {
        const maxY = years.length ? Math.max(...years.map(Number)) : 2026;
        setNewYearInput(String(Math.max(2027, maxY + 1)));
        setAddingYear(true);
        setConfirmDeleteYear(null);
        setYearNote('');
    }

    async function handleAddYearSubmit(e: React.FormEvent) {
        e.preventDefault();
        const num = Number(newYearInput);
        if (!Number.isInteger(num) || num < 2027 || num > 2100) {
            setYearNote('اكتب سنة صحيحة بداية من 2027.');
            return;
        }
        setBusy(true);
        setYearNote('');
        try {
            await onAddYear(num);
            setAddingYear(false);
        } catch (err) {
            setYearNote(err instanceof Error ? err.message : 'تعذر إضافة السنة.');
        } finally {
            setBusy(false);
        }
    }

    async function handleDeleteYearConfirm(target: string) {
        setBusy(true);
        setYearNote('');
        try {
            await onDeleteYear(target);
            setConfirmDeleteYear(null);
        } catch (err) {
            setYearNote(err instanceof Error ? err.message : 'تعذر مسح السنة.');
        } finally {
            setBusy(false);
        }
    }

    return (
        <section className="app-admin" aria-label="لوحة القائد">
            <div className="app-admin-top">
                <div className="app-years-bar">
                    <span className="app-admin-label">السنين:</span>
                    {years.map((y) => (
                        <div key={y} className={`app-year-chip${y === year ? ' is-active' : ''}`}>
                            <button
                                type="button"
                                className="app-year-select"
                                onClick={() => onYearChange(y)}
                            >
                                {y}
                            </button>
                            {years.length > 1 ? (
                                <button
                                    type="button"
                                    className="app-year-del"
                                    aria-label={`مسح سنة ${y}`}
                                    title={`مسح سنة ${y}`}
                                    onClick={() => {
                                        setConfirmDeleteYear(y);
                                        setAddingYear(false);
                                        setYearNote('');
                                    }}
                                >
                                    ×
                                </button>
                            ) : null}
                        </div>
                    ))}
                    <button type="button" className="app-year-add" onClick={openAddYear}>
                        + سنة
                    </button>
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

            {addingYear ? (
                <form className="app-year-action" onSubmit={handleAddYearSubmit}>
                    <input
                        className="app-input-sm"
                        type="number"
                        min={2027}
                        max={2100}
                        value={newYearInput}
                        onChange={(e) => setNewYearInput(e.target.value)}
                        aria-label="السنة الجديدة"
                    />
                    <button type="submit" className="app-btn-primary is-sm" disabled={busy}>
                        إضافة
                    </button>
                    <button
                        type="button"
                        className="app-btn-ghost is-sm"
                        onClick={() => setAddingYear(false)}
                    >
                        إلغاء
                    </button>
                </form>
            ) : null}

            {confirmDeleteYear ? (
                <div className="app-year-action is-warn">
                    <span>مسح سنة {confirmDeleteYear} وكل سجلات الدفع بتاعتها؟</span>
                    <button
                        type="button"
                        className="app-btn-danger is-sm"
                        disabled={busy}
                        onClick={() => handleDeleteYearConfirm(confirmDeleteYear)}
                    >
                        تأكيد المسح
                    </button>
                    <button
                        type="button"
                        className="app-btn-ghost is-sm"
                        onClick={() => setConfirmDeleteYear(null)}
                    >
                        إلغاء
                    </button>
                </div>
            ) : null}

            {yearNote ? <p className="app-warn-note">{yearNote}</p> : null}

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
