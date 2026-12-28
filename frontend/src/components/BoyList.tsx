import type { Boy, YearRecords } from '../types';
import { getDueScopeCount } from '../utils/format';

const FILTERS = [
    { value: 'all', label: 'الكل' },
    { value: 'due', label: 'عليه باقي' },
    { value: 'done', label: 'مكتمل' },
];

export function BoyList({
    boys,
    totalBoys,
    yearRecords,
    query,
    onQueryChange,
    filter,
    onFilterChange,
    selectedBoy,
    onSelect,
    fee,
    monthsCount,
    openMonthsCount,
    months,
    unpaidMonth = null,
    onUnpaidMonthChange,
    onExportCsv,
}: {
    boys: Boy[];
    totalBoys: number;
    yearRecords: YearRecords;
    query: string;
    onQueryChange: (value: string) => void;
    filter: string;
    onFilterChange: (value: string) => void;
    selectedBoy: number | null;
    onSelect: (boyNumber: number) => void;
    fee: number;
    monthsCount: number;
    openMonthsCount: number;
    months?: string[];
    unpaidMonth?: number | null;
    onUnpaidMonthChange?: (month: number | null) => void;
    onExportCsv?: () => void;
}) {
    const showMonthFilter = Boolean(months && onUnpaidMonthChange);
    const showExtraRow = showMonthFilter || Boolean(onExportCsv);

    return (
        <aside className="app-list-panel" aria-label="قائمة الفريق">
            <div className="app-list-controls">
                <input
                    className="app-search"
                    type="search"
                    placeholder={`ابحث باسم الفرد (${totalBoys} فرد)...`}
                    aria-label="ابحث باسم الفرد"
                    value={query}
                    onChange={(e) => onQueryChange(e.target.value)}
                />
                <div className="app-filters" role="tablist" aria-label="تصفية القائمة">
                    {FILTERS.map((opt) => (
                        <button
                            key={opt.value}
                            type="button"
                            role="tab"
                            aria-selected={filter === opt.value}
                            className={`app-pill${filter === opt.value ? ' is-active' : ''}`}
                            onClick={() => onFilterChange(opt.value)}
                        >
                            {opt.label}
                        </button>
                    ))}
                </div>
                {showExtraRow ? (
                    <div className="app-list-extra">
                        {months && onUnpaidMonthChange ? (
                            <select
                                className="app-month-filter"
                                aria-label="تصفية حسب شهر غير مدفوع"
                                value={unpaidMonth ?? ''}
                                onChange={(e) => {
                                    const val = e.target.value;
                                    onUnpaidMonthChange(val === '' ? null : Number(val));
                                }}
                            >
                                <option value="">كل الشهور</option>
                                {months.map((monthName, idx) => (
                                    <option key={idx} value={idx}>
                                        لم يدفع {monthName}
                                    </option>
                                ))}
                            </select>
                        ) : null}
                        {onExportCsv ? (
                            <button
                                type="button"
                                className="app-btn-ghost is-sm"
                                onClick={onExportCsv}
                            >
                                تصدير Excel
                            </button>
                        ) : null}
                    </div>
                ) : null}
            </div>

            {boys.length === 0 ? (
                <p className="app-empty">مفيش فرد مطابق للبحث.</p>
            ) : (
                <div className="app-list" role="listbox" aria-label="أسماء الفريق">
                    {boys.map((boy) => {
                        const paid = yearRecords[String(boy.n)] ?? [];
                        const paidCount = paid.length;
                        const scopeCount = getDueScopeCount(openMonthsCount, paid, [], monthsCount);
                        const left = Math.max(0, scopeCount - paidCount);
                        const isSelected = selectedBoy === boy.n;

                        return (
                            <button
                                key={boy.n}
                                type="button"
                                role="option"
                                aria-selected={isSelected}
                                className={`app-row${isSelected ? ' is-selected' : ''}`}
                                onClick={() => onSelect(boy.n)}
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
                                    {left === 0 ? 'مكتمل' : `باقي ${left * fee} ج`}
                                </span>
                            </button>
                        );
                    })}
                </div>
            )}
        </aside>
    );
}
