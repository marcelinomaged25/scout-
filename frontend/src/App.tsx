import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, setStoredToken } from './api/client';
import { AdminDashboard, type AdminTab } from './components/AdminDashboard';
import { BackupPanel } from './components/BackupPanel';
import { BoyDetail } from './components/BoyDetail';
import { BoyList } from './components/BoyList';
import { LoginDialog } from './components/LoginDialog';
import { PendingPanel } from './components/PendingPanel';
import { RemindersPanel, type ReminderInterval } from './components/RemindersPanel';
import { RosterManager } from './components/RosterManager';
import { Stars } from './components/Stars';
import type { AppConfig, Boy, PendingRequest, YearRecords } from './types';
import { exportYearToCsv } from './utils/export';
import { DEFAULT_MONTHS, getDueScopeCount, getOpenMonthsCount, matchesBoy, normalize } from './utils/format';
import { buildWhatsAppReminderUrl } from './utils/whatsapp';

type ParentStep = 'welcome' | 'search' | 'detail';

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

    const [parentStep, setParentStep] = useState<ParentStep>('welcome');
    const [parentQuery, setParentQuery] = useState('');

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
            const [boysRes] = await Promise.all([api.getBoys(), loadPendingRequests()]);
            setBoys(boysRes.boys);
        },
        [loadPendingRequests],
    );

    const handleLogout = useCallback(() => {
        setStoredToken(null);
        setAdmin(false);
        setAdminTab('payments');
        setPendingRequests([]);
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
    const collected = paidMonths * config.fee;
    const outstanding = boys.length * config.yearFee - collected;
    const doneBoys = boys.filter(
        (boy) => (yearRecords[String(boy.n)] ?? []).length >= config.months.length,
    ).length;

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
                            if (!admin) {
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
                    <>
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
                            remindersCount={remindersCount}
                            activeTab={adminTab}
                            onTabChange={setAdminTab}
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
                        ) : adminTab === 'roster' ? (
                            <div className="app-card-box">
                                <RosterManager
                                    boys={boys}
                                    onAdd={handleAddBoy}
                                    onRename={handleRenameBoy}
                                    onDelete={handleDeleteBoy}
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
                                        admin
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
                ) : parentStep === 'welcome' ? (
                    <section className="app-welcome">
                        <div className="app-welcome-card">
                            <div className="app-welcome-content">
                                <div className="app-welcome-meta">
                                    <span className="app-welcome-emblem">
                                        <Stars size={48} />
                                    </span>
                                    <span className="app-welcome-tag">سنة {year}</span>
                                </div>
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
                                    src="/images/team-27.jpg"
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
                            ) : !parentCanSearch ? (
                                <p className="app-search-hint">
                                    اكتب حرفين على الأقل من اسم الفرد (أو اسم الأب) عشان يظهرلك.
                                </p>
                            ) : parentMatches.length === 0 ? (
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
