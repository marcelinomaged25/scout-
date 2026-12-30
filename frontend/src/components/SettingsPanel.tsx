import { useEffect, useState } from 'react';
import type { AuditEntry, Leader, LeaderRole, TelegramConfig } from '../types';

export interface SettingsPanelProps {
    currentLeaderName: string;
    currentLeaderRole: LeaderRole;
    telegramConfig: TelegramConfig | null;
    leaders: Leader[];
    auditEntries: AuditEntry[];
    onSaveTelegram: (input: {
        enabled: boolean;
        botToken?: string;
        chatId: string;
        notifyOnPending: boolean;
        notifyOnExpense: boolean;
        notifyOnOverdue: boolean;
        overdueInterval: 1 | 3;
    }) => Promise<TelegramConfig>;
    onDetectTelegramChat: (
        botToken?: string,
    ) => Promise<{ chatId: string; chatTitle: string; username: string | null }>;
    onTestTelegram: () => Promise<void>;
    onSendOverdueTelegram: () => Promise<{ ok: boolean; sent: boolean; overdueCount?: number }>;
    onAddLeader: (name: string, password: string) => Promise<void>;
    onDeleteLeader: (id: string) => Promise<void>;
    onRefreshAudit: () => Promise<void>;
}

function formatArabicDateTime(iso: string): string {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return iso;
    return date.toLocaleString('ar-EG', {
        dateStyle: 'medium',
        timeStyle: 'short',
    });
}

export function SettingsPanel({
    currentLeaderName,
    currentLeaderRole,
    telegramConfig,
    leaders,
    auditEntries,
    onSaveTelegram,
    onDetectTelegramChat,
    onTestTelegram,
    onSendOverdueTelegram,
    onAddLeader,
    onDeleteLeader,
    onRefreshAudit,
}: SettingsPanelProps) {
    // --- Telegram state ---
    const [tgEnabled, setTgEnabled] = useState(telegramConfig?.enabled ?? false);
    const [tgBotToken, setTgBotToken] = useState('');
    const [tgChatId, setTgChatId] = useState(telegramConfig?.chatId ?? '');
    const [tgNotifyPending, setTgNotifyPending] = useState(telegramConfig?.notifyOnPending ?? true);
    const [tgNotifyExpense, setTgNotifyExpense] = useState(telegramConfig?.notifyOnExpense ?? true);
    const [tgNotifyOverdue, setTgNotifyOverdue] = useState(telegramConfig?.notifyOnOverdue ?? true);
    const [tgOverdueInterval, setTgOverdueInterval] = useState<1 | 3>(
        telegramConfig?.overdueInterval ?? 1,
    );
    const [tgDetectedLabel, setTgDetectedLabel] = useState('');
    const [tgBusyAction, setTgBusyAction] = useState<'save' | 'detect' | 'test' | 'overdue' | null>(null);
    const [tgOk, setTgOk] = useState('');
    const [tgError, setTgError] = useState('');

    useEffect(() => {
        if (!telegramConfig) return;
        setTgEnabled(telegramConfig.enabled);
        setTgChatId(telegramConfig.chatId);
        setTgNotifyPending(telegramConfig.notifyOnPending);
        setTgNotifyExpense(telegramConfig.notifyOnExpense);
        setTgNotifyOverdue(telegramConfig.notifyOnOverdue ?? true);
        setTgOverdueInterval(telegramConfig.overdueInterval ?? 1);
    }, [telegramConfig]);

    // --- Leaders state ---
    const [leaderName, setLeaderName] = useState('');
    const [leaderPassword, setLeaderPassword] = useState('');
    const [showLeaderPassword, setShowLeaderPassword] = useState(false);
    const [leaderBusy, setLeaderBusy] = useState(false);
    const [deletingLeaderId, setDeletingLeaderId] = useState<string | null>(null);
    const [confirmDeleteLeaderId, setConfirmDeleteLeaderId] = useState<string | null>(null);
    const [leaderOk, setLeaderOk] = useState('');
    const [leaderError, setLeaderError] = useState('');

    // --- Audit state ---
    const [auditRefreshing, setAuditRefreshing] = useState(false);
    const [auditError, setAuditError] = useState('');

    const isOwner = currentLeaderRole === 'owner';
    const isTgActive = Boolean(telegramConfig?.enabled && telegramConfig?.hasToken && telegramConfig?.chatId);

    async function handleDetectChat() {
        setTgOk('');
        setTgError('');
        setTgDetectedLabel('');
        setTgBusyAction('detect');
        try {
            const trimmedToken = tgBotToken.trim();
            const result = await onDetectTelegramChat(trimmedToken || undefined);
            setTgChatId(result.chatId);
            const titleText = result.username
                ? `${result.chatTitle} (@${result.username})`
                : result.chatTitle;
            setTgDetectedLabel(titleText);
            setTgOk(`تم اكتشاف المحادثة بنجاح: ${titleText}`);
        } catch (err) {
            setTgError(err instanceof Error ? err.message : 'تعذر اكتشاف الـ Chat ID تلقائياً.');
        } finally {
            setTgBusyAction(null);
        }
    }

    async function handleSaveTelegram(e: React.FormEvent) {
        e.preventDefault();
        setTgOk('');
        setTgError('');

        const cleanChatId = tgChatId.trim();
        const cleanToken = tgBotToken.trim();

        if (tgEnabled && !cleanChatId) {
            setTgError('اكتب الـ Chat ID أو استخدم زر الاكتشاف التلقائي قبل التفعيل.');
            return;
        }
        if (tgEnabled && !cleanToken && !telegramConfig?.hasToken) {
            setTgError('اكتب الـ Bot Token الأول عشان تقدر تفعّل الإشعارات.');
            return;
        }

        setTgBusyAction('save');
        try {
            const payload: {
                enabled: boolean;
                botToken?: string;
                chatId: string;
                notifyOnPending: boolean;
                notifyOnExpense: boolean;
                notifyOnOverdue: boolean;
                overdueInterval: 1 | 3;
            } = {
                enabled: tgEnabled,
                chatId: cleanChatId,
                notifyOnPending: tgNotifyPending,
                notifyOnExpense: tgNotifyExpense,
                notifyOnOverdue: tgNotifyOverdue,
                overdueInterval: tgOverdueInterval,
            };
            if (cleanToken) {
                payload.botToken = cleanToken;
            }
            const updated = await onSaveTelegram(payload);
            setTgBotToken('');
            setTgEnabled(updated.enabled);
            setTgChatId(updated.chatId);
            setTgNotifyPending(updated.notifyOnPending);
            setTgNotifyExpense(updated.notifyOnExpense);
            setTgNotifyOverdue(updated.notifyOnOverdue);
            setTgOverdueInterval(updated.overdueInterval);
            setTgOk('تم حفظ إعدادات تليجرام بنجاح.');
        } catch (err) {
            setTgError(err instanceof Error ? err.message : 'تعذر حفظ إعدادات تليجرام.');
        } finally {
            setTgBusyAction(null);
        }
    }

    async function handleTestTelegram() {
        setTgOk('');
        setTgError('');
        setTgBusyAction('test');
        try {
            await onTestTelegram();
            setTgOk('تم إرسال رسالة تجريبية على تليجرام — راجع الشات للتأكد.');
        } catch (err) {
            setTgError(err instanceof Error ? err.message : 'فشل إرسال الرسالة التجريبية.');
        } finally {
            setTgBusyAction(null);
        }
    }

    async function handleSendOverdueNow() {
        setTgOk('');
        setTgError('');
        setTgBusyAction('overdue');
        try {
            const res = await onSendOverdueTelegram();
            setTgOk(
                `تم إرسال كشف المتأخرين على تليجرام (${res.overdueCount ?? 0} فرد) — راجع الشات.`,
            );
        } catch (err) {
            setTgError(err instanceof Error ? err.message : 'فشل إرسال كشف المتأخرين.');
        } finally {
            setTgBusyAction(null);
        }
    }

    async function handleAddLeader(e: React.FormEvent) {
        e.preventDefault();
        setLeaderOk('');
        setLeaderError('');

        const cleanName = leaderName.trim();
        const cleanPassword = leaderPassword.trim();

        if (!cleanName) {
            setLeaderError('اكتب اسم الخادم.');
            return;
        }
        if (cleanPassword.length < 4 || cleanPassword.length > 20) {
            setLeaderError('كلمة المرور لازم تكون بين 4 و 20 حرف أو رقم.');
            return;
        }

        setLeaderBusy(true);
        try {
            await onAddLeader(cleanName, cleanPassword);
            setLeaderName('');
            setLeaderPassword('');
            setShowLeaderPassword(false);
            setLeaderOk(`تم إضافة الخادم "${cleanName}" بنجاح.`);
        } catch (err) {
            setLeaderError(err instanceof Error ? err.message : 'تعذر إضافة الخادم.');
        } finally {
            setLeaderBusy(false);
        }
    }

    async function handleDeleteLeader(id: string) {
        setLeaderOk('');
        setLeaderError('');
        setDeletingLeaderId(id);
        try {
            await onDeleteLeader(id);
            setConfirmDeleteLeaderId(null);
            setLeaderOk('تم حذف حساب الخادم.');
        } catch (err) {
            setLeaderError(err instanceof Error ? err.message : 'تعذر حذف حساب الخادم.');
        } finally {
            setDeletingLeaderId(null);
        }
    }

    async function handleRefreshAudit() {
        setAuditError('');
        setAuditRefreshing(true);
        try {
            await onRefreshAudit();
        } catch (err) {
            setAuditError(err instanceof Error ? err.message : 'تعذر تحديث سجل النشاط.');
        } finally {
            setAuditRefreshing(false);
        }
    }

    const tokenPlaceholder = telegramConfig?.hasToken
        ? `محفوظ: ${telegramConfig.botTokenMasked} — سيبه فاضي لو مش هتغيره`
        : '123456789:AAH...';

    return (
        <div className="app-settings">
            {/* Section 1: Telegram Notifications */}
            <section className="app-settings-section app-tg-section" aria-label="إشعارات تليجرام">
                <div className="app-panel-head">
                    <div>
                        <h2 className="app-panel-title">إشعارات تليجرام الفورية (Telegram)</h2>
                        <p className="app-panel-sub">
                            استقبل تنبيهات لحظية على تليجرام عند وصول تحويل إنستاباي أو تسجيل مصروف جديد.
                        </p>
                    </div>
                    <span className={`app-tg-status ${isTgActive ? 'is-on' : 'is-off'}`}>
                        {isTgActive ? 'مفعّل ✓' : 'غير مفعّل'}
                    </span>
                </div>

                <div className="app-tg-guide">
                    <strong className="app-tg-guide-title">خطوات الربط السريع (دقيقة واحدة):</strong>
                    <ol className="app-tg-steps">
                        <li>
                            افتح <code dir="ltr">@BotFather</code> على تليجرام وابعت{' '}
                            <code dir="ltr">/newbot</code> وانسخ الـ <strong>Bot Token</strong>.
                        </li>
                        <li>
                            افتح البوت بتاعك وابعتله <strong dir="ltr">/start</strong> (أو ضيفه في جروب
                            القادة وابعت فيه أي رسالة).
                        </li>
                        <li>
                            حط الـ Token هنا ودوس <strong>&quot;اكتشاف الـ Chat ID تلقائياً&quot;</strong>{' '}
                            وبعدين <strong>&quot;حفظ&quot;</strong> و
                            <strong>&quot;إرسال رسالة تجريبية&quot;</strong>.
                        </li>
                    </ol>
                </div>

                <form className="app-tg-form" onSubmit={handleSaveTelegram}>
                    <label className="app-tg-check is-master">
                        <input
                            type="checkbox"
                            checked={tgEnabled}
                            onChange={(e) => setTgEnabled(e.target.checked)}
                            disabled={tgBusyAction !== null}
                        />
                        <span>تفعيل إشعارات تليجرام</span>
                    </label>

                    <div className="app-tg-field">
                        <label className="app-tg-label" htmlFor="tg-bot-token">
                            Bot Token
                        </label>
                        <input
                            id="tg-bot-token"
                            type="password"
                            className="app-input"
                            dir="ltr"
                            autoComplete="off"
                            value={tgBotToken}
                            onChange={(e) => setTgBotToken(e.target.value)}
                            placeholder={tokenPlaceholder}
                            disabled={tgBusyAction !== null}
                        />
                    </div>

                    <div className="app-tg-field">
                        <label className="app-tg-label" htmlFor="tg-chat-id">
                            Chat ID
                        </label>
                        <div className="app-inline-form app-tg-chat-row">
                            <input
                                id="tg-chat-id"
                                type="text"
                                className="app-input"
                                dir="ltr"
                                value={tgChatId}
                                onChange={(e) => setTgChatId(e.target.value)}
                                placeholder="مثال: 123456789 أو -1001234567890"
                                disabled={tgBusyAction !== null}
                            />
                            <button
                                type="button"
                                className="app-btn-ghost"
                                disabled={tgBusyAction !== null}
                                onClick={handleDetectChat}
                            >
                                {tgBusyAction === 'detect'
                                    ? 'جارٍ الاكتشاف...'
                                    : 'اكتشاف الـ Chat ID تلقائياً'}
                            </button>
                        </div>
                        {tgDetectedLabel ? (
                            <small className="app-tg-detected">المحادثة المكتشفة: {tgDetectedLabel}</small>
                        ) : null}
                    </div>

                    <div className="app-tg-checks">
                        <label className="app-tg-check">
                            <input
                                type="checkbox"
                                checked={tgNotifyPending}
                                onChange={(e) => setTgNotifyPending(e.target.checked)}
                                disabled={tgBusyAction !== null}
                            />
                            <span>تنبيه فوري عند طلب تحويل إنستاباي جديد (مع صورة الإيصال)</span>
                        </label>

                        <label className="app-tg-check">
                            <input
                                type="checkbox"
                                checked={tgNotifyExpense}
                                onChange={(e) => setTgNotifyExpense(e.target.checked)}
                                disabled={tgBusyAction !== null}
                            />
                            <span>تنبيه عند تسجيل مصروف أو دعم جديد في الخزنة</span>
                        </label>

                        <label className="app-tg-check">
                            <input
                                type="checkbox"
                                checked={tgNotifyOverdue}
                                onChange={(e) => setTgNotifyOverdue(e.target.checked)}
                                disabled={tgBusyAction !== null}
                            />
                            <span>
                                كشف تلقائي آخر يوم في الشهر (8 مساءً بتوقيت مصر) بأسماء المتأخرين تراكمياً
                            </span>
                        </label>

                        {tgNotifyOverdue ? (
                            <div className="app-tg-interval-row" role="group" aria-label="تكرار كشف المتأخرين">
                                <span className="app-tg-label">التكرار:</span>
                                <button
                                    type="button"
                                    className={`app-pill is-sm${tgOverdueInterval === 1 ? ' is-active' : ''}`}
                                    onClick={() => setTgOverdueInterval(1)}
                                    disabled={tgBusyAction !== null}
                                >
                                    آخر كل شهر
                                </button>
                                <button
                                    type="button"
                                    className={`app-pill is-sm${tgOverdueInterval === 3 ? ' is-active' : ''}`}
                                    onClick={() => setTgOverdueInterval(3)}
                                    disabled={tgBusyAction !== null}
                                >
                                    آخر كل 3 شهور
                                </button>
                            </div>
                        ) : null}
                    </div>

                    <div className="app-tg-actions">
                        <button
                            type="submit"
                            className="app-btn-primary"
                            disabled={tgBusyAction !== null}
                        >
                            {tgBusyAction === 'save' ? 'جارٍ الحفظ...' : 'حفظ إعدادات تليجرام'}
                        </button>
                        <button
                            type="button"
                            className="app-btn-ghost"
                            disabled={tgBusyAction !== null}
                            onClick={handleTestTelegram}
                        >
                            {tgBusyAction === 'test' ? 'جارٍ الإرسال...' : 'إرسال رسالة تجريبية'}
                        </button>
                        <button
                            type="button"
                            className="app-btn-ghost"
                            disabled={tgBusyAction !== null}
                            onClick={handleSendOverdueNow}
                        >
                            {tgBusyAction === 'overdue'
                                ? 'جارٍ إرسال الكشف...'
                                : 'إرسال كشف المتأخرين الآن'}
                        </button>
                    </div>

                    {tgOk ? <p className="app-ok-note">{tgOk}</p> : null}
                    {tgError ? <p className="app-warn-note">{tgError}</p> : null}
                </form>
            </section>

            {/* Section 2: Multi-Leader Accounts */}
            <section className="app-settings-section" aria-label="حسابات الخدام">
                <div className="app-panel-head">
                    <div>
                        <h2 className="app-panel-title">حسابات الخدام</h2>
                        <p className="app-panel-sub">
                            أنت مسجّل باسم: <strong>{currentLeaderName}</strong>{' '}
                            <span className="app-settings-role-pill">
                                {isOwner ? 'القائد الرئيسي' : 'خادم'}
                            </span>
                        </p>
                    </div>
                </div>

                {leaders.length === 0 ? (
                    <p className="app-empty">لا يوجد خدام مسجلون حالياً.</p>
                ) : (
                    <div className="app-settings-leaders">
                        {leaders.map((leader) => {
                            const canDelete = isOwner && leader.role !== 'owner';
                            const isBusy = deletingLeaderId === leader.id;
                            const isConfirming = confirmDeleteLeaderId === leader.id;

                            return (
                                <div key={leader.id} className="app-settings-leader-row">
                                    <div className="app-settings-leader-info">
                                        <strong>{leader.name}</strong>
                                        <span
                                            className={`app-settings-role-pill${
                                                leader.role === 'owner' ? ' is-owner' : ''
                                            }`}
                                        >
                                            {leader.role === 'owner' ? 'القائد الرئيسي' : 'خادم'}
                                        </span>
                                    </div>

                                    {canDelete ? (
                                        isConfirming ? (
                                            <div className="app-settings-confirm">
                                                <button
                                                    type="button"
                                                    className="app-btn-danger"
                                                    disabled={isBusy}
                                                    onClick={() => handleDeleteLeader(leader.id)}
                                                >
                                                    {isBusy ? 'جارٍ الحذف...' : 'تأكيد الحذف'}
                                                </button>
                                                <button
                                                    type="button"
                                                    className="app-btn-ghost"
                                                    disabled={isBusy}
                                                    onClick={() => setConfirmDeleteLeaderId(null)}
                                                >
                                                    إلغاء
                                                </button>
                                            </div>
                                        ) : (
                                            <button
                                                type="button"
                                                className="app-btn-danger"
                                                disabled={isBusy}
                                                onClick={() => setConfirmDeleteLeaderId(leader.id)}
                                            >
                                                حذف
                                            </button>
                                        )
                                    ) : null}
                                </div>
                            );
                        })}
                    </div>
                )}

                {isOwner ? (
                    <form className="app-settings-add-leader" onSubmit={handleAddLeader}>
                        <h3 className="app-settings-sub-title">إضافة خادم جديد</h3>
                        <div className="app-inline-form">
                            <input
                                type="text"
                                className="app-input"
                                autoComplete="off"
                                value={leaderName}
                                onChange={(e) => setLeaderName(e.target.value)}
                                placeholder="اسم الخادم (اللي هيدخل بيه)"
                                maxLength={60}
                                disabled={leaderBusy}
                                aria-label="اسم الخادم (اللي هيدخل بيه)"
                            />
                            <input
                                type={showLeaderPassword ? 'text' : 'password'}
                                className="app-input app-input-sm"
                                dir="ltr"
                                autoComplete="new-password"
                                value={leaderPassword}
                                onChange={(e) => setLeaderPassword(e.target.value)}
                                placeholder="كلمة المرور (4-20 حرف/رقم)"
                                minLength={4}
                                maxLength={20}
                                disabled={leaderBusy}
                                aria-label="كلمة المرور للخادم"
                            />
                            <button
                                type="button"
                                className="app-btn-ghost is-sm"
                                disabled={leaderBusy}
                                onClick={() => setShowLeaderPassword((prev) => !prev)}
                            >
                                {showLeaderPassword ? 'إخفاء' : 'إظهار'}
                            </button>
                            <button type="submit" className="app-btn-primary" disabled={leaderBusy}>
                                {leaderBusy ? 'جارٍ الإضافة...' : 'إضافة خادم'}
                            </button>
                        </div>
                    </form>
                ) : null}

                {leaderOk ? <p className="app-ok-note">{leaderOk}</p> : null}
                {leaderError ? <p className="app-warn-note">{leaderError}</p> : null}
            </section>

            {/* Section 3: Audit Log */}
            <section className="app-settings-section app-audit-section" aria-label="سجل النشاط">
                <div className="app-panel-head">
                    <div>
                        <h2 className="app-panel-title">سجل النشاط (Audit Log)</h2>
                        <p className="app-panel-sub">آخر العمليات التي قام بها القادة على النظام.</p>
                    </div>
                    <button
                        type="button"
                        className="app-btn-ghost"
                        disabled={auditRefreshing}
                        onClick={handleRefreshAudit}
                    >
                        {auditRefreshing ? 'جارٍ التحديث...' : 'تحديث'}
                    </button>
                </div>

                {auditError ? <p className="app-warn-note">{auditError}</p> : null}

                {auditEntries.length === 0 ? (
                    <p className="app-empty">لا توجد عمليات مسجّلة في سجل النشاط حتى الآن.</p>
                ) : (
                    <div className="app-audit-list">
                        {auditEntries.map((entry) => (
                            <div key={entry.id} className="app-audit-row">
                                <div className="app-audit-head">
                                    <strong className="app-audit-leader">{entry.leaderName}</strong>
                                    <span className="app-audit-action">{entry.action}</span>
                                    <span className="app-audit-time">
                                        {formatArabicDateTime(entry.createdAt)}
                                    </span>
                                </div>
                                {entry.details ? (
                                    <p className="app-audit-details">{entry.details}</p>
                                ) : null}
                            </div>
                        ))}
                    </div>
                )}
            </section>
        </div>
    );
}
