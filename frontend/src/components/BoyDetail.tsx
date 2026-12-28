import type { Boy } from '../types';
import { money, monthsPhrase } from '../utils/format';

export function BoyDetail({
    boy,
    paid,
    picked,
    admin,
    year,
    fee,
    months,
    instapayUrl,
    onToggle,
    onBack,
}: {
    boy: Boy;
    paid: number[];
    picked: number[];
    admin: boolean;
    year: string;
    fee: number;
    months: string[];
    instapayUrl: string;
    onToggle: (month: number) => void;
    onBack: () => void;
}) {
    const left = months.length - paid.length;
    const amount = picked.length * fee;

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
                    const isPicked = picked.includes(index);
                    return (
                        <button
                            key={month}
                            type="button"
                            className={`app-month${isPaid ? ' is-paid' : isPicked ? ' is-picked' : ''}`}
                            aria-pressed={isPaid || isPicked}
                            disabled={isPaid && !admin}
                            onClick={() => onToggle(index)}
                        >
                            <span className="app-month-name">{month}</span>
                            <span className="app-month-sub">
                                {isPaid ? '✓ مدفوع' : isPicked ? `${fee} ج` : `${fee} ج`}
                            </span>
                        </button>
                    );
                })}
            </div>

            {admin ? (
                <p className="app-hint">اضغط على أي شهر لتسجيله مدفوع أو إلغائه — بيتحفظ فوراً.</p>
            ) : left === 0 ? (
                <div className="app-done-box">تم سداد اشتراك سنة {year} بالكامل.</div>
            ) : picked.length === 0 ? (
                <p className="app-hint">اختر الشهور اللي هتدفعها عشان يظهرلك زرار التحويل بالمبلغ.</p>
            ) : (
                <div className="app-pay-bar">
                    <div className="app-pay-info">
                        <strong>{money(amount)}</strong>
                        <span>
                            عن {monthsPhrase(picked, months)} {year}
                        </span>
                    </div>
                    <a className="app-pay-btn" href={instapayUrl} target="_blank" rel="noreferrer">
                        حوّل {money(amount)} عبر إنستاباي
                    </a>
                </div>
            )}
        </section>
    );
}
