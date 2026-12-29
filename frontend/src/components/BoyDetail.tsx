import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { api } from '../api/client';
import type { Boy, BoyYearHistory, PaymentMeta, PaymentMethod } from '../types';
import { getDueScopeCount, getOpenMonthsCount, money, monthsPhrase } from '../utils/format';
import { ReceiptModal } from './ReceiptModal';

const MAX_RECEIPT_BYTES = 2 * 1024 * 1024;

export function BoyDetail({
    boy,
    paid,
    pending,
    picked,
    meta,
    admin,
    leaderName,
    paymentMethod = 'cash',
    onPaymentMethodChange,
    year,
    fee,
    months,
    instapayUrl,
    whatsappUrl,
    whatsappUrl2,
    onToggle,
    onPickMonths,
    onSubmitPending,
    onBack,
}: {
    boy: Boy;
    paid: number[];
    pending: number[];
    picked: number[];
    meta?: Record<number, PaymentMeta>;
    admin: boolean;
    leaderName?: string;
    paymentMethod?: PaymentMethod;
    onPaymentMethodChange?: (method: PaymentMethod) => void;
    year: string;
    fee: number;
    months: string[];
    instapayUrl: string;
    whatsappUrl?: string;
    whatsappUrl2?: string;
    onToggle: (month: number) => void;
    onPickMonths?: (months: number[]) => void;
    onSubmitPending: (pickedMonths: number[], note: string, receiptDataUrl?: string) => Promise<void>;
    onBack: () => void;
}) {
    const [note, setNote] = useState('');
    const [receiptDataUrl, setReceiptDataUrl] = useState('');
    const [receiptError, setReceiptError] = useState('');
    const [busy, setBusy] = useState(false);
    const [feedback, setFeedback] = useState('');
    const [showFutureMonths, setShowFutureMonths] = useState(false);
    const [showReceiptModal, setShowReceiptModal] = useState(false);
    const [history, setHistory] = useState<BoyYearHistory[]>([]);
    const [expandedHistoryYear, setExpandedHistoryYear] = useState<string | null>(null);

    useEffect(() => {
        setShowFutureMonths(false);
        setFeedback('');
        setExpandedHistoryYear(null);
        let cancelled = false;
        api.getBoyHistory(boy.n)
            .then((res) => {
                if (!cancelled) setHistory(res.history);
            })
            .catch(() => {
                if (!cancelled) setHistory([]);
            });
        return () => {
            cancelled = true;
        };
    }, [boy.n, year]);

    const openCount = getOpenMonthsCount(year);
    const scopeCount = getDueScopeCount(openCount, paid, admin ? [] : picked, months.length);
    const left = Math.max(0, scopeCount - paid.length);
    const yearLeft = months.length - paid.length;
    const amount = picked.length * fee;

    const visibleMonthIndices =
        admin || showFutureMonths
            ? months.map((_, index) => index)
            : months
                  .map((_, index) => index)
                  .filter(
                      (index) =>
                          index < openCount ||
                          paid.includes(index) ||
                          pending.includes(index) ||
                          picked.includes(index),
                  );

    const hasHiddenFutureMonths = !admin && visibleMonthIndices.length < months.length;

    const availableMonths =
        !admin && left > 0 && onPickMonths
            ? visibleMonthIndices.filter((index) => !paid.includes(index) && !pending.includes(index))
            : [];

    function handleReceiptChange(e: ChangeEvent<HTMLInputElement>) {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        if (file.size > MAX_RECEIPT_BYTES) {
            setReceiptError('حجم الصورة كبير (الحد الأقصى 2 ميجا).');
            return;
        }
        setReceiptError('');
        const reader = new FileReader();
        reader.onload = () => {
            if (typeof reader.result === 'string') {
                setReceiptDataUrl(reader.result);
            }
        };
        reader.readAsDataURL(file);
    }

    async function handleConfirmSubmit(e: FormEvent) {
        e.preventDefault();
        if (picked.length === 0) return;
        setBusy(true);
        setFeedback('');
        setReceiptError('');
        try {
            await onSubmitPending(picked, note, receiptDataUrl || undefined);
            setNote('');
            setReceiptDataUrl('');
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
                <div className="app-detail-identity">
                    {boy.avatarUrl ? (
                        <img className="app-detail-avatar" src={boy.avatarUrl} alt={boy.name} />
                    ) : (
                        <span className="app-avatar-fallback is-lg" aria-hidden="true">
                            {boy.name.trim().charAt(0)}
                        </span>
                    )}
                    <div>
                        <span className="app-detail-kicker">سنة {year}</span>
                        <h2 className="app-detail-name">{boy.name}</h2>
                    </div>
                </div>
                <div className="app-detail-stats">
                    <div className="app-mini-stat">
                        <span>المدفوع</span>
                        <strong>
                            {paid.length} / {scopeCount}
                        </strong>
                    </div>
                    <div className={`app-mini-stat${left === 0 ? ' is-done' : ''}`}>
                        <span>الباقي</span>
                        <strong>{left === 0 ? 'مكتمل' : money(left * fee)}</strong>
                    </div>
                    {admin && paid.length > 0 ? (
                        <button
                            type="button"
                            className="app-btn-receipt"
                            onClick={() => setShowReceiptModal(true)}
                        >
                            إيصال دفع
                        </button>
                    ) : null}
                    {admin && boy.phone1 ? (
                        <a
                            className="app-btn-call"
                            href={`tel:${boy.phone1}`}
                            title={boy.phone1}
                        >
                            {boy.phone2 ? 'اتصال 1' : 'اتصال'}
                        </a>
                    ) : null}
                    {admin && boy.phone2 ? (
                        <a
                            className="app-btn-call"
                            href={`tel:${boy.phone2}`}
                            title={boy.phone2}
                        >
                            اتصال 2
                        </a>
                    ) : null}
                    {admin && left > 0 && whatsappUrl ? (
                        <a
                            className="app-btn-whatsapp"
                            href={whatsappUrl}
                            target="_blank"
                            rel="noreferrer"
                            title={boy.phone1 ?? undefined}
                        >
                            {whatsappUrl2 ? 'واتساب 1' : 'تذكير واتساب'}
                        </a>
                    ) : null}
                    {admin && left > 0 && whatsappUrl2 ? (
                        <a
                            className="app-btn-whatsapp"
                            href={whatsappUrl2}
                            target="_blank"
                            rel="noreferrer"
                            title={boy.phone2 ?? undefined}
                        >
                            واتساب 2
                        </a>
                    ) : null}
                </div>
            </div>

            {!admin && yearLeft > 0 && onPickMonths && (availableMonths.length > 1 || picked.length > 0) ? (
                <div className="app-quick-picks">
                    {availableMonths.length >= 3 ? (
                        <button
                            type="button"
                            className="app-quick-btn"
                            onClick={() => {
                                setFeedback('');
                                onPickMonths(availableMonths.slice(0, 3));
                            }}
                        >
                            اختار 3 شهور
                        </button>
                    ) : null}
                    {availableMonths.length > 1 ? (
                        <button
                            type="button"
                            className="app-quick-btn"
                            onClick={() => {
                                setFeedback('');
                                onPickMonths(availableMonths);
                            }}
                        >
                            {showFutureMonths
                                ? `اختار باقي السنة (${availableMonths.length})`
                                : `اختار المفتوح (${availableMonths.length})`}
                        </button>
                    ) : null}
                    {picked.length > 0 ? (
                        <button
                            type="button"
                            className="app-quick-btn is-clear"
                            onClick={() => {
                                setFeedback('');
                                onPickMonths([]);
                            }}
                        >
                            مسح الاختيار
                        </button>
                    ) : null}
                </div>
            ) : null}

            {admin && onPaymentMethodChange ? (
                <div className="app-method-bar" role="group" aria-label="طريقة تسجيل الدفع">
                    <span className="app-method-label">طريقة التسجيل:</span>
                    <button
                        type="button"
                        className={`app-pill is-sm${paymentMethod === 'cash' ? ' is-active' : ''}`}
                        aria-pressed={paymentMethod === 'cash'}
                        onClick={() => onPaymentMethodChange('cash')}
                    >
                        كاش في الاجتماع
                    </button>
                    <button
                        type="button"
                        className={`app-pill is-sm${paymentMethod === 'instapay' ? ' is-active' : ''}`}
                        aria-pressed={paymentMethod === 'instapay'}
                        onClick={() => onPaymentMethodChange('instapay')}
                    >
                        إنستاباي
                    </button>
                </div>
            ) : null}

            <div className="app-months" role="group" aria-label={`شهور ${boy.name}`}>
                {visibleMonthIndices.map((index) => {
                    const month = months[index] ?? '';
                    const isPaid = paid.includes(index);
                    const isPending = !isPaid && pending.includes(index);
                    const isPicked = !isPaid && !isPending && picked.includes(index);
                    const mMeta = isPaid ? meta?.[index] : undefined;
                    const methodText = mMeta?.method === 'instapay' ? 'إنستاباي' : 'كاش';
                    const metaTitle =
                        admin && mMeta
                            ? `${methodText}${mMeta.recordedBy ? ` • ${mMeta.recordedBy}` : ''}${
                                  mMeta.paidAt ? ` • ${new Date(mMeta.paidAt).toLocaleDateString('ar-EG')}` : ''
                              }`
                            : undefined;
                    return (
                        <button
                            key={month}
                            type="button"
                            className={`app-month${
                                isPaid ? ' is-paid' : isPending ? ' is-pending' : isPicked ? ' is-picked' : ''
                            }`}
                            aria-pressed={isPaid || isPicked}
                            disabled={(isPaid || isPending) && !admin}
                            title={metaTitle}
                            onClick={() => {
                                setFeedback('');
                                onToggle(index);
                            }}
                        >
                            <span className="app-month-name">{month}</span>
                            <span className="app-month-sub">
                                {isPaid
                                    ? admin && mMeta
                                        ? `✓ ${methodText}`
                                        : '✓ مدفوع'
                                    : isPending
                                      ? 'قيد المراجعة'
                                      : `${fee} ج`}
                            </span>
                        </button>
                    );
                })}
            </div>

            {!admin && (hasHiddenFutureMonths || (showFutureMonths && openCount < months.length)) ? (
                <div>
                    <button
                        type="button"
                        className="app-more-months-btn"
                        onClick={() => setShowFutureMonths((prev) => !prev)}
                    >
                        {showFutureMonths ? 'إخفاء الشهور القادمة' : '+ اختيار شهر آخر (دفع مقدّم)'}
                    </button>
                </div>
            ) : null}

            {feedback ? <p className="app-ok-note">{feedback}</p> : null}

            {admin ? (
                <p className="app-hint">اضغط على أي شهر لتسجيله مدفوع أو إلغائه — بيتحفظ فوراً.</p>
            ) : yearLeft === 0 ? (
                <div className="app-done-box">تم سداد اشتراك سنة {year} بالكامل.</div>
            ) : picked.length === 0 ? (
                <p className="app-hint">
                    {left === 0
                        ? 'تم سداد الشهور المفتوحة حتى الآن. يمكنك اختيار شهر آخر للدفع المقدّم.'
                        : pending.length > 0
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
                        <div className="app-receipt-row">
                            <label className="app-receipt-label">
                                <input
                                    type="file"
                                    accept="image/png,image/jpeg,image/webp"
                                    onChange={handleReceiptChange}
                                    hidden
                                />
                                {receiptDataUrl ? 'تغيير صورة التحويل' : 'إرفاق صورة التحويل (اختياري)'}
                            </label>
                            {receiptDataUrl ? (
                                <div className="app-receipt-preview">
                                    <img
                                        className="app-receipt-thumb"
                                        src={receiptDataUrl}
                                        alt="معاينة صورة التحويل"
                                    />
                                    <button
                                        type="button"
                                        className="app-receipt-remove"
                                        aria-label="إزالة صورة التحويل"
                                        onClick={() => {
                                            setReceiptDataUrl('');
                                            setReceiptError('');
                                        }}
                                    >
                                        ×
                                    </button>
                                </div>
                            ) : null}
                            {receiptError ? (
                                <p className="app-receipt-error" role="alert">
                                    {receiptError}
                                </p>
                            ) : null}
                        </div>
                        <button type="submit" className="app-btn-confirm" disabled={busy}>
                            {busy ? 'جاري الإرسال...' : '2. تم التحويل — ابعت للتأكيد'}
                        </button>
                    </form>
                </div>
            )}

            <div className="app-history-section" aria-label="سجل السنوات السابقة">
                <div className="app-history-title-row">
                    <h3 className="app-history-title">سجل السنوات السابقة</h3>
                    <span className="app-history-sub">يتحدّث تلقائياً مع كل سنة جديدة</span>
                </div>

                {history.length === 0 ? (
                    <p className="app-history-empty">
                        البداية من سنة 2027 — مع بداية السنة الجديدة هتتسجل اشتراكات سنة {year} هنا تلقائياً.
                    </p>
                ) : (
                    <div className="app-history-list">
                        {history.map((entry) => {
                            const isOpen = expandedHistoryYear === entry.year;
                            const isFull = entry.paidCount >= months.length;
                            return (
                                <div key={entry.year} className="app-history-card">
                                    <button
                                        type="button"
                                        className="app-history-head"
                                        aria-expanded={isOpen}
                                        onClick={() => setExpandedHistoryYear(isOpen ? null : entry.year)}
                                    >
                                        <span className="app-history-year">سنة {entry.year}</span>
                                        <span className="app-history-summary">
                                            دفع {entry.paidCount} / {months.length} شهر • {money(entry.totalPaid)}
                                        </span>
                                        <span className={`app-history-badge${isFull ? ' is-done' : ''}`}>
                                            {isOpen ? 'إخفاء' : 'التفاصيل'}
                                        </span>
                                    </button>
                                    {isOpen ? (
                                        <div className="app-history-months">
                                            {months.map((mName, idx) => {
                                                const paidInYear = entry.months.includes(idx);
                                                return (
                                                    <span
                                                        key={mName}
                                                        className={`app-history-month${paidInYear ? ' is-paid' : ''}`}
                                                    >
                                                        {mName} {paidInYear ? '✓' : '—'}
                                                    </span>
                                                );
                                            })}
                                        </div>
                                    ) : null}
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>
            {showReceiptModal ? (
                <ReceiptModal
                    boy={boy}
                    year={year}
                    paid={paid}
                    months={months}
                    fee={fee}
                    meta={meta}
                    leaderName={leaderName}
                    onClose={() => setShowReceiptModal(false)}
                />
            ) : null}
        </section>
    );
}
