import type { Boy, YearRecords } from '../types';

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
}) {
    return (
        <aside className="app-list-panel" aria-label="قائمة الفريق">
            <div className="app-list-controls">
                <input
                    className="app-search"
                    type="search"
                    placeholder={`ابحث بالاسم أو الرقم (${totalBoys} شبل)...`}
                    aria-label="ابحث باسم الشبل"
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
            </div>

            {boys.length === 0 ? (
                <p className="app-empty">مفيش شبل مطابق للبحث.</p>
            ) : (
                <div className="app-list" role="listbox" aria-label="أسماء الفريق">
                    {boys.map((boy) => {
                        const paidCount = (yearRecords[String(boy.n)] ?? []).length;
                        const left = monthsCount - paidCount;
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
                                <span className="app-row-num">{boy.n}</span>
                                <span className="app-row-info">
                                    <strong className="app-row-name">{boy.name}</strong>
                                    <span className="app-row-sub">
                                        {paidCount} من {monthsCount} شهر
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
