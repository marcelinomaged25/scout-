import type { ReactNode } from 'react';
import { money } from '../utils/format';

export type ServantSection = 'hub' | 'subscriptions' | 'team' | 'settings';

interface HubPill {
    label: string;
    tone?: 'default' | 'accent' | 'alert' | 'owner';
}

interface HubModuleCard {
    id: Exclude<ServantSection, 'hub'>;
    className: string;
    title: string;
    description: string;
    icon: ReactNode;
    pills: HubPill[];
    visible: boolean;
}

export function ServantHub({
    year,
    leaderName,
    isOwner,
    boysCount,
    collected,
    netBalance,
    pendingCount,
    remindersCount,
    onSelectSection,
}: {
    year: string;
    leaderName: string;
    isOwner: boolean;
    boysCount: number;
    collected: number;
    netBalance: number;
    pendingCount: number;
    remindersCount: number;
    onSelectSection: (section: Exclude<ServantSection, 'hub'>) => void;
}) {
    const subscriptionPills: HubPill[] = [
        { label: `المحصّل: ${money(collected)}`, tone: 'accent' },
        { label: `صافي الخزنة: ${money(netBalance)}` },
    ];

    if (pendingCount > 0) {
        subscriptionPills.push({ label: `${pendingCount} طلب تأكيد`, tone: 'alert' });
    }

    subscriptionPills.push({
        label: `${remindersCount} تنبيه`,
        tone: remindersCount > 0 ? 'alert' : 'default',
    });

    const modules: HubModuleCard[] = [
        {
            id: 'subscriptions',
            className: 'is-subscriptions',
            title: 'الاشتراكات والخزنة',
            description:
                'تسجيل اشتراكات الأولاد الشهرية، مراجعة طلبات إنستاباي، متابعة الخزنة والمصروفات، والتنبيهات.',
            icon: (
                <svg
                    width="24"
                    height="24"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                >
                    <rect x="2" y="5" width="20" height="14" rx="3" />
                    <path d="M2 10h20" />
                    <path d="M6 15h4" />
                </svg>
            ),
            pills: subscriptionPills,
            visible: true,
        },
        {
            id: 'team',
            className: 'is-team',
            title: 'إدارة الفريق',
            description:
                'بيانات الأولاد الكاملة — إضافة شبل، تعديل الاسم والصورة، أرقام التليفون، العنوان، تاريخ الميلاد، أب الاعتراف والملاحظات.',
            icon: (
                <svg
                    width="24"
                    height="24"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                >
                    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                    <circle cx="9" cy="7" r="4" />
                    <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
                    <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                </svg>
            ),
            pills: [{ label: `${boysCount} شبل مسجّل`, tone: 'accent' }],
            visible: true,
        },
        {
            id: 'settings',
            className: 'is-settings',
            title: 'تليجرام والقادة',
            description:
                'إعدادات إشعارات تليجرام، إضافة وحذف حسابات الخدام (بالاسم وكلمة المرور)، وسجل النشاط.',
            icon: (
                <svg
                    width="24"
                    height="24"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                >
                    <circle cx="12" cy="12" r="3" />
                    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.08a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.08a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
                </svg>
            ),
            pills: [{ label: 'خاص بمارسيلينو فقط', tone: 'owner' }],
            visible: isOwner,
        },
    ];

    const visibleModules = modules.filter((mod) => mod.visible);

    return (
        <section className="app-hub" aria-label="الأقسام الرئيسية">
            <div className="app-hub-hero">
                <div className="app-hub-hero-badges">
                    <span className="app-current-year-badge">سنة {year}</span>
                    {isOwner ? <span className="app-leader-chip">المسؤول الرئيسي</span> : null}
                </div>
                <h2 className="app-hub-title">أهلاً يا {leaderName}</h2>
                <p className="app-hub-sub">اختار القسم اللي عايز تشتغل عليه</p>
            </div>

            <div className="app-hub-grid">
                {visibleModules.map((mod) => (
                    <button
                        key={mod.id}
                        type="button"
                        className={`app-hub-card ${mod.className}`}
                        onClick={() => onSelectSection(mod.id)}
                    >
                        <div className="app-hub-card-top">
                            <span className="app-hub-card-icon">{mod.icon}</span>
                            <span className="app-hub-card-arrow" aria-hidden="true">
                                ←
                            </span>
                        </div>

                        <h3 className="app-hub-card-title">{mod.title}</h3>
                        <p className="app-hub-card-desc">{mod.description}</p>

                        <div className="app-hub-card-pills">
                            {mod.pills.map((pill) => (
                                <span
                                    key={pill.label}
                                    className={`app-hub-pill${pill.tone && pill.tone !== 'default' ? ` is-${pill.tone}` : ''}`}
                                >
                                    {pill.label}
                                </span>
                            ))}
                        </div>
                    </button>
                ))}
            </div>
        </section>
    );
}
