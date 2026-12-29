import { useState } from 'react';
import type { Expense, ExpenseKind } from '../types';
import { money } from '../utils/format';

const EXPENSE_CATEGORIES = ['رحلات', 'أدوات', 'هدايا', 'طباعة', 'عام'] as const;
const SUPPORT_CATEGORIES = ['دعم كنيسة', 'تبرع', 'رعاية رحلة', 'أخرى'] as const;

export interface TreasuryPanelProps {
    year: string;
    collected: number;
    cashCollected: number;
    instapayCollected: number;
    expenses: Expense[];
    onAddExpense: (input: { kind: ExpenseKind; title: string; amount: number; category: string }) => Promise<void>;
    onDeleteExpense: (id: string) => Promise<void>;
}

function formatArabicDate(iso: string): string {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return iso;
    return date.toLocaleDateString('ar-EG', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
    });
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
    const [kind, setKind] = useState<ExpenseKind>('expense');
    const [title, setTitle] = useState('');
    const [amountInput, setAmountInput] = useState('');
    const [category, setCategory] = useState<string>('عام');
    const [busy, setBusy] = useState(false);
    const [deletingId, setDeletingId] = useState<string | null>(null);
    const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
    const [okNote, setOkNote] = useState('');
    const [errNote, setErrNote] = useState('');

    const totalExpenses = expenses
        .filter((e) => e.kind !== 'support')
        .reduce((sum, e) => sum + e.amount, 0);
    const totalSupport = expenses
        .filter((e) => e.kind === 'support')
        .reduce((sum, e) => sum + e.amount, 0);
    const netBalance = collected + totalSupport - totalExpenses;
    const isPositive = netBalance >= 0;

    const categories = kind === 'support' ? SUPPORT_CATEGORIES : EXPENSE_CATEGORIES;

    function handleKindSwitch(nextKind: ExpenseKind) {
        setKind(nextKind);
        setCategory(nextKind === 'support' ? 'تبرع' : 'عام');
        setOkNote('');
        setErrNote('');
    }

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault();
        setOkNote('');
        setErrNote('');

        const cleanTitle = title.trim();
        const amount = Math.round(Number(amountInput));

        if (!cleanTitle) {
            setErrNote(kind === 'support' ? 'اكتب مصدر أو بيان الدعم.' : 'اكتب بيان المصروف الأول.');
            return;
        }
        if (!Number.isFinite(amount) || amount < 1) {
            setErrNote('اكتب مبلغ صحيح أكبر من 0.');
            return;
        }

        setBusy(true);
        try {
            await onAddExpense({ kind, title: cleanTitle, amount, category });
            setTitle('');
            setAmountInput('');
            setCategory(kind === 'support' ? 'تبرع' : 'عام');
            setOkNote(
                kind === 'support'
                    ? `تم تسجيل دعم "${cleanTitle}" (+${money(amount)}) في الخزنة.`
                    : `تم تسجيل مصروف "${cleanTitle}" (-${money(amount)}) بنجاح.`,
            );
        } catch (err) {
            setErrNote(err instanceof Error ? err.message : 'تعذر تسجيل الحركة في الخزنة.');
        } finally {
            setBusy(false);
        }
    }

    async function handleDelete(id: string) {
        setOkNote('');
        setErrNote('');
        setDeletingId(id);
        try {
            await onDeleteExpense(id);
            setConfirmDeleteId(null);
            setOkNote('تم حذف الحركة من سجل الخزنة.');
        } catch (err) {
            setErrNote(err instanceof Error ? err.message : 'تعذر الحذف.');
        } finally {
            setDeletingId(null);
        }
    }

    return (
        <section className="app-treasury" aria-label="خزنة فريق أشبال">
            <div className="app-panel-head">
                <div>
                    <h2 className="app-panel-title">خزنة الفريق ({year})</h2>
                    <p className="app-panel-sub">
                        متابعة الاشتراكات والدعم والمصروفات والرصيد الصافي في الخزنة
                    </p>
                </div>
            </div>

            <div className="app-treasury-kpis">
                <div className="app-kpi app-treasury-kpi">
                    <span>اشتراكات محصّلة ({year})</span>
                    <strong>{money(collected)}</strong>
                    <small className="app-treasury-kpi-sub">
                        كاش: {money(cashCollected)} • إنستاباي: {money(instapayCollected)}
                    </small>
                </div>

                <div className="app-kpi app-treasury-kpi">
                    <span>الدعم والتبرعات</span>
                    <strong className="app-treasury-support-val">+{money(totalSupport)}</strong>
                    <small className="app-treasury-kpi-sub">غير الاشتراكات الشهرية</small>
                </div>

                <div className="app-kpi app-treasury-kpi">
                    <span>إجمالي المصروفات</span>
                    <strong className="app-treasury-expense-val">-{money(totalExpenses)}</strong>
                    <small className="app-treasury-kpi-sub">
                        {expenses.filter((e) => e.kind !== 'support').length} بند مصروف
                    </small>
                </div>

                <div
                    className={`app-kpi app-treasury-kpi${isPositive ? ' is-positive' : ' is-negative'}`}
                >
                    <span>الرصيد الصافي في الخزنة</span>
                    <strong>{money(netBalance)}</strong>
                    <small className="app-treasury-kpi-sub">
                        الاشتراكات + الدعم − المصروفات
                    </small>
                </div>
            </div>

            <form className="app-treasury-form" onSubmit={handleSubmit}>
                <div className="app-treasury-kind-bar" role="group" aria-label="نوع الحركة">
                    <button
                        type="button"
                        className={`app-pill${kind === 'expense' ? ' is-active' : ''}`}
                        aria-pressed={kind === 'expense'}
                        onClick={() => handleKindSwitch('expense')}
                    >
                        − تسجيل مصروف
                    </button>
                    <button
                        type="button"
                        className={`app-pill is-support-tab${kind === 'support' ? ' is-active' : ''}`}
                        aria-pressed={kind === 'support'}
                        onClick={() => handleKindSwitch('support')}
                    >
                        + تسجيل دعم / تبرع
                    </button>
                </div>

                <div className="app-treasury-inputs">
                    <input
                        className="app-input"
                        type="text"
                        maxLength={120}
                        placeholder={
                            kind === 'support'
                                ? 'مصدر الدعم أو الوصف (مثلاً: دعم الكنيسة أو تبرع ولي أمر)'
                                : 'بيان المصروف، مثلاً: أدوات كشافة أو رحلة'
                        }
                        aria-label={kind === 'support' ? 'مصدر الدعم' : 'بيان المصروف'}
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        disabled={busy}
                    />
                    <input
                        className="app-input"
                        type="number"
                        min={1}
                        step={1}
                        inputMode="numeric"
                        placeholder="المبلغ بالجنيه"
                        aria-label="المبلغ بالجنيه"
                        value={amountInput}
                        onChange={(e) => setAmountInput(e.target.value)}
                        disabled={busy}
                    />
                    <button
                        type="submit"
                        className={kind === 'support' ? 'app-btn-support' : 'app-btn-primary'}
                        disabled={busy}
                    >
                        {busy ? 'جاري التسجيل...' : kind === 'support' ? 'تسجيل دعم' : 'تسجيل مصروف'}
                    </button>
                </div>

                <div className="app-treasury-cats" role="group" aria-label="التصنيف">
                    <span className="app-treasury-cats-label">التصنيف:</span>
                    {categories.map((cat) => (
                        <button
                            key={cat}
                            type="button"
                            className={`app-pill is-sm${category === cat ? ' is-active' : ''}`}
                            aria-pressed={category === cat}
                            onClick={() => setCategory(cat)}
                            disabled={busy}
                        >
                            {cat}
                        </button>
                    ))}
                </div>

                {okNote ? <p className="app-ok-note">{okNote}</p> : null}
                {errNote ? (
                    <p className="app-warn-note" role="alert">
                        {errNote}
                    </p>
                ) : null}
            </form>

            <div className="app-treasury-list-wrap">
                <h3 className="app-treasury-section-title">سجل حركات الخزنة ({expenses.length})</h3>
                {expenses.length === 0 ? (
                    <p className="app-empty">لا توجد مصروفات أو مبالغ دعم مسجلة لسنة {year} حتى الآن.</p>
                ) : (
                    <div className="app-treasury-list">
                        {expenses.map((item) => {
                            const isSupport = item.kind === 'support';
                            const isConfirming = confirmDeleteId === item.id;
                            const isDeleting = deletingId === item.id;
                            return (
                                <div key={item.id} className="app-treasury-row">
                                    <div className="app-treasury-row-info">
                                        <div className="app-treasury-row-head">
                                            <strong className="app-treasury-row-title">{item.title}</strong>
                                            <span
                                                className={`app-treasury-cat${isSupport ? ' is-support' : ''}`}
                                            >
                                                {isSupport ? `دعم • ${item.category}` : item.category}
                                            </span>
                                        </div>
                                        <div className="app-treasury-row-meta">
                                            <span>{formatArabicDate(item.spentAt)}</span>
                                            {item.spentBy ? <span> • بواسطة: {item.spentBy}</span> : null}
                                        </div>
                                    </div>

                                    <div className="app-treasury-row-side">
                                        <strong
                                            className={`app-treasury-amount${isSupport ? ' is-support' : ''}`}
                                        >
                                            {isSupport ? `+ ${money(item.amount)}` : `- ${money(item.amount)}`}
                                        </strong>

                                        {isConfirming ? (
                                            <div className="app-treasury-confirm">
                                                <button
                                                    type="button"
                                                    className="app-btn-danger is-sm"
                                                    disabled={isDeleting}
                                                    onClick={() => handleDelete(item.id)}
                                                >
                                                    {isDeleting ? 'جاري الحذف...' : 'تأكيد'}
                                                </button>
                                                <button
                                                    type="button"
                                                    className="app-btn-ghost is-sm"
                                                    disabled={isDeleting}
                                                    onClick={() => setConfirmDeleteId(null)}
                                                >
                                                    إلغاء
                                                </button>
                                            </div>
                                        ) : (
                                            <button
                                                type="button"
                                                className="app-btn-ghost is-sm is-danger"
                                                onClick={() => setConfirmDeleteId(item.id)}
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
        </section>
    );
}
