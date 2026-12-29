import { useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import type { Boy } from '../types';
import { normalize } from '../utils/format';

const MAX_AVATAR_BYTES = 2 * 1024 * 1024;

export interface BoyFormInput {
    name: string;
    phone1: string;
    phone2: string;
    address: string;
    birthDate: string;
    confessionFather: string;
    notes: string;
    avatarDataUrl?: string;
}

export type BoyUpdateInput = BoyFormInput;

const EMPTY_FORM: BoyFormInput = {
    name: '',
    phone1: '',
    phone2: '',
    address: '',
    birthDate: '',
    confessionFather: '',
    notes: '',
    avatarDataUrl: undefined,
};

function matchesRosterQuery(boy: Boy, rawQuery: string): boolean {
    const q = normalize(rawQuery).toLowerCase();
    if (!q) return true;
    const haystack = normalize(
        [
            String(boy.n),
            boy.name,
            boy.phone1 ?? '',
            boy.phone2 ?? '',
            boy.address ?? '',
            boy.confessionFather ?? '',
        ].join(' '),
    ).toLowerCase();
    const tokens = q.split(' ').filter(Boolean);
    return tokens.every((token) => haystack.includes(token));
}

function telHref(phone: string): string {
    return `tel:${phone.replace(/\s+/g, '')}`;
}

export function RosterManager({
    boys,
    onAdd,
    onUpdate,
    onDelete,
}: {
    boys: Boy[];
    onAdd: (input: BoyFormInput) => Promise<void>;
    onUpdate: (boyNumber: number, input: BoyFormInput) => Promise<void>;
    onDelete: (boyNumber: number) => Promise<void>;
}) {
    const [searchQuery, setSearchQuery] = useState('');
    const [showAddForm, setShowAddForm] = useState(false);
    const [addForm, setAddForm] = useState<BoyFormInput>(EMPTY_FORM);

    const [editing, setEditing] = useState<number | null>(null);
    const [editForm, setEditForm] = useState<BoyFormInput>(EMPTY_FORM);

    const [confirmDelete, setConfirmDelete] = useState<number | null>(null);
    const [busy, setBusy] = useState(false);
    const [okNote, setOkNote] = useState('');
    const [errNote, setErrNote] = useState('');

    const filteredBoys = useMemo(() => {
        if (!searchQuery.trim()) return boys;
        return boys.filter((boy) => matchesRosterQuery(boy, searchQuery));
    }, [boys, searchQuery]);

    function readAvatarFile(e: ChangeEvent<HTMLInputElement>, onLoaded: (dataUrl: string) => void) {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        if (file.size > MAX_AVATAR_BYTES) {
            setOkNote('');
            setErrNote('حجم الصورة كبير (الحد الأقصى 2 ميجا).');
            return;
        }
        const reader = new FileReader();
        reader.onload = () => {
            if (typeof reader.result === 'string') {
                setErrNote('');
                onLoaded(reader.result);
            }
        };
        reader.readAsDataURL(file);
    }

    async function handleAdd(e: FormEvent) {
        e.preventDefault();
        setOkNote('');
        setErrNote('');
        const cleanName = addForm.name.trim();
        if (!cleanName) {
            setErrNote('اكتب اسم الشبل الأول.');
            return;
        }
        setBusy(true);
        try {
            await onAdd({
                name: cleanName,
                phone1: addForm.phone1.trim(),
                phone2: addForm.phone2.trim(),
                address: addForm.address.trim(),
                birthDate: addForm.birthDate.trim(),
                confessionFather: addForm.confessionFather.trim(),
                notes: addForm.notes.trim(),
                avatarDataUrl: addForm.avatarDataUrl || undefined,
            });
            setAddForm(EMPTY_FORM);
            setShowAddForm(false);
            setOkNote(`تم إضافة الشبل «${cleanName}» بنجاح.`);
        } catch (err) {
            setErrNote(err instanceof Error ? err.message : 'حصل خطأ أثناء الإضافة.');
        } finally {
            setBusy(false);
        }
    }

    function startEdit(boy: Boy) {
        setEditing(boy.n);
        setConfirmDelete(null);
        setOkNote('');
        setErrNote('');
        setEditForm({
            name: boy.name,
            phone1: boy.phone1 ?? '',
            phone2: boy.phone2 ?? '',
            address: boy.address ?? '',
            birthDate: boy.birthDate ?? '',
            confessionFather: boy.confessionFather ?? '',
            notes: boy.notes ?? '',
            avatarDataUrl: undefined,
        });
    }

    async function handleSaveEdit(boyNumber: number) {
        setOkNote('');
        setErrNote('');
        const cleanName = editForm.name.trim();
        if (!cleanName) {
            setErrNote('اكتب الاسم الأول.');
            return;
        }
        setBusy(true);
        try {
            await onUpdate(boyNumber, {
                name: cleanName,
                phone1: editForm.phone1.trim(),
                phone2: editForm.phone2.trim(),
                address: editForm.address.trim(),
                birthDate: editForm.birthDate.trim(),
                confessionFather: editForm.confessionFather.trim(),
                notes: editForm.notes.trim(),
                avatarDataUrl: editForm.avatarDataUrl || undefined,
            });
            setEditing(null);
            setEditForm(EMPTY_FORM);
            setOkNote('تم حفظ التعديلات بنجاح.');
        } catch (err) {
            setErrNote(err instanceof Error ? err.message : 'حصل خطأ أثناء الحفظ.');
        } finally {
            setBusy(false);
        }
    }

    async function handleDelete(boyNumber: number) {
        setOkNote('');
        setErrNote('');
        setBusy(true);
        try {
            await onDelete(boyNumber);
            setConfirmDelete(null);
            setOkNote('تم حذف الشبل.');
        } catch (err) {
            setErrNote(err instanceof Error ? err.message : 'حصل خطأ أثناء الحذف.');
        } finally {
            setBusy(false);
        }
    }

    return (
        <div className="app-roster-mgr">
            <div className="app-panel-head">
                <div>
                    <h2 className="app-panel-title">إدارة الفريق ({boys.length} شبل)</h2>
                    <p className="app-panel-sub">
                        إضافة وتعديل بيانات الأولاد، الصور، العناوين، تواريخ الميلاد، وأرقام التواصل
                    </p>
                </div>
                <button
                    type="button"
                    className="app-btn-primary"
                    aria-expanded={showAddForm}
                    onClick={() => {
                        setShowAddForm((prev) => !prev);
                        setOkNote('');
                        setErrNote('');
                    }}
                >
                    {showAddForm ? 'إغلاق الإضافة' : '+ إضافة شبل جديد'}
                </button>
            </div>

            {showAddForm ? (
                <form className="app-roster-add-card" onSubmit={handleAdd}>
                    <h3 className="app-settings-sub-title">إضافة شبل جديد</h3>
                    <div className="app-roster-grid-fields">
                        <label className="app-field">
                            <span>الاسم *</span>
                            <input
                                className="app-input"
                                type="text"
                                required
                                value={addForm.name}
                                onChange={(e) => setAddForm((prev) => ({ ...prev, name: e.target.value }))}
                                placeholder="اسم الشبل بالكامل..."
                                disabled={busy}
                            />
                        </label>
                        <label className="app-field">
                            <span>تاريخ الميلاد</span>
                            <input
                                className="app-input"
                                type="text"
                                value={addForm.birthDate}
                                onChange={(e) => setAddForm((prev) => ({ ...prev, birthDate: e.target.value }))}
                                placeholder="مثل 15/06/2015"
                                disabled={busy}
                            />
                        </label>
                        <label className="app-field">
                            <span>رقم تليفون 1</span>
                            <input
                                className="app-input"
                                type="tel"
                                dir="ltr"
                                value={addForm.phone1}
                                onChange={(e) => setAddForm((prev) => ({ ...prev, phone1: e.target.value }))}
                                placeholder="01xxxxxxxxx"
                                disabled={busy}
                            />
                        </label>
                        <label className="app-field">
                            <span>رقم تليفون 2</span>
                            <input
                                className="app-input"
                                type="tel"
                                dir="ltr"
                                value={addForm.phone2}
                                onChange={(e) => setAddForm((prev) => ({ ...prev, phone2: e.target.value }))}
                                placeholder="01xxxxxxxxx (اختياري)"
                                disabled={busy}
                            />
                        </label>
                        <label className="app-field">
                            <span>العنوان</span>
                            <input
                                className="app-input"
                                type="text"
                                value={addForm.address}
                                onChange={(e) => setAddForm((prev) => ({ ...prev, address: e.target.value }))}
                                placeholder="العنوان بالتفصيل..."
                                disabled={busy}
                            />
                        </label>
                        <label className="app-field">
                            <span>أب الاعتراف</span>
                            <input
                                className="app-input"
                                type="text"
                                value={addForm.confessionFather}
                                onChange={(e) =>
                                    setAddForm((prev) => ({ ...prev, confessionFather: e.target.value }))
                                }
                                placeholder="اسم أب الاعتراف..."
                                disabled={busy}
                            />
                        </label>
                    </div>

                    <label className="app-field">
                        <span>ملاحظات</span>
                        <textarea
                            className="app-input"
                            rows={2}
                            value={addForm.notes}
                            onChange={(e) => setAddForm((prev) => ({ ...prev, notes: e.target.value }))}
                            placeholder="أي ملاحظات صحية أو إدارية..."
                            disabled={busy}
                        />
                    </label>

                    <div className="app-roster-edit-actions">
                        {addForm.avatarDataUrl ? (
                            <img
                                className="app-row-avatar"
                                src={addForm.avatarDataUrl}
                                alt="معاينة صورة الشبل"
                            />
                        ) : null}
                        <label className="app-receipt-label">
                            <input
                                type="file"
                                accept="image/png,image/jpeg,image/webp"
                                disabled={busy}
                                onChange={(e) =>
                                    readAvatarFile(e, (dataUrl) =>
                                        setAddForm((prev) => ({ ...prev, avatarDataUrl: dataUrl })),
                                    )
                                }
                            />
                            <span>{addForm.avatarDataUrl ? 'تم اختيار صورة ✓ (تغيير)' : 'اختيار صورة الشبل'}</span>
                        </label>
                        {addForm.avatarDataUrl ? (
                            <button
                                type="button"
                                className="app-btn-ghost is-sm"
                                disabled={busy}
                                onClick={() => setAddForm((prev) => ({ ...prev, avatarDataUrl: undefined }))}
                            >
                                إزالة الصورة
                            </button>
                        ) : null}
                        <button type="submit" className="app-btn-primary is-sm" disabled={busy}>
                            {busy ? 'جارٍ الإضافة...' : 'حفظ الشبل'}
                        </button>
                        <button
                            type="button"
                            className="app-btn-ghost is-sm"
                            disabled={busy}
                            onClick={() => {
                                setAddForm(EMPTY_FORM);
                                setShowAddForm(false);
                                setErrNote('');
                            }}
                        >
                            إلغاء
                        </button>
                    </div>
                </form>
            ) : null}

            <div className="app-roster-toolbar">
                <input
                    className="app-search"
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="ابحث بالاسم، رقم التليفون، العنوان، أو أب الاعتراف..."
                    aria-label="بحث في الفريق"
                />
            </div>

            {okNote ? <p className="app-ok-note">{okNote}</p> : null}
            {errNote ? <p className="app-warn-note">{errNote}</p> : null}

            {filteredBoys.length === 0 ? (
                <p className="app-empty">
                    {searchQuery.trim()
                        ? 'مفيش شبل مطابق لنتائج البحث.'
                        : 'لا يوجد أشبال مسجلون حالياً.'}
                </p>
            ) : (
                <div className="app-roster-list">
                    {filteredBoys.map((boy) => {
                        const isEditing = editing === boy.n;
                        const previewSrc =
                            isEditing && editForm.avatarDataUrl ? editForm.avatarDataUrl : boy.avatarUrl;
                        const hasDetails = Boolean(
                            boy.phone1 ||
                                boy.phone2 ||
                                boy.address ||
                                boy.birthDate ||
                                boy.confessionFather ||
                                boy.notes,
                        );

                        return (
                            <div
                                key={boy.n}
                                className={`app-roster-item app-roster-card${isEditing ? ' is-editing' : ''}`}
                            >
                                {previewSrc ? (
                                    <img
                                        className="app-row-avatar"
                                        src={previewSrc}
                                        alt={boy.name}
                                        loading="lazy"
                                    />
                                ) : (
                                    <span className="app-avatar-fallback" aria-hidden="true">
                                        {boy.name.trim().charAt(0)}
                                    </span>
                                )}

                                {isEditing ? (
                                    <div className="app-roster-edit-form">
                                        <div className="app-roster-grid-fields">
                                            <label className="app-field">
                                                <span>الاسم *</span>
                                                <input
                                                    className="app-input"
                                                    type="text"
                                                    value={editForm.name}
                                                    onChange={(e) =>
                                                        setEditForm((prev) => ({ ...prev, name: e.target.value }))
                                                    }
                                                    placeholder="الاسم"
                                                    aria-label="الاسم"
                                                    disabled={busy}
                                                />
                                            </label>
                                            <label className="app-field">
                                                <span>تاريخ الميلاد</span>
                                                <input
                                                    className="app-input"
                                                    type="text"
                                                    value={editForm.birthDate}
                                                    onChange={(e) =>
                                                        setEditForm((prev) => ({
                                                            ...prev,
                                                            birthDate: e.target.value,
                                                        }))
                                                    }
                                                    placeholder="مثل 15/06/2015"
                                                    aria-label="تاريخ الميلاد"
                                                    disabled={busy}
                                                />
                                            </label>
                                            <label className="app-field">
                                                <span>رقم تليفون 1</span>
                                                <input
                                                    className="app-input"
                                                    type="tel"
                                                    dir="ltr"
                                                    value={editForm.phone1}
                                                    onChange={(e) =>
                                                        setEditForm((prev) => ({ ...prev, phone1: e.target.value }))
                                                    }
                                                    placeholder="رقم تليفون 1"
                                                    aria-label="رقم تليفون 1"
                                                    disabled={busy}
                                                />
                                            </label>
                                            <label className="app-field">
                                                <span>رقم تليفون 2</span>
                                                <input
                                                    className="app-input"
                                                    type="tel"
                                                    dir="ltr"
                                                    value={editForm.phone2}
                                                    onChange={(e) =>
                                                        setEditForm((prev) => ({ ...prev, phone2: e.target.value }))
                                                    }
                                                    placeholder="رقم تليفون 2 (اختياري)"
                                                    aria-label="رقم تليفون 2"
                                                    disabled={busy}
                                                />
                                            </label>
                                            <label className="app-field">
                                                <span>العنوان</span>
                                                <input
                                                    className="app-input"
                                                    type="text"
                                                    value={editForm.address}
                                                    onChange={(e) =>
                                                        setEditForm((prev) => ({
                                                            ...prev,
                                                            address: e.target.value,
                                                        }))
                                                    }
                                                    placeholder="العنوان..."
                                                    aria-label="العنوان"
                                                    disabled={busy}
                                                />
                                            </label>
                                            <label className="app-field">
                                                <span>أب الاعتراف</span>
                                                <input
                                                    className="app-input"
                                                    type="text"
                                                    value={editForm.confessionFather}
                                                    onChange={(e) =>
                                                        setEditForm((prev) => ({
                                                            ...prev,
                                                            confessionFather: e.target.value,
                                                        }))
                                                    }
                                                    placeholder="أب الاعتراف..."
                                                    aria-label="أب الاعتراف"
                                                    disabled={busy}
                                                />
                                            </label>
                                        </div>

                                        <label className="app-field">
                                            <span>ملاحظات</span>
                                            <textarea
                                                className="app-input"
                                                rows={2}
                                                value={editForm.notes}
                                                onChange={(e) =>
                                                    setEditForm((prev) => ({ ...prev, notes: e.target.value }))
                                                }
                                                placeholder="ملاحظات..."
                                                aria-label="ملاحظات"
                                                disabled={busy}
                                            />
                                        </label>

                                        <div className="app-roster-edit-actions">
                                            <label className="app-receipt-label">
                                                <input
                                                    type="file"
                                                    accept="image/png,image/jpeg,image/webp"
                                                    disabled={busy}
                                                    onChange={(e) =>
                                                        readAvatarFile(e, (dataUrl) =>
                                                            setEditForm((prev) => ({
                                                                ...prev,
                                                                avatarDataUrl: dataUrl,
                                                            })),
                                                        )
                                                    }
                                                />
                                                <span>
                                                    {editForm.avatarDataUrl ? 'تم اختيار صورة ✓' : 'تغيير الصورة'}
                                                </span>
                                            </label>
                                            <button
                                                type="button"
                                                className="app-btn-primary is-sm"
                                                disabled={busy}
                                                onClick={() => handleSaveEdit(boy.n)}
                                            >
                                                {busy ? 'جارٍ الحفظ...' : 'حفظ'}
                                            </button>
                                            <button
                                                type="button"
                                                className="app-btn-ghost is-sm"
                                                disabled={busy}
                                                onClick={() => {
                                                    setEditing(null);
                                                    setEditForm(EMPTY_FORM);
                                                    setErrNote('');
                                                }}
                                            >
                                                إلغاء
                                            </button>
                                        </div>
                                    </div>
                                ) : confirmDelete === boy.n ? (
                                    <div className="app-roster-edit">
                                        <span className="app-warn-note">حذف «{boy.name}»؟</span>
                                        <button
                                            type="button"
                                            className="app-btn-danger is-sm"
                                            disabled={busy}
                                            onClick={() => handleDelete(boy.n)}
                                        >
                                            تأكيد
                                        </button>
                                        <button
                                            type="button"
                                            className="app-btn-ghost is-sm"
                                            disabled={busy}
                                            onClick={() => setConfirmDelete(null)}
                                        >
                                            إلغاء
                                        </button>
                                    </div>
                                ) : (
                                    <>
                                        <div className="app-roster-meta">
                                            <div className="app-roster-name-row">
                                                <span className="app-roster-num">#{boy.n}</span>
                                                <span className="app-roster-name">{boy.name}</span>
                                            </div>
                                            {hasDetails ? (
                                                <div className="app-roster-details">
                                                    {boy.phone1 || boy.phone2 ? (
                                                        <div className="app-roster-detail-line">
                                                            <strong>التليفون:</strong>{' '}
                                                            <span className="app-roster-phone" dir="ltr">
                                                                {boy.phone1 ? (
                                                                    <a href={telHref(boy.phone1)}>{boy.phone1}</a>
                                                                ) : null}
                                                                {boy.phone1 && boy.phone2 ? ' • ' : null}
                                                                {boy.phone2 ? (
                                                                    <a href={telHref(boy.phone2)}>{boy.phone2}</a>
                                                                ) : null}
                                                            </span>
                                                        </div>
                                                    ) : null}
                                                    {boy.address ? (
                                                        <div className="app-roster-detail-line">
                                                            <strong>العنوان:</strong> <span>{boy.address}</span>
                                                        </div>
                                                    ) : null}
                                                    {boy.birthDate ? (
                                                        <div className="app-roster-detail-line">
                                                            <strong>تاريخ الميلاد:</strong>{' '}
                                                            <span>{boy.birthDate}</span>
                                                        </div>
                                                    ) : null}
                                                    {boy.confessionFather ? (
                                                        <div className="app-roster-detail-line">
                                                            <strong>أب الاعتراف:</strong>{' '}
                                                            <span>{boy.confessionFather}</span>
                                                        </div>
                                                    ) : null}
                                                    {boy.notes ? (
                                                        <div className="app-roster-detail-line">
                                                            <strong>ملاحظات:</strong> <span>{boy.notes}</span>
                                                        </div>
                                                    ) : null}
                                                </div>
                                            ) : null}
                                        </div>
                                        <div className="app-roster-actions">
                                            <button
                                                type="button"
                                                className="app-btn-ghost is-sm"
                                                onClick={() => startEdit(boy)}
                                            >
                                                تعديل
                                            </button>
                                            <button
                                                type="button"
                                                className="app-btn-ghost is-sm is-danger"
                                                onClick={() => {
                                                    setConfirmDelete(boy.n);
                                                    setEditing(null);
                                                }}
                                            >
                                                حذف
                                            </button>
                                        </div>
                                    </>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
