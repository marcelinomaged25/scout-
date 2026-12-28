import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, setStoredToken } from './api/client';
import { AdminDashboard, type AdminTab } from './components/AdminDashboard';
import { BackupPanel } from './components/BackupPanel';
import { BoyDetail } from './components/BoyDetail';
import { BoyList } from './components/BoyList';
import { LoginDialog } from './components/LoginDialog';
import { PendingPanel } from './components/PendingPanel';
import { RosterManager } from './components/RosterManager';
import { Stars } from './components/Stars';
import type { AppConfig, Boy, PendingRequest, YearRecords } from './types';
import { DEFAULT_MONTHS, normalize } from './utils/format';

const FALLBACK_CONFIG: AppConfig = {
    fee: 15,
    months: DEFAULT_MONTHS,
    yearFee: 15 * DEFAULT_MONTHS.length,
    instapayHandle: 'marcelino_maged@instapay',
    instapayUrl: 'https://ipn.eg/S/marcelino_maged/instapay/9aNmmZ',
};

export default function App() {
    const [config, setConfig] = useState<AppConfig>(FALLBACK_CONFIG);
    const [admin, setAdmin] = useState(false);
    const [adminTab, setAdminTab] = useState<AdminTab>('payments');
    const [showLogin, setShowLogin] = useState(false);

    const [boys, setBoys] = useState<Boy[]>([]);
    const [years, setYears] = useState<string[]>(['2027']);
    const [year, setYear] = useState('2027');
    const [yearRecords, setYearRecords] = useState<YearRecords>({});
    const [yearPending, setYearPending] = useState<YearRecords>({});
    const [pendingRequests, setPendingRequests] = useState<PendingRequest[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const [query, setQuery] = useState('');
    const [filter, setFilter] = useState('all');
    const [selectedBoy, setSelectedBoy] = useState<number | null>(null);
    const [mobileDetailOpen, setMobileDetailOpen] = useState(false);
    const [picks, setPicks] = useState<Record<string, number[]>>({});

    const loadPayments = useCallback(async (targetYear: string) => {
        const res = await api.getPaymentsByYear(targetYear);
        setYearRecords(res.records);
        setYearPending(res.pending ?? {});
    }, []);

    const loadPendingRequests = useCallback(async () => {
        try {
            const res = await api.getPendingRequests();
            setPendingRequests(res.requests);
        } catch {
            // ignore if not admin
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
                const initialYears = yearsRes.years.length ? yearsRes.years : ['2027'];
                const initialYear = initialYears[0];
                const paymentsRes = await api.getPaymentsByYear(initialYear);

                if (cancelled) return;
                setConfig(cfg);
                setAdmin(authRes.admin);
                setBoys(boysRes.boys);
                setYears(initialYears);
                setYear(initialYear);
                setYearRecords(paymentsRes.records);
                setYearPending(paymentsRes.pending ?? {});
                if (authRes.admin) {
                    const pendingRes = await api.getPendingRequests();
                    if (!cancelled) setPendingRequests(pendingRes.requests);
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
    }, []);

    const handleYearChange = useCallback(
        async (nextYear: string) => {
            setYear(nextYear);
            setPicks({});
            try {
                await loadPayments(nextYear);
            } catch (err) {
                setError(err instanceof Error ? err.message : 'تعذر تحميل بيانات السنة.');
            }
        },
        [loadPayments],
    );

    const handleAddYear = useCallback(
        async (yearNum: number) => {
            const res = await api.addYear(yearNum);
            setYears(res.years);
            await handleYearChange(res.year);
        },
        [handleYearChange],
    );

    const handleDeleteYear = useCallback(
        async (targetYear: string) => {
            const res = await api.deleteYear(targetYear);
            setYears(res.years);
            if (year === targetYear && res.years.length > 0) {
                await handleYearChange(res.years[0]);
            }
        },
        [year, handleYearChange],
    );

    const handleLogin = useCallback(
        async (code: string) => {
            const res = await api.login(code);
            setStoredToken(res.token);
            setAdmin(true);
            setAdminTab('payments');
            setShowLogin(false);
            await loadPendingRequests();
        },
        [loadPendingRequests],
    );

    const handleLogout = useCallback(() => {
        setStoredToken(null);
        setAdmin(false);
        setAdminTab('payments');
        setPendingRequests([]);
    }, []);

    const handleSubmitPending = useCallback(
        async (boyNumber: number, pickedMonths: number[], note: string) => {
            const res = await api.submitPending(boyNumber, year, pickedMonths, note);
            setYearPending((prev) => ({ ...prev, [String(boyNumber)]: res.pendingMonths }));
            setPicks((prev) => {
                const next = { ...prev };
                delete next[String(boyNumber)];
                return next;
            });
        },
        [year],
    );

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

    const handleAddBoy = useCallback(async (name: string) => {
        const { boy } = await api.addBoy(name);
        setBoys((prev) => [...prev, boy].sort((a, b) => a.n - b.n));
    }, []);

    const handleRenameBoy = useCallback(async (boyNumber: number, name: string) => {
        const { boy } = await api.renameBoy(boyNumber, name);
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
                    const res = await api.togglePayment(boyNumber, year, month);
                    setYearRecords((prev) => {
                        const next = { ...prev };
                        if (res.months.length) next[String(boyNumber)] = res.months;
                        else delete next[String(boyNumber)];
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
        [admin, year, yearRecords, yearPending, loadPendingRequests],
    );

    const visibleBoys = useMemo(() => {
        const q = normalize(query);
        return boys.filter((boy) => {
            const paidCount = (yearRecords[String(boy.n)] ?? []).length;
            if (filter === 'due' && paidCount >= config.months.length) return false;
            if (filter === 'done' && paidCount < config.months.length) return false;
            if (!q) return true;
            return normalize(boy.name).includes(q);
        });
    }, [query, filter, yearRecords, boys, config.months.length]);

    const paidMonths = useMemo(
        () => boys.reduce((sum, boy) => sum + (yearRecords[String(boy.n)] ?? []).length, 0),
        [yearRecords, boys],
    );
    const collected = paidMonths * config.fee;
    const outstanding = boys.length * config.yearFee - collected;
    const doneBoys = boys.filter(
        (boy) => (yearRecords[String(boy.n)] ?? []).length >= config.months.length,
    ).length;

    const activeBoy =
        (selectedBoy !== null ? boys.find((b) => b.n === selectedBoy) : null) ?? visibleBoys[0] ?? null;

    return (
        <div className="app-root" lang="ar" dir="rtl">
            <header className="app-header">
                <div className="app-header-inner">
                    <div className="app-brand">
                        <span className="app-brand-icon">
                            <Stars size={22} />
                        </span>
                        <div>
                            <h1 className="app-brand-title">فريق أشبال</h1>
                            <p className="app-brand-sub">
                                اشتراك {year} • {config.fee} جنيه / شهر
                            </p>
                        </div>
                    </div>

                    <div className="app-header-actions">
                        {!admin && years.length > 1 ? (
                            <select
                                className="app-year-dropdown"
                                aria-label="اختر السنة"
                                value={year}
                                onChange={(e) => handleYearChange(e.target.value)}
                            >
                                {years.map((y) => (
                                    <option key={y} value={y}>
                                        سنة {y}
                                    </option>
                                ))}
                            </select>
                        ) : null}

                        {admin ? (
                            <button type="button" className="app-header-btn is-admin" onClick={handleLogout}>
                                خروج القائد
                            </button>
                        ) : (
                            <button
                                type="button"
                                className="app-header-btn"
                                onClick={() => setShowLogin(true)}
                            >
                                دخول القائد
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
                    <AdminDashboard
                        year={year}
                        years={years}
                        onYearChange={handleYearChange}
                        onAddYear={handleAddYear}
                        onDeleteYear={handleDeleteYear}
                        collected={collected}
                        outstanding={outstanding}
                        paidMonths={paidMonths}
                        totalMonths={boys.length * config.months.length}
                        doneBoys={doneBoys}
                        boysCount={boys.length}
                        pendingCount={pendingRequests.length}
                        activeTab={adminTab}
                        onTabChange={setAdminTab}
                    />
                ) : null}

                {loading ? (
                    <div className="app-card-box">
                        <p className="app-empty">جاري تحميل بيانات الفريق...</p>
                    </div>
                ) : admin && adminTab === 'pending' ? (
                    <div className="app-card-box">
                        <PendingPanel
                            requests={pendingRequests}
                            months={config.months}
                            onApprove={handleApprovePending}
                            onReject={handleRejectPending}
                        />
                    </div>
                ) : admin && adminTab === 'roster' ? (
                    <div className="app-card-box">
                        <RosterManager
                            boys={boys}
                            onAdd={handleAddBoy}
                            onRename={handleRenameBoy}
                            onDelete={handleDeleteBoy}
                        />
                    </div>
                ) : admin && adminTab === 'backup' ? (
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
                        />

                        {activeBoy ? (
                            <BoyDetail
                                boy={activeBoy}
                                paid={yearRecords[String(activeBoy.n)] ?? []}
                                pending={yearPending[String(activeBoy.n)] ?? []}
                                picked={picks[String(activeBoy.n)] ?? []}
                                admin={admin}
                                year={year}
                                fee={config.fee}
                                months={config.months}
                                instapayUrl={config.instapayUrl}
                                onToggle={(month) => handleToggleMonth(activeBoy.n, month)}
                                onSubmitPending={(pickedMonths, note) =>
                                    handleSubmitPending(activeBoy.n, pickedMonths, note)
                                }
                                onBack={() => setMobileDetailOpen(false)}
                            />
                        ) : (
                            <section className="app-detail-panel">
                                <p className="app-empty">اختر اسم الشبل من القائمة.</p>
                            </section>
                        )}
                    </div>
                )}
            </main>

            {showLogin && !admin ? (
                <LoginDialog onLogin={handleLogin} onClose={() => setShowLogin(false)} />
            ) : null}
        </div>
    );
}
