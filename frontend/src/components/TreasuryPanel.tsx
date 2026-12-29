import { useState } from 'react';
import type { Expense } from '../types';
import { money } from '../utils/format';

const EXPENSE_CATEGORIES = ['رحلات', 'أدوات', 'هدايا', 'طباعة', 'عام'] as const;

export interface TreasuryPanelProps {
    year: string;
    collected: number;
    cashCollected: number;
    instapayCollected: number;
    expenses: Expense[];
    onAddExpense: (input: { title: string; amount: number; category: string }) => Promise<void>;
    onDeleteExpense: (id: string) => Promise<void>;
}

function formatArabicDate(iso: string): string {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return iso;
    return date.toLocaleDateString('ar-EG');
}

export function TreasuryPanel({
    year,
    collected,
    cashCollected,
    instapayCollected,
    expenses,
    onAddExpense,
    onDeleteExpense,
}: TreasuryPanelProps) {
    const [title, setTitle] = useState('');
    const [amountText, setAmountText] = useState('');
    const [category, setCategory] = useState<string>('عام');
    const [submitting, setSubmitting] = useState(false);
    const [busyDeleteId, setBusyDeleteId] = useState<string | null>(null);
    const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
    const [okNote, setOkNote] = useState('');
    const [errorNote, setErrorNote] = useState('');

    const totalExpenses = expenses.reduce((sum, item) => sum + item.amount, 0);
    const netBalance = collected - totalExpenses;

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault();
        setOkNote('');
        setErrorNote('');

        const cleanTitle = title.trim();
        const parsedAmount = Number(amountText);

        if (!cleanTitle) {
            setErrorNote('اكتب بيان المصروف الأول.');
            return;
        }
        if (!Number.isFinite(parsedAmount) || parsedAmount < 1) {
            setErrorNote('اكتب مبلغ صحيح أكبر من أو يساوي 1 جنيه.');
            return;
        }

        setSubmitting(true);
        try {
            await onAddExpense({
                title: cleanTitle,
                amount: Math.round(parsedAmount),
                category,
            });
            setTitle('');
            setAmountText('');
            setCategory('عام');
            setOkNote('تم تسجيل المصروف في الخزنة بنجاح.');
        } catch (err) {
            setErrorNote(err instanceof Error ? err.message : 'تعذر تسجيل المصروف.');
        } finally {
            setSubmitting(false);
        }
    }

    async function handleDelete(id: string) {
        setOkNote('');
        setErrorNote('');
        setBusyDeleteId(id);
        try {
            await onDeleteExpense(id);
            setConfirmDeleteId(null);
            setOkNote('تم حذف المصروف من الخزنة.');
        } catch (err) {
            setErrorNote(err instanceof Error ? err.message : 'تعذر حذف المصروف.');
        } finally {
            setBusyDeleteId(null);
        }
    }

    return (
        <div className="app-treasury">
            <div className="app-panel-head">
                <div>
                    <h2 className="app-panel-title">خزنة فريق أشبال ({year})</h2>
                    <p className="app-panel-sub">
                        متابعة المحصّل من الاشتراكات والمصروفات والرصيد الصافي المتاح في الخزنة.
                    </p>
                </div>
            </div>

            <div className="app-treasury-kpis">
                <div className="app-kpi app-treasury-kpi">
                    <span>إجمالي المحصّل ({year})</span>
                    <strong>{money(collected)}</strong>
                    <small className="app-treasury-kpi-sub">
                        كاش: {money(cashCollected)} • إنستاباي: {money(instapayCollected)}
                    </small>
                </div>

                <div className="app-kpi app-treasury-kpi">
                    <span>إجمالي المصروفات</span>
                    <strong className="app-treasury-expense-val">{money(totalExpenses)}</strong>
                    <small className="app-treasury-kpi-sub">عدد البنود المسجّلة: {expenses.length}</small>
                </div>

                <div
                    className={`app-kpi app-treasury-kpi ${
                        netBalance >= 0 ? 'is-positive' : 'is-negative'
                    }`}
                >
                    <span>الرصيد الصافي في الخزنة</span>
                    <strong>{money(netBalance)}</strong>
                    <small className="app-treasury-kpi-sub">
                        {netBalance >= 0 ? 'الرصيد متزن وموجب ✓' : 'تنبيه: المصروفات أعلى من المحصّل'}
                    </small>
                </div>
            </div>

            <form className="app-treasury-form" onSubmit={handleSubmit}>
                <div className="app-treasury-form-head">
                    <h3 className="app-treasury-section-title">تسجيل مصروف جديد</h3>
                </div>

                <div className="app-inline-form app-treasury-inputs">
                    <input
                        type="text"
                        className="app-input"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder="بيان المصروف، مثلاً: أدوات كشافة أو رحلة"
                        maxLength={120}
                        disabled={submitting}
                        aria-label="بيان المصروف"
                    />
                    <input
                        type="number"
                        className="app-input app-input-sm"
                        value={amountText}
                        onChange={(e) => setAmountText(e.target.value)}
                        placeholder="المبلغ بالجنيه"
                        min={1}
                        step={1}
                        inputMode="numeric"
                        disabled={submitting}
                        aria-label="المبلغ بالجنيه"
                    />
                    <button type="submit" className="app-btn-primary" disabled={submitting}>
                        {submitting ? 'جارٍ التسجيل...' : 'تسجيل مصروف'}
                    </button>
                </div>

                <div className="app-treasury-cats" role="group" aria-label="تصنيف المصروف">
                    <span className="app-treasury-cats-label">التصنيف:</span>
                    {EXPENSE_CATEGORIES.map((cat) => (
                        <button
                            key={cat}
                            type="button"
                            className={`app-pill${category === cat ? ' is-active' : ''}`}
                            disabled={submitting}
                            onClick={() => setCategory(cat)}
                        >
                            {cat}
                        </button>
                    ))}
                </div>

                {okNote ? <p className="app-ok-note">{okNote}</p> : null}
                {errorNote ? <p className="app-warn-note">{errorNote}</p> : null}
            </form>

            <div className="app-treasury-list-wrap">
                <h3 className="app-treasury-section-title">سجل المصروفات ({expenses.length})</h3>

                {expenses.length === 0 ? (
                    <p className="app-empty">مفيش مصروفات مسجّلة لسنة {year} حتى الآن.</p>
                ) : (
                    <div className="app-treasury-list">
                        {expenses.map((expense) => {
                            const isBusy = busyDeleteId === expense.id;
                            const isConfirming = confirmDeleteId === expense.id;
                            return (
                                <div key={expense.id} className="app-treasury-row">
                                    <div className="app-treasury-row-info">
                                        <div className="app-treasury-row-head">
                                            <strong className="app-treasury-row-title">
                                                {expense.title}
                                            </strong>
                                            <span className="app-treasury-cat">{expense.category}</span>
                                        </div>
                                        <div className="app-treasury-row-meta">
                                            <span>{formatArabicDate(expense.spentAt)}</span>
                                            {expense.spentBy ? (
                                                <span>• بواسطة: {expense.spentBy}</span>
                                            ) : null}
                                        </div>
                                    </div>

                                    <div className="app-treasury-row-side">
                                        <strong className="app-treasury-amount">
                                            - {money(expense.amount)}
                                        </strong>

                                        {isConfirming ? (
                                            <div className="app-treasury-confirm">
                                                <button
                                                    type="button"
                                                    className="app-btn-danger"
                                                    disabled={isBusy}
                                                    onClick={() => handleDelete(expense.id)}
                                                >
                                                    {isBusy ? 'جارٍ الحذف...' : 'تأكيد الحذف'}
                                                </button>
                                                <button
                                                    type="button"
                                                    className="app-btn-ghost"
                                                    disabled={isBusy}
                                                    onClick={() => setConfirmDeleteId(null)}
                                                >
                                                    إلغاء
                                                </button>
                                            </div>
                                        ) : (
                                            <button
                                                type="button"
                                                className="app-btn-danger"
                                                disabled={isBusy}
                                                onClick={() => setConfirmDeleteId(expense.id)}
                                            >
                                                حذف
                                            </button>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>
        </div>
    );
}
