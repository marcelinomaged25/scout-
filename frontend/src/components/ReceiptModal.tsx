import { useEffect, useMemo } from 'react';
import type { Boy, PaymentMeta } from '../types';
import { money } from '../utils/format';
import { buildWhatsAppReceiptUrl, downloadReceiptPng } from '../utils/receipt';

export interface ReceiptModalProps {
    boy: Boy;
    year: string;
    paid: number[];
    months: string[];
    fee: number;
    meta?: Record<number, PaymentMeta>;
    leaderName?: string;
    onClose: () => void;
}

function getInitials(name: string): string {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return 'ف';
    if (parts.length === 1) return parts[0].slice(0, 1);
    return `${parts[0].slice(0, 1)}${parts[1].slice(0, 1)}`;
}

function formatArabicDate(isoOrDate?: string): string {
    const date = isoOrDate ? new Date(isoOrDate) : new Date();
    const valid = Number.isNaN(date.getTime()) ? new Date() : date;
    return new Intl.DateTimeFormat('ar-EG', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
    }).format(valid);
}

export function ReceiptModal({
    boy,
    year,
    paid,
    months,
    fee,
    meta,
    leaderName,
    onClose,
}: ReceiptModalProps) {
    useEffect(() => {
        function onKey(event: KeyboardEvent) {
            if (event.key === 'Escape') onClose();
        }
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [onClose]);

    const sortedPaid = useMemo(
        () => Array.from(new Set(paid)).sort((a, b) => a - b),
        [paid],
    );

    const total = sortedPaid.length * fee;

    const { methodLabel, dateLabel, resolvedLeader } = useMemo(() => {
        let hasCash = false;
        let hasInstapay = false;
        let latestPaidAt = '';
        let latestRecorder = '';

        for (const monthIdx of sortedPaid) {
            const entry = meta?.[monthIdx];
            if (!entry) continue;
            if (entry.method === 'instapay') {
                hasInstapay = true;
            } else {
                hasCash = true;
            }
            if (entry.paidAt && (!latestPaidAt || entry.paidAt > latestPaidAt)) {
                latestPaidAt = entry.paidAt;
                if (entry.recordedBy) {
                    latestRecorder = entry.recordedBy;
                }
            } else if (!latestRecorder && entry.recordedBy) {
                latestRecorder = entry.recordedBy;
            }
        }

        let computedMethod = 'كاش';
        if (hasCash && hasInstapay) {
            computedMethod = 'كاش + إنستاباي';
        } else if (hasInstapay) {
            computedMethod = 'إنستاباي';
        }

        return {
            methodLabel: computedMethod,
            dateLabel: formatArabicDate(latestPaidAt || undefined),
            resolvedLeader: leaderName?.trim() || latestRecorder || undefined,
        };
    }, [sortedPaid, meta, leaderName]);

    const phone1 = boy.phone1?.trim() || null;
    const phone2 = boy.phone2?.trim() || null;

    function handleDownloadPng() {
        downloadReceiptPng({
            boyName: boy.name,
            year,
            paidMonths: sortedPaid,
            months,
            fee,
            methodLabel,
            leaderName: resolvedLeader,
            dateLabel,
        });
    }

    const whatsappUrl1 = buildWhatsAppReceiptUrl({
        boyName: boy.name,
        year,
        paidMonths: sortedPaid,
        months,
        fee,
        methodLabel,
        leaderName: resolvedLeader,
        phone: phone1 ?? phone2,
    });

    const whatsappUrl2 = phone2
        ? buildWhatsAppReceiptUrl({
              boyName: boy.name,
              year,
              paidMonths: sortedPaid,
              months,
              fee,
              methodLabel,
              leaderName: resolvedLeader,
              phone: phone2,
          })
        : null;

    const whatsappShareUrl = buildWhatsAppReceiptUrl({
        boyName: boy.name,
        year,
        paidMonths: sortedPaid,
        months,
        fee,
        methodLabel,
        leaderName: resolvedLeader,
    });

    return (
        <div className="app-modal-backdrop" onClick={onClose}>
            <div
                className="app-modal app-receipt-modal"
                role="dialog"
                aria-modal="true"
                aria-labelledby="receipt-modal-title"
                onClick={(event) => event.stopPropagation()}
                style={{
                    width: 'min(100%, 480px)',
                    maxHeight: '92vh',
                    overflowY: 'auto',
                    borderRadius: '26px',
                    border: '2px solid #111111',
                    background: '#ffffff',
                    boxShadow: '6px 6px 0 #111111',
                }}
            >
                <div className="app-modal-head">
                    <h3 id="receipt-modal-title">إيصال سداد رسمي</h3>
                    <button
                        type="button"
                        className="app-modal-close"
                        aria-label="إغلاق"
                        onClick={onClose}
                    >
                        ×
                    </button>
                </div>

                {/* Official Receipt Preview Card */}
                <div
                    style={{
                        border: '2px solid #111111',
                        borderRadius: '22px',
                        overflow: 'hidden',
                        background: '#ffffff',
                        boxShadow: '4px 4px 0 #111111',
                    }}
                >
                    {/* Cobalt Blue Header */}
                    <div
                        style={{
                            background: '#1446d2',
                            color: '#ffffff',
                            padding: '16px 18px',
                            borderBottom: '2px solid #111111',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: '10px',
                            flexWrap: 'wrap',
                        }}
                    >
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                            <strong style={{ fontSize: '20px', fontWeight: 900, lineHeight: 1.1 }}>
                                فريق أشبال
                            </strong>
                            <span
                                style={{
                                    display: 'inline-block',
                                    alignSelf: 'flex-start',
                                    background: '#ff407d',
                                    color: '#ffffff',
                                    border: '2px solid #111111',
                                    borderRadius: '999px',
                                    padding: '2px 12px',
                                    fontSize: '12px',
                                    fontWeight: 800,
                                    boxShadow: '2px 2px 0 #111111',
                                }}
                            >
                                إيصال سداد اشتراك
                            </span>
                        </div>
                        <span
                            style={{
                                background: '#ffe4ed',
                                color: '#111111',
                                border: '2px solid #111111',
                                borderRadius: '999px',
                                padding: '5px 14px',
                                fontSize: '14px',
                                fontWeight: 900,
                                boxShadow: '2px 2px 0 #111111',
                            }}
                        >
                            سنة {year}
                        </span>
                    </div>

                    {/* Receipt Body */}
                    <div
                        style={{
                            padding: '16px 18px',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '14px',
                        }}
                    >
                        {/* Member row + Total badge */}
                        <div
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: '12px',
                                flexWrap: 'wrap',
                            }}
                        >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                {boy.avatarUrl ? (
                                    <img
                                        src={boy.avatarUrl}
                                        alt={boy.name}
                                        style={{
                                            width: '46px',
                                            height: '46px',
                                            borderRadius: '50%',
                                            objectFit: 'cover',
                                            border: '2px solid #111111',
                                            flexShrink: 0,
                                        }}
                                    />
                                ) : (
                                    <div
                                        aria-hidden="true"
                                        style={{
                                            width: '46px',
                                            height: '46px',
                                            borderRadius: '50%',
                                            background: '#ffe4ed',
                                            color: '#111111',
                                            border: '2px solid #111111',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            fontWeight: 900,
                                            fontSize: '16px',
                                            flexShrink: 0,
                                        }}
                                    >
                                        {getInitials(boy.name)}
                                    </div>
                                )}
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                                    <span style={{ fontSize: '12px', color: '#52525b', fontWeight: 700 }}>
                                        الفرد #{boy.n}
                                    </span>
                                    <strong style={{ fontSize: '18px', color: '#111111', fontWeight: 900 }}>
                                        {boy.name}
                                    </strong>
                                </div>
                            </div>

                            <div
                                style={{
                                    background: '#16a34a',
                                    color: '#ffffff',
                                    border: '2px solid #111111',
                                    borderRadius: '16px',
                                    padding: '8px 14px',
                                    textAlign: 'center',
                                    boxShadow: '3px 3px 0 #111111',
                                    minWidth: '116px',
                                }}
                            >
                                <div style={{ fontSize: '11px', fontWeight: 700, opacity: 0.95 }}>
                                    الإجمالي
                                </div>
                                <div style={{ fontSize: '18px', fontWeight: 900 }}>{money(total)}</div>
                            </div>
                        </div>

                        {/* Paid months chips */}
                        <div
                            style={{
                                background: '#f2f4f8',
                                border: '2px solid #111111',
                                borderRadius: '16px',
                                padding: '12px',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: '8px',
                            }}
                        >
                            <span style={{ fontSize: '12px', fontWeight: 800, color: '#1446d2' }}>
                                الشهور المدفوعة ({sortedPaid.length})
                            </span>
                            {sortedPaid.length > 0 ? (
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                                    {sortedPaid.map((idx) => (
                                        <span
                                            key={idx}
                                            style={{
                                                background: '#ffffff',
                                                color: '#111111',
                                                border: '2px solid #111111',
                                                borderRadius: '999px',
                                                padding: '3px 10px',
                                                fontSize: '12px',
                                                fontWeight: 800,
                                            }}
                                        >
                                            {months[idx] ?? `شهر ${idx + 1}`}
                                        </span>
                                    ))}
                                </div>
                            ) : (
                                <span style={{ fontSize: '13px', color: '#52525b', fontWeight: 700 }}>
                                    لا توجد شهور مسددة بعد.
                                </span>
                            )}
                        </div>

                        {/* Meta footer: method, date, leader */}
                        <div
                            style={{
                                display: 'grid',
                                gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                                gap: '8px',
                            }}
                        >
                            <div
                                style={{
                                    background: '#ffe4ed',
                                    border: '2px solid #111111',
                                    borderRadius: '14px',
                                    padding: '8px 10px',
                                }}
                            >
                                <div style={{ fontSize: '11px', color: '#52525b', fontWeight: 700 }}>
                                    طريقة الدفع
                                </div>
                                <div style={{ fontSize: '13px', color: '#111111', fontWeight: 900 }}>
                                    {methodLabel}
                                </div>
                            </div>

                            <div
                                style={{
                                    background: '#ffffff',
                                    border: '2px solid #111111',
                                    borderRadius: '14px',
                                    padding: '8px 10px',
                                }}
                            >
                                <div style={{ fontSize: '11px', color: '#52525b', fontWeight: 700 }}>
                                    التاريخ
                                </div>
                                <div style={{ fontSize: '12px', color: '#111111', fontWeight: 800 }}>
                                    {dateLabel}
                                </div>
                            </div>

                            <div
                                style={{
                                    background: '#ffffff',
                                    border: '2px solid #111111',
                                    borderRadius: '14px',
                                    padding: '8px 10px',
                                }}
                            >
                                <div style={{ fontSize: '11px', color: '#52525b', fontWeight: 700 }}>
                                    المستلم
                                </div>
                                <div style={{ fontSize: '13px', color: '#111111', fontWeight: 800 }}>
                                    {resolvedLeader ?? 'إدارة الفريق'}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Action buttons */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <button
                        type="button"
                        className="app-btn-primary"
                        onClick={handleDownloadPng}
                        style={{ width: '100%' }}
                    >
                        تحميل صورة الإيصال (PNG)
                    </button>

                    {phone1 && phone2 && whatsappUrl2 ? (
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                            <a
                                className="app-btn-whatsapp"
                                href={whatsappUrl1}
                                target="_blank"
                                rel="noopener noreferrer"
                                style={{ textAlign: 'center', textDecoration: 'none' }}
                            >
                                واتساب 1
                            </a>
                            <a
                                className="app-btn-whatsapp"
                                href={whatsappUrl2}
                                target="_blank"
                                rel="noopener noreferrer"
                                style={{ textAlign: 'center', textDecoration: 'none' }}
                            >
                                واتساب 2
                            </a>
                        </div>
                    ) : phone1 || phone2 ? (
                        <a
                            className="app-btn-whatsapp"
                            href={whatsappUrl1}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{ width: '100%', textAlign: 'center', textDecoration: 'none' }}
                        >
                            إرسال إيصال واتساب
                        </a>
                    ) : (
                        <a
                            className="app-btn-whatsapp"
                            href={whatsappShareUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{ width: '100%', textAlign: 'center', textDecoration: 'none' }}
                        >
                            مشاركة عبر واتساب
                        </a>
                    )}

                    <button
                        type="button"
                        className="app-btn-ghost"
                        onClick={onClose}
                        style={{ width: '100%' }}
                    >
                        إغلاق
                    </button>
                </div>
            </div>
        </div>
    );
}
