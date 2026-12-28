import { useState } from 'react';
import type { Boy } from '../types';
import { money, monthsPhrase } from '../utils/format';

export function BoyDetail({
    boy,
    paid,
    pending,
    picked,
    admin,
    year,
    fee,
    months,
    instapayUrl,
    onToggle,
    onSubmitPending,
    onBack,
}: {
    boy: Boy;
    paid: number[];
    pending: number[];
    picked: number[];
    admin: boolean;
    year: string;
    fee: number;
    months: string[];
    instapayUrl: string;
    onToggle: (month: number) => void;
    onSubmitPending: (pickedMonths: number[], note: string) => Promise<void>;
    onBack: () => void;
}) {
    const [note, setNote] = useState('');
    const [busy, setBusy] = useState(false);
    const [feedback, setFeedback] = useState('');

    const left = months.length - paid.length;
    const amount = picked.length * fee;

    async function handleConfirmSubmit(e: React.FormEvent) {
        e.preventDefault();
        if (picked.length === 0) return;
        setBusy(true);
        setFeedback('');
        try {
            await onSubmitPending(picked, note);
            setNote('');
            setFeedback('تم إرسال طلب التأكيد للقائد — هيتعلم مدفوع بعد المراجعة.');
        } catch (err) {
            setFeedback(err instanceof Error ? err.message : 'حصل خطأ أثناء الإرسال.');
        } finally {
            setBusy(false);
        }
    }

    return (
        <section className="app-detail-panel" aria-label={`تفاصيل ${boy.name}`}>
            <button type="button" className="app-back-btn" onClick={onBack}>
                → القائمة
            </button>

            <div className="app-detail-head">
                <div>
                    <span className="app-detail-kicker">
                        شبل رقم {boy.n} • سنة {year}
                    </span>
                    <h2 className="app-detail-name">{boy.name}</h2>
                </div>
                <div className="app-detail-stats">
                    <div className="app-mini-stat">
                        <span>المدفوع</span>
                        <strong>
                            {paid.length} / {months.length}
                        </strong>
                    </div>
                    <div className={`app-mini-stat${left === 0 ? ' is-done' : ''}`}>
                        <span>الباقي</span>
                        <strong>{left === 0 ? 'مكتمل' : money(left * fee)}</strong>
                    </div>
                </div>
            </div>

            <div className="app-months" role="group" aria-label={`شهور ${boy.name}`}>
                {months.map((month, index) => {
                    const isPaid = paid.includes(index);
                    const isPending = !isPaid && pending.includes(index);
                    const isPicked = !isPaid && !isPending && picked.includes(index);
                    return (
                        <button
                            key={month}
                            type="button"
                            className={`app-month${
                                isPaid ? ' is-paid' : isPending ? ' is-pending' : isPicked ? ' is-picked' : ''
                            }`}
                            aria-pressed={isPaid || isPicked}
                            disabled={(isPaid || isPending) && !admin}
                            onClick={() => {
                                setFeedback('');
                                onToggle(index);
                            }}
                        >
                            <span className="app-month-name">{month}</span>
                            <span className="app-month-sub">
                                {isPaid ? '✓ مدفوع' : isPending ? 'قيد المراجعة' : `${fee} ج`}
                            </span>
                        </button>
                    );
                })}
            </div>

            {feedback ? <p className="app-ok-note">{feedback}</p> : null}

            {admin ? (
                <p className="app-hint">اضغط على أي شهر لتسجيله مدفوع أو إلغائه — بيتحفظ فوراً.</p>
            ) : left === 0 ? (
                <div className="app-done-box">تم سداد اشتراك سنة {year} بالكامل.</div>
            ) : picked.length === 0 ? (
                <p className="app-hint">
                    {pending.length > 0
                        ? 'الشهور اللي عليها «قيد المراجعة» بانتظار تأكيد القائد.'
                        : 'اختر الشهور اللي هتدفعها عشان يظهرلك زرار التحويل بالمبلغ.'}
                </p>
            ) : (
                <div className="app-pay-bar">
                    <div className="app-pay-top">
                        <div className="app-pay-info">
                            <strong>{money(amount)}</strong>
                            <span>
                                عن {monthsPhrase(picked, months)} {year}
                            </span>
                        </div>
                        <a className="app-pay-btn" href={instapayUrl} target="_blank" rel="noreferrer">
                            1. حوّل {money(amount)} عبر إنستاباي
                        </a>
                    </div>

                    <form className="app-confirm-row" onSubmit={handleConfirmSubmit}>
                        <input
                            className="app-input"
                            type="text"
                            maxLength={120}
                            placeholder="رقم مرجع التحويل أو اسمك (اختياري)"
                            aria-label="رقم مرجع التحويل أو اسمك"
                            value={note}
                            onChange={(e) => setNote(e.target.value)}
                        />
                        <button type="submit" className="app-btn-confirm" disabled={busy}>
                            {busy ? 'جاري الإرسال...' : '2. تم التحويل — ابعت للتأكيد'}
                        </button>
                    </form>
                </div>
            )}
        </section>
    );
}
