import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, getStoredSessionHint, setStoredToken } from './api/client';
import { AdminDashboard, type AdminTab } from './components/AdminDashboard';
import { BackupPanel } from './components/BackupPanel';
import { BoyDetail } from './components/BoyDetail';
import { BoyList } from './components/BoyList';
import { LoginDialog } from './components/LoginDialog';
import { PendingPanel } from './components/PendingPanel';
import { RemindersPanel, type ReminderInterval } from './components/RemindersPanel';
import { RosterManager, type BoyFormInput } from './components/RosterManager';
import { ServantHub, type ServantSection } from './components/ServantHub';
import { SettingsPanel } from './components/SettingsPanel';
import { Stars } from './components/Stars';
import { TreasuryPanel } from './components/TreasuryPanel';
import type {
    AppConfig,
    AuditEntry,
    Boy,
    Expense,
    ExpenseKind,
    Leader,
    LeaderRole,
    PaymentMethod,
    PendingRequest,
    TelegramConfig,
    YearPaymentMeta,
    YearRecords,
} from './types';
import { exportYearToCsv } from './utils/export';
import { DEFAULT_MONTHS, getDueScopeCount, getOpenMonthsCount, matchesBoy, normalize } from './utils/format';
import { buildMonthlyLeaderSummary } from './utils/summary';
import { buildWhatsAppReminderUrl } from './utils/whatsapp';

type ParentStep = 'welcome' | 'search' | 'detail';

const SECTION_STORAGE_KEY = 'shb-active-section.v1';

function getStoredSection(isOwner: boolean): ServantSection {
    try {
        const raw = window.sessionStorage.getItem(SECTION_STORAGE_KEY);
        if (raw === 'hub' || raw === 'subscriptions' || raw === 'team') return raw;
        if (raw === 'settings' && isOwner) return raw;
    } catch {
        // Ignore storage errors
    }
    return 'hub';
}

function setStoredSection(section: ServantSection | null) {
    try {
        if (section) window.sessionStorage.setItem(SECTION_STORAGE_KEY, section);
        else window.sessionStorage.removeItem(SECTION_STORAGE_KEY);
    } catch {
        // Ignore storage errors
    }
}

const FALLBACK_CONFIG: AppConfig = {
    fee: 15,
    months: DEFAULT_MONTHS,
    yearFee: 15 * DEFAULT_MONTHS.length,
    instapayHandle: 'marcelino_maged@instapay',
    instapayUrl: 'https://ipn.eg/S/marcelino_maged/instapay/9aNmmZ',
};

export default function App() {
    const initialSession = useMemo(() => getStoredSessionHint(), []);
    const [config, setConfig] = useState<AppConfig>(FALLBACK_CONFIG);
    const [admin, setAdmin] = useState(initialSession.admin);
    const [leaderName, setLeaderName] = useState(initialSession.leaderName ?? 'القائد الرئيسي');
    const [leaderRole, setLeaderRole] = useState<LeaderRole>(initialSession.role ?? 'leader');
    const [activeSection, setActiveSectionState] = useState<ServantSection>(() =>
        initialSession.admin ? getStoredSection(initialSession.role === 'owner') : 'hub',
    );
    const setActiveSection = useCallback((section: ServantSection) => {
        setActiveSectionState(section);
        setStoredSection(section);
    }, []);
    const [adminTab, setAdminTab] = useState<AdminTab>('payments');
    const [showLogin, setShowLogin] = useState(false);

    const [parentStep, setParentStep] = useState<ParentStep>('welcome');
    const [parentQuery, setParentQuery] = useState('');

    const [boys, setBoys] = useState<Boy[]>([]);
    const [year, setYear] = useState(() => String(Math.max(2027, new Date().getFullYear())));
    const [yearRecords, setYearRecords] = useState<YearRecords>({});
    const [yearPending, setYearPending] = useState<YearRecords>({});
    const [yearMeta, setYearMeta] = useState<YearPaymentMeta>({});
    const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
    const [pendingRequests, setPendingRequests] = useState<PendingRequest[]>([]);
    const [expenses, setExpenses] = useState<Expense[]>([]);
    const [leaders, setLeaders] = useState<Leader[]>([]);
    const [auditEntries, setAuditEntries] = useState<AuditEntry[]>([]);
    const [telegramConfig, setTelegramConfig] = useState<TelegramConfig | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const [query, setQuery] = useState('');
    const [filter, setFilter] = useState('all');
    const [unpaidMonth, setUnpaidMonth] = useState<number | null>(null);
    const [reminderInterval, setReminderInterval] = useState<ReminderInterval>(1);
    const [reminderPeriod, setReminderPeriod] = useState<number>(0);
    const [selectedBoy, setSelectedBoy] = useState<number | null>(null);
    const [mobileDetailOpen, setMobileDetailOpen] = useState(false);
    const [picks, setPicks] = useState<Record<string, number[]>>({});

    const loadPayments = useCallback(async (targetYear: string) => {
        const res = await api.getPaymentsByYear(targetYear);
        setYearRecords(res.records);
        setYearPending(res.pending ?? {});
        if (res.meta) setYearMeta(res.meta);
    }, []);

    const loadPendingRequests = useCallback(async () => {
        try {
            const res = await api.getPendingRequests();
            setPendingRequests(res.requests);
        } catch {
            // ignore if not admin
        }
    }, []);

    const loadAdminExtras = useCallback(async (targetYear: string, role: LeaderRole) => {
        const [pendingRes, expRes] = await Promise.all([
            api.getPendingRequests().catch(() => ({ requests: [] as PendingRequest[] })),
            api.getExpenses(targetYear).catch(() => ({ year: Number(targetYear), expenses: [] as Expense[], totalExpenses: 0 })),
        ]);
        setPendingRequests(pendingRes.requests);
        setExpenses(expRes.expenses);

        if (role === 'owner') {
            const [leadersRes, auditRes, tgRes] = await Promise.all([
                api.getLeaders().catch(() => ({ leaders: [] as Leader[] })),
                api.getAuditLog().catch(() => ({ entries: [] as AuditEntry[] })),
                api.getTelegramConfig().catch(() => ({ config: null as TelegramConfig | null })),
            ]);
            setLeaders(leadersRes.leaders);
            setAuditEntries(auditRes.entries);
            setTelegramConfig(tgRes.config);
        } else {
            setLeaders([]);
            setAuditEntries([]);
            setTelegramConfig(null);
        }
    }, []);

    useEffect(() => {
        let cancelled = false;
        async function bootstrap() {
            setLoading(true);
            setError('');
            try {
                const [cfg, authRes, boysRes, yearsRes] = await Promise.all([
                    api.getConfig(),
                    api.checkAuth(),
                    api.getBoys(),
                    api.getYears(),
                ]);
                const initialYear =
                    yearsRes.currentYear ?? String(Math.max(2027, new Date().getFullYear()));
                const paymentsRes = await api.getPaymentsByYear(initialYear);

                if (cancelled) return;
                const resolvedRole: LeaderRole = authRes.role ?? 'leader';
                setConfig(cfg);
                setAdmin(authRes.admin);
                if (authRes.leaderName) setLeaderName(authRes.leaderName);
                setLeaderRole(resolvedRole);
                setBoys(boysRes.boys);
                setYear(initialYear);
                setYearRecords(paymentsRes.records);
                setYearPending(paymentsRes.pending ?? {});
                setYearMeta(paymentsRes.meta ?? {});
                if (authRes.admin) {
                    await loadAdminExtras(initialYear, resolvedRole);
                } else {
                    setStoredToken(null);
                    setStoredSection(null);
                    setActiveSectionState('hub');
                }
                if (boysRes.boys.length > 0) {
                    setSelectedBoy(boysRes.boys[0].n);
                }
            } catch (err) {
                if (!cancelled) {
                    setError(err instanceof Error ? err.message : 'تعذر تحميل البيانات من السيرفر.');
                }
            } finally {
                if (!cancelled) setLoading(false);
            }
        }
        bootstrap();
        return () => {
            cancelled = true;
        };
    }, [loadAdminExtras]);

    const handleLogin = useCallback(
        async (name: string, password: string) => {
            const res = await api.login(name, password);
            const resolvedRole: LeaderRole = res.role ?? 'leader';
            setStoredToken(res.token);
            setAdmin(true);
            setLeaderName(res.leaderName ?? name.trim());
            setLeaderRole(resolvedRole);
            setActiveSection('hub');
            setAdminTab('payments');
            setMobileDetailOpen(false);
            setShowLogin(false);
            const [boysRes] = await Promise.all([
                api.getBoys(),
                loadPayments(year),
                loadAdminExtras(year, resolvedRole),
            ]);
            setBoys(boysRes.boys);
        },
        [year, loadPayments, loadAdminExtras, setActiveSection],
    );

    const handleLogout = useCallback(() => {
        setStoredToken(null);
        setStoredSection(null);
        setAdmin(false);
        setLeaderName('القائد الرئيسي');
        setLeaderRole('leader');
        setActiveSectionState('hub');
        setAdminTab('payments');
        setMobileDetailOpen(false);
        setPendingRequests([]);
        setYearMeta({});
        setExpenses([]);
        setLeaders([]);
        setAuditEntries([]);
        setTelegramConfig(null);
        setBoys((prev) => prev.map(({ n, name, avatarUrl }) => ({ n, name, avatarUrl })));
        setParentStep('welcome');
        setParentQuery('');
    }, []);

    const handleSubmitPending = useCallback(
        async (boyNumber: number, pickedMonths: number[], note: string, receiptDataUrl?: string) => {
            let receiptUrl: string | undefined;
            if (receiptDataUrl) {
                const uploaded = await api.uploadReceipt(receiptDataUrl);
                receiptUrl = uploaded.url;
            }
            const res = await api.submitPending(boyNumber, year, pickedMonths, note, receiptUrl);
            setYearPending((prev) => ({ ...prev, [String(boyNumber)]: res.pendingMonths }));
            setPicks((prev) => {
                const next = { ...prev };
                delete next[String(boyNumber)];
                return next;
            });
        },
        [year],
    );

    const handlePickMonths = useCallback((boyNumber: number, nextMonths: number[]) => {
        setPicks((prev) => {
            const next = { ...prev };
            if (nextMonths.length > 0) next[String(boyNumber)] = [...nextMonths].sort((a, b) => a - b);
            else delete next[String(boyNumber)];
            return next;
        });
    }, []);

    const handleApprovePending = useCallback(
        async (req: PendingRequest) => {
            await api.approvePending(req.boyNumber, req.year, req.months);
            await Promise.all([loadPayments(year), loadPendingRequests()]);
        },
        [year, loadPayments, loadPendingRequests],
    );

    const handleRejectPending = useCallback(
        async (req: PendingRequest) => {
            await api.rejectPending(req.boyNumber, req.year, req.months);
            await Promise.all([loadPayments(year), loadPendingRequests()]);
        },
        [year, loadPayments, loadPendingRequests],
    );

    const handleAddBoy = useCallback(async (input: BoyFormInput) => {
        let avatarUrl: string | undefined;
        if (input.avatarDataUrl) {
            const uploaded = await api.uploadReceipt(input.avatarDataUrl);
            avatarUrl = uploaded.url;
        }
        const { boy } = await api.addBoy({
            name: input.name,
            phone1: input.phone1 || null,
            phone2: input.phone2 || null,
            address: input.address || null,
            birthDate: input.birthDate || null,
            confessionFather: input.confessionFather || null,
            notes: input.notes || null,
            avatarUrl,
        });
        setBoys((prev) => [...prev, boy].sort((a, b) => a.n - b.n));
    }, []);

    const handleUpdateBoy = useCallback(async (boyNumber: number, input: BoyFormInput) => {
        let avatarUrl: string | undefined;
        if (input.avatarDataUrl) {
            const uploaded = await api.uploadReceipt(input.avatarDataUrl);
            avatarUrl = uploaded.url;
        }
        const { boy } = await api.updateBoy(boyNumber, {
            name: input.name,
            phone1: input.phone1 || null,
            phone2: input.phone2 || null,
            address: input.address || null,
            birthDate: input.birthDate || null,
            confessionFather: input.confessionFather || null,
            notes: input.notes || null,
            avatarUrl,
        });
        setBoys((prev) => prev.map((b) => (b.n === boyNumber ? boy : b)));
    }, []);

    const handleDeleteBoy = useCallback(
        async (boyNumber: number) => {
            await api.deleteBoy(boyNumber);
            setBoys((prev) => {
                const next = prev.filter((b) => b.n !== boyNumber);
                if (selectedBoy === boyNumber) {
                    setSelectedBoy(next[0]?.n ?? null);
                    setMobileDetailOpen(false);
                }
                return next;
            });
            setYearRecords((prev) => {
                const next = { ...prev };
                delete next[String(boyNumber)];
                return next;
            });
        },
        [selectedBoy],
    );

    const handleToggleMonth = useCallback(
        async (boyNumber: number, month: number) => {
            if (admin) {
                try {
                    const res = await api.togglePayment(boyNumber, year, month, paymentMethod);
                    setYearRecords((prev) => {
                        const next = { ...prev };
                        if (res.months.length) next[String(boyNumber)] = res.months;
                        else delete next[String(boyNumber)];
                        return next;
                    });
                    setYearMeta((prev) => {
                        const next = { ...prev };
                        const boyMeta = { ...(next[String(boyNumber)] ?? {}) };
                        if (res.paid) {
                            boyMeta[month] = {
                                method: paymentMethod,
                                paidAt: new Date().toISOString(),
                                recordedBy: leaderName,
                            };
                        } else {
                            delete boyMeta[month];
                        }
                        next[String(boyNumber)] = boyMeta;
                        return next;
                    });
                    setYearPending((prev) => {
                        const list = (prev[String(boyNumber)] ?? []).filter((m) => m !== month);
                        const next = { ...prev };
                        if (list.length) next[String(boyNumber)] = list;
                        else delete next[String(boyNumber)];
                        return next;
                    });
                    void loadPendingRequests();
                } catch (err) {
                    setError(err instanceof Error ? err.message : 'تعذر تحديث حالة الدفع.');
                }
                return;
            }

            const paid = yearRecords[String(boyNumber)] ?? [];
            const pend = yearPending[String(boyNumber)] ?? [];
            if (paid.includes(month) || pend.includes(month)) return;
            setPicks((previous) => {
                const set = new Set(previous[String(boyNumber)] ?? []);
                if (set.has(month)) set.delete(month);
                else set.add(month);
                return { ...previous, [String(boyNumber)]: [...set].sort((a, b) => a - b) };
            });
        },
        [admin, year, paymentMethod, leaderName, yearRecords, yearPending, loadPendingRequests],
    );

    const handleAddExpense = useCallback(
        async (input: { kind: ExpenseKind; title: string; amount: number; category: string }) => {
            const { expense } = await api.addExpense({
                year: Number(year),
                kind: input.kind,
                title: input.title,
                amount: input.amount,
                category: input.category,
            });
            setExpenses((prev) => [expense, ...prev]);
        },
        [year],
    );

    const handleDeleteExpense = useCallback(async (id: string) => {
        await api.deleteExpense(id);
        setExpenses((prev) => prev.filter((e) => e.id !== id));
    }, []);

    const handleAddLeader = useCallback(async (name: string, code: string) => {
        const { leader } = await api.addLeader(name, code);
        setLeaders((prev) => [...prev, leader]);
    }, []);

    const handleDeleteLeader = useCallback(async (id: string) => {
        await api.deleteLeader(id);
        setLeaders((prev) => prev.filter((l) => l.id !== id));
    }, []);

    const handleRefreshAudit = useCallback(async () => {
        const res = await api.getAuditLog();
        setAuditEntries(res.entries);
    }, []);

    const handleSaveTelegram = useCallback(
        async (input: {
            enabled: boolean;
            botToken?: string;
            chatId: string;
            notifyOnPending: boolean;
            notifyOnExpense: boolean;
        }) => {
            const res = await api.saveTelegramConfig(input);
            setTelegramConfig(res.config);
            return res.config;
        },
        [],
    );

    const handleDetectTelegramChat = useCallback(async (botToken?: string) => {
        return api.detectTelegramChat(botToken);
    }, []);

    const handleTestTelegram = useCallback(async () => {
        await api.testTelegram();
    }, []);

    const openMonthsCount = useMemo(() => getOpenMonthsCount(year), [year]);

    const visibleBoys = useMemo(() => {
        const q = normalize(query);
        return boys.filter((boy) => {
            const paidList = yearRecords[String(boy.n)] ?? [];
            const paidCount = paidList.length;
            const scopeCount = getDueScopeCount(openMonthsCount, paidList, [], config.months.length);
            if (filter === 'due' && paidCount >= scopeCount) return false;
            if (filter === 'done' && paidCount < scopeCount) return false;
            if (unpaidMonth !== null && paidList.includes(unpaidMonth)) return false;
            if (!q) return true;
            return matchesBoy(boy, q);
        });
    }, [query, filter, unpaidMonth, openMonthsCount, yearRecords, boys, config.months.length]);

    const parentQueryClean = normalize(parentQuery);
    const parentCanSearch = /^\d+$/.test(parentQueryClean) || parentQueryClean.length >= 2;

    const parentMatches = useMemo(() => {
        if (!parentCanSearch) return [];
        return boys.filter((boy) => matchesBoy(boy, parentQueryClean));
    }, [parentCanSearch, parentQueryClean, boys]);

    const paidMonths = useMemo(
        () => boys.reduce((sum, boy) => sum + (yearRecords[String(boy.n)] ?? []).length, 0),
        [yearRecords, boys],
    );
    const { cashCollected, instapayCollected } = useMemo(() => {
        let cash = 0;
        let instapay = 0;
        for (const boy of boys) {
            const monthsPaid = yearRecords[String(boy.n)] ?? [];
            const bMeta = yearMeta[String(boy.n)];
            for (const m of monthsPaid) {
                if (bMeta?.[m]?.method === 'instapay') instapay += config.fee;
                else cash += config.fee;
            }
        }
        return { cashCollected: cash, instapayCollected: instapay };
    }, [boys, yearRecords, yearMeta, config.fee]);

    const totalExpenses = useMemo(
        () => expenses.filter((e) => e.kind !== 'support').reduce((sum, e) => sum + e.amount, 0),
        [expenses],
    );
    const totalSupport = useMemo(
        () => expenses.filter((e) => e.kind === 'support').reduce((sum, e) => sum + e.amount, 0),
        [expenses],
    );
    const collected = paidMonths * config.fee;
    const netBalance = collected + totalSupport - totalExpenses;
    const outstanding = boys.length * config.yearFee - collected;
    const doneBoys = boys.filter(
        (boy) => (yearRecords[String(boy.n)] ?? []).length >= config.months.length,
    ).length;

    const handleCopyMonthlySummary = useCallback(async () => {
        const monthIndex = Math.max(0, Math.min(config.months.length - 1, openMonthsCount - 1));
        const text = buildMonthlyLeaderSummary({
            year,
            monthIndex,
            months: config.months,
            boys,
            yearRecords,
            yearMeta,
            fee: config.fee,
            totalExpenses,
            totalSupport,
        });
        await navigator.clipboard.writeText(text);
    }, [year, openMonthsCount, config.months, config.fee, boys, yearRecords, yearMeta, totalExpenses, totalSupport]);

    const remindersCount = useMemo(() => {
        const targetMonths =
            reminderInterval === 1
                ? [Math.max(0, Math.min(config.months.length - 1, reminderPeriod))]
                : [reminderPeriod * 3, reminderPeriod * 3 + 1, reminderPeriod * 3 + 2];
        return boys.filter((boy) => {
            const paid = yearRecords[String(boy.n)] ?? [];
            return targetMonths.some((m) => !paid.includes(m));
        }).length;
    }, [boys, yearRecords, reminderInterval, reminderPeriod, config.months.length]);

    const isOwner = leaderRole === 'owner';
    const effectiveSection: ServantSection =
        activeSection === 'settings' && !isOwner ? 'hub' : activeSection;

    const activeBoy =
        (selectedBoy !== null ? boys.find((b) => b.n === selectedBoy) : null) ?? visibleBoys[0] ?? null;

    return (
        <div className="app-root" lang="ar" dir="rtl">
            <header className="app-header">
                <div className="app-header-inner">
                    <button
                        type="button"
                        className="app-brand-btn"
                        onClick={() => {
                            if (admin) {
                                setActiveSection('hub');
                                setMobileDetailOpen(false);
                            } else {
                                setParentStep('welcome');
                                setParentQuery('');
                            }
                        }}
                    >
                        <span className="app-brand-icon">
                            <Stars size={42} />
                        </span>
                        <div>
                            <h1 className="app-brand-title">فريق أشبال</h1>
                            <p className="app-brand-sub">
                                اشتراك {year} • {config.fee} جنيه / شهر
                            </p>
                        </div>
                    </button>

                    <div className="app-header-actions">
                        {admin ? (
                            <>
                                <button
                                    type="button"
                                    className={`app-bell-btn${effectiveSection === 'subscriptions' && adminTab === 'reminders' ? ' is-active' : ''}`}
                                    aria-label={
                                        remindersCount > 0
                                            ? `التنبيهات (${remindersCount})`
                                            : 'التنبيهات'
                                    }
                                    title={
                                        remindersCount > 0
                                            ? `التنبيهات (${remindersCount})`
                                            : 'التنبيهات'
                                    }
                                    onClick={() => {
                                        if (effectiveSection === 'subscriptions' && adminTab === 'reminders') {
                                            setAdminTab('payments');
                                        } else {
                                            setActiveSection('subscriptions');
                                            setAdminTab('reminders');
                                        }
                                    }}
                                >
                                    <svg
                                        width="20"
                                        height="20"
                                        viewBox="0 0 24 24"
                                        fill="none"
                                        stroke="currentColor"
                                        strokeWidth="2.3"
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                        aria-hidden="true"
                                    >
                                        <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                                        <path d="M13.73 21a2 2 0 0 1-3.46 0" />
                                    </svg>
                                    {remindersCount > 0 ? (
                                        <span className="app-bell-badge">{remindersCount}</span>
                                    ) : null}
                                </button>
                                <button type="button" className="app-header-btn is-admin" onClick={handleLogout}>
                                    خروج الخادم
                                </button>
                            </>
                        ) : (
                            <button
                                type="button"
                                className="app-header-btn"
                                onClick={() => setShowLogin(true)}
                            >
                                دخول الخادم
                            </button>
                        )}
                    </div>
                </div>
            </header>

            <main className="app-main">
                {error ? (
                    <div className="app-alert" role="alert">
                        {error}
                    </div>
                ) : null}

                {admin ? (
                    effectiveSection === 'hub' ? (
                        <ServantHub
                            year={year}
                            leaderName={leaderName}
                            isOwner={isOwner}
                            boysCount={boys.length}
                            collected={collected}
                            netBalance={netBalance}
                            pendingCount={pendingRequests.length}
                            remindersCount={remindersCount}
                            onSelectSection={(section) => {
                                if (section === 'settings' && !isOwner) return;
                                setActiveSection(section);
                                if (section === 'subscriptions') {
                                    setAdminTab('payments');
                                } else if (section === 'settings') {
                                    void handleRefreshAudit();
                                }
                            }}
                        />
                    ) : effectiveSection === 'team' ? (
                        <>
                            <div className="app-section-bar">
                                <button
                                    type="button"
                                    className="app-back-btn is-always"
                                    onClick={() => setActiveSection('hub')}
                                >
                                    → الأقسام الرئيسية
                                </button>
                                <div className="app-section-bar-title">
                                    <h2>إدارة الفريق</h2>
                                    <span className="app-section-bar-pill">{boys.length} شبل</span>
                                </div>
                            </div>
                            <div className="app-card-box">
                                {loading ? (
                                    <p className="app-empty">جاري تحميل بيانات الفريق...</p>
                                ) : (
                                    <RosterManager
                                        boys={boys}
                                        onAdd={handleAddBoy}
                                        onUpdate={handleUpdateBoy}
                                        onDelete={handleDeleteBoy}
                                    />
                                )}
                            </div>
                        </>
                    ) : effectiveSection === 'settings' && isOwner ? (
                        <>
                            <div className="app-section-bar">
                                <button
                                    type="button"
                                    className="app-back-btn is-always"
                                    onClick={() => setActiveSection('hub')}
                                >
                                    → الأقسام الرئيسية
                                </button>
                                <div className="app-section-bar-title">
                                    <h2>تليجرام والقادة</h2>
                                    <span className="app-section-bar-pill">خاص بمارسلينو فقط</span>
                                </div>
                            </div>
                            <div className="app-card-box">
                                <SettingsPanel
                                    currentLeaderName={leaderName}
                                    currentLeaderRole={leaderRole}
                                    telegramConfig={telegramConfig}
                                    leaders={leaders}
                                    auditEntries={auditEntries}
                                    onSaveTelegram={handleSaveTelegram}
                                    onDetectTelegramChat={handleDetectTelegramChat}
                                    onTestTelegram={handleTestTelegram}
                                    onAddLeader={handleAddLeader}
                                    onDeleteLeader={handleDeleteLeader}
                                    onRefreshAudit={handleRefreshAudit}
                                />
                            </div>
                        </>
                    ) : (
                        <>
                            <AdminDashboard
                                year={year}
                                leaderName={leaderName}
                                collected={collected}
                                cashCollected={cashCollected}
                                instapayCollected={instapayCollected}
                                totalSupport={totalSupport}
                                totalExpenses={totalExpenses}
                                outstanding={outstanding}
                                paidMonths={paidMonths}
                                totalMonths={boys.length * config.months.length}
                                doneBoys={doneBoys}
                                boysCount={boys.length}
                                pendingCount={pendingRequests.length}
                                activeTab={adminTab}
                                onTabChange={setAdminTab}
                                onCopyMonthlySummary={handleCopyMonthlySummary}
                                onBackToHub={() => {
                                    setActiveSection('hub');
                                    setMobileDetailOpen(false);
                                }}
                            />

                            {loading ? (
                                <div className="app-card-box">
                                    <p className="app-empty">جاري تحميل بيانات الفريق...</p>
                                </div>
                            ) : adminTab === 'reminders' ? (
                                <div className="app-card-box">
                                    <RemindersPanel
                                        boys={boys}
                                        year={year}
                                        yearRecords={yearRecords}
                                        months={config.months}
                                        fee={config.fee}
                                        interval={reminderInterval}
                                        onIntervalChange={setReminderInterval}
                                        periodIndex={reminderPeriod}
                                        onPeriodIndexChange={setReminderPeriod}
                                    />
                                </div>
                            ) : adminTab === 'pending' ? (
                                <div className="app-card-box">
                                    <PendingPanel
                                        requests={pendingRequests}
                                        months={config.months}
                                        onApprove={handleApprovePending}
                                        onReject={handleRejectPending}
                                    />
                                </div>
                            ) : adminTab === 'treasury' ? (
                                <div className="app-card-box">
                                    <TreasuryPanel
                                        year={year}
                                        collected={collected}
                                        cashCollected={cashCollected}
                                        instapayCollected={instapayCollected}
                                        expenses={expenses}
                                        onAddExpense={handleAddExpense}
                                        onDeleteExpense={handleDeleteExpense}
                                    />
                                </div>
                            ) : adminTab === 'backup' ? (
                                <div className="app-card-box">
                                    <BackupPanel onRestored={() => loadPayments(year)} />
                                </div>
                            ) : (
                                <div className={`app-workspace${mobileDetailOpen ? ' is-detail-open' : ''}`}>
                                    <BoyList
                                        boys={visibleBoys}
                                        totalBoys={boys.length}
                                        yearRecords={yearRecords}
                                        query={query}
                                        onQueryChange={setQuery}
                                        filter={filter}
                                        onFilterChange={setFilter}
                                        selectedBoy={activeBoy?.n ?? null}
                                        onSelect={(n) => {
                                            setSelectedBoy(n);
                                            setMobileDetailOpen(true);
                                        }}
                                        fee={config.fee}
                                        monthsCount={config.months.length}
                                        openMonthsCount={openMonthsCount}
                                        months={config.months}
                                        unpaidMonth={unpaidMonth}
                                        onUnpaidMonthChange={setUnpaidMonth}
                                        onExportCsv={() =>
                                            exportYearToCsv({
                                                year,
                                                boys,
                                                yearRecords,
                                                months: config.months,
                                                fee: config.fee,
                                            })
                                        }
                                    />

                                    {activeBoy ? (
                                        <BoyDetail
                                            boy={activeBoy}
                                            paid={yearRecords[String(activeBoy.n)] ?? []}
                                            pending={yearPending[String(activeBoy.n)] ?? []}
                                            picked={picks[String(activeBoy.n)] ?? []}
                                            meta={yearMeta[String(activeBoy.n)]}
                                            admin
                                            leaderName={leaderName}
                                            paymentMethod={paymentMethod}
                                            onPaymentMethodChange={setPaymentMethod}
                                            year={year}
                                            fee={config.fee}
                                            months={config.months}
                                            instapayUrl={config.instapayUrl}
                                            whatsappUrl={buildWhatsAppReminderUrl({
                                                boyName: activeBoy.name,
                                                year,
                                                paidMonths: yearRecords[String(activeBoy.n)] ?? [],
                                                months: config.months,
                                                fee: config.fee,
                                                siteUrl: window.location.origin,
                                                phone: activeBoy.phone1,
                                            })}
                                            whatsappUrl2={
                                                activeBoy.phone2
                                                    ? buildWhatsAppReminderUrl({
                                                          boyName: activeBoy.name,
                                                          year,
                                                          paidMonths: yearRecords[String(activeBoy.n)] ?? [],
                                                          months: config.months,
                                                          fee: config.fee,
                                                          siteUrl: window.location.origin,
                                                          phone: activeBoy.phone2,
                                                      })
                                                    : undefined
                                            }
                                            onToggle={(month) => handleToggleMonth(activeBoy.n, month)}
                                            onSubmitPending={(pickedMonths, note, receiptDataUrl) =>
                                                handleSubmitPending(activeBoy.n, pickedMonths, note, receiptDataUrl)
                                            }
                                            onBack={() => setMobileDetailOpen(false)}
                                        />
                                    ) : (
                                        <section className="app-detail-panel">
                                            <p className="app-empty">اختر اسم الفرد من القائمة.</p>
                                        </section>
                                    )}
                                </div>
                            )}
                        </>
                    )
                ) : parentStep === 'welcome' ? (
                    <section className="app-welcome">
                        <div className="app-welcome-card">
                            <div className="app-welcome-content">
                                <span className="app-welcome-tag">سنة {year}</span>
                                <h2 className="app-welcome-title">
                                    اشتراكات <span className="app-highlight">فريق أشبال</span>
                                </h2>
                                <p className="app-welcome-desc">
                                    ابحث عن اسم الفرد، اختار الشهور اللي هتدفعها ({config.fee} جنيه في الشهر)، وحوّل
                                    مباشرة عبر إنستاباي.
                                </p>
                                <button
                                    type="button"
                                    className="app-welcome-cta"
                                    onClick={() => setParentStep('search')}
                                >
                                    ادفع الاشتراكات ←
                                </button>
                            </div>

                            <div className="app-welcome-photo-wrap">
                                <img
                                    className="app-welcome-photo"
                                    src="/images/team-poster.jpg"
                                    alt="فريق أشبال 2027"
                                />
                            </div>
                        </div>
                    </section>
                ) : parentStep === 'search' ? (
                    <section className="app-search-screen">
                        <div className="app-search-card">
                            <div className="app-search-head">
                                <button
                                    type="button"
                                    className="app-back-btn is-always"
                                    onClick={() => {
                                        setParentStep('welcome');
                                        setParentQuery('');
                                    }}
                                >
                                    → الرئيسية
                                </button>
                                <span className="app-detail-kicker">سنة {year}</span>
                            </div>

                            <h2 className="app-search-title">ابحث باسم الفرد</h2>
                            <input
                                className="app-search is-lg"
                                type="search"
                                placeholder="اكتب اسم الفرد هنا..."
                                aria-label="اكتب اسم الفرد"
                                value={parentQuery}
                                onChange={(e) => setParentQuery(e.target.value)}
                                autoFocus
                            />

                            {loading ? (
                                <p className="app-empty">جاري التحميل...</p>
                            ) : !parentCanSearch ? null : parentMatches.length === 0 ? (
                                <p className="app-empty">مفيش فرد بالاسم ده. تأكد من كتابة الاسم صح.</p>
                            ) : (
                                <div className="app-search-results">
                                    {parentMatches.map((boy) => {
                                        const paid = yearRecords[String(boy.n)] ?? [];
                                        const paidCount = paid.length;
                                        const scopeCount = getDueScopeCount(
                                            openMonthsCount,
                                            paid,
                                            picks[String(boy.n)] ?? [],
                                            config.months.length,
                                        );
                                        const left = Math.max(0, scopeCount - paidCount);
                                        return (
                                            <button
                                                key={boy.n}
                                                type="button"
                                                className="app-row"
                                                onClick={() => {
                                                    setSelectedBoy(boy.n);
                                                    setParentStep('detail');
                                                }}
                                            >
                                                {boy.avatarUrl ? (
                                                    <img
                                                        className="app-row-avatar"
                                                        src={boy.avatarUrl}
                                                        alt={boy.name}
                                                        loading="lazy"
                                                    />
                                                ) : (
                                                    <span className="app-avatar-fallback" aria-hidden="true">
                                                        {boy.name.trim().charAt(0)}
                                                    </span>
                                                )}
                                                <span className="app-row-info">
                                                    <strong className="app-row-name">{boy.name}</strong>
                                                    <span className="app-row-sub">
                                                        {paidCount} من {scopeCount} شهر
                                                    </span>
                                                </span>
                                                <span className={`app-row-badge${left === 0 ? ' is-done' : ''}`}>
                                                    {left === 0 ? 'مكتمل' : `باقي ${left * config.fee} ج`}
                                                </span>
                                            </button>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    </section>
                ) : activeBoy ? (
                    <div className="app-parent-detail">
                        <BoyDetail
                            boy={activeBoy}
                            paid={yearRecords[String(activeBoy.n)] ?? []}
                            pending={yearPending[String(activeBoy.n)] ?? []}
                            picked={picks[String(activeBoy.n)] ?? []}
                            admin={false}
                            year={year}
                            fee={config.fee}
                            months={config.months}
                            instapayUrl={config.instapayUrl}
                            onToggle={(month) => handleToggleMonth(activeBoy.n, month)}
                            onPickMonths={(nextMonths) => handlePickMonths(activeBoy.n, nextMonths)}
                            onSubmitPending={(pickedMonths, note, receiptDataUrl) =>
                                handleSubmitPending(activeBoy.n, pickedMonths, note, receiptDataUrl)
                            }
                            onBack={() => setParentStep('search')}
                        />
                    </div>
                ) : null}
            </main>

            {showLogin && !admin ? (
                <LoginDialog onLogin={handleLogin} onClose={() => setShowLogin(false)} />
            ) : null}
        </div>
    );
}
