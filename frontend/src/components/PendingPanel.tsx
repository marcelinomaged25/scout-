import { useState } from 'react';
import type { PendingRequest } from '../types';
import { money, monthsPhrase } from '../utils/format';

type PendingRequestItem = PendingRequest & { receiptUrl?: string | null };

export function PendingPanel({
    requests,
    months,
    onApprove,
    onReject,
}: {
    requests: PendingRequestItem[];
    months: string[];
    onApprove: (req: PendingRequestItem) => Promise<void>;
    onReject: (req: PendingRequestItem) => Promise<void>;
}) {
    const [busyKey, setBusyKey] = useState<string | null>(null);

    if (requests.length === 0) {
        return <p className="app-empty">مفيش طلبات دفع بانتظار التأكيد حالياً.</p>;
    }

    return (
        <div className="app-pending-list">
            {requests.map((req) => {
                const key = `${req.year}:${req.boyNumber}:${req.months.join(',')}`;
                const isBusy = busyKey === key;
                return (
                    <div key={key} className="app-pending-card">
                        <div className="app-pending-info">
                            <div className="app-pending-head">
                                <span className="app-row-num">{req.boyNumber}</span>
                                <strong>{req.boyName}</strong>
                                <span className="app-row-badge">سنة {req.year}</span>
                            </div>
                            <p className="app-pending-detail">
                                <strong>{money(req.amount)}</strong> — عن {monthsPhrase(req.months, months)}
                            </p>
                            {req.note ? <p className="app-pending-note">مرجع / ملاحظة: {req.note}</p> : null}
                            {req.receiptUrl ? (
                                <a
                                    href={req.receiptUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="app-receipt-thumb-link"
                                >
                                    <img
                                        src={req.receiptUrl}
                                        alt="إيصال التحويل"
                                        className="app-receipt-thumb"
                                    />
                                    <span>عرض الإيصال</span>
                                </a>
                            ) : null}
                        </div>

                        <div className="app-pending-actions">
                            <button
                                type="button"
                                className="app-btn-approve"
                                disabled={isBusy}
                                onClick={async () => {
                                    setBusyKey(key);
                                    try {
                                        await onApprove(req);
                                    } finally {
                                        setBusyKey(null);
                                    }
                                }}
                            >
                                تأكيد ✓
                            </button>
                            <button
                                type="button"
                                className="app-btn-ghost is-sm is-danger"
                                disabled={isBusy}
                                onClick={async () => {
                                    setBusyKey(key);
                                    try {
                                        await onReject(req);
                                    } finally {
                                        setBusyKey(null);
                                    }
                                }}
                            >
                                رفض ×
                            </button>
                        </div>
                    </div>
                );
            })}
        </div>
    );
}
