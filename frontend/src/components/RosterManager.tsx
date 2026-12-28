import { useState, type ChangeEvent, type FormEvent } from 'react';
import type { Boy } from '../types';
import { Field } from './Field';

const MAX_AVATAR_BYTES = 2 * 1024 * 1024;

export interface BoyUpdateInput {
    name: string;
    phone1: string;
    phone2: string;
    avatarDataUrl?: string;
}

export function RosterManager({
    boys,
    onAdd,
    onUpdate,
    onDelete,
}: {
    boys: Boy[];
    onAdd: (name: string) => Promise<void>;
    onUpdate: (boyNumber: number, input: BoyUpdateInput) => Promise<void>;
    onDelete: (boyNumber: number) => Promise<void>;
}) {
    const [newName, setNewName] = useState('');
    const [note, setNote] = useState('');
    const [editing, setEditing] = useState<number | null>(null);
    const [editName, setEditName] = useState('');
    const [editPhone1, setEditPhone1] = useState('');
    const [editPhone2, setEditPhone2] = useState('');
    const [editAvatarDataUrl, setEditAvatarDataUrl] = useState('');
    const [confirmDelete, setConfirmDelete] = useState<number | null>(null);
    const [busy, setBusy] = useState(false);

    async function handleAdd(e: FormEvent) {
        e.preventDefault();
        const clean = newName.trim();
        if (!clean) {
            setNote('اكتب اسم الفرد الأول.');
            return;
        }
        setBusy(true);
        try {
            await onAdd(clean);
            setNewName('');
            setNote('تمت الإضافة.');
        } catch (err) {
            setNote(err instanceof Error ? err.message : 'حصل خطأ.');
        } finally {
            setBusy(false);
        }
    }

    function startEdit(boy: Boy) {
        setEditing(boy.n);
        setConfirmDelete(null);
        setEditName(boy.name);
        setEditPhone1(boy.phone1 ?? '');
        setEditPhone2(boy.phone2 ?? '');
        setEditAvatarDataUrl('');
        setNote('');
    }

    function handleAvatarPick(e: ChangeEvent<HTMLInputElement>) {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        if (file.size > MAX_AVATAR_BYTES) {
            setNote('حجم الصورة كبير (الحد الأقصى 2 ميجا).');
            return;
        }
        const reader = new FileReader();
        reader.onload = () => {
            if (typeof reader.result === 'string') {
                setEditAvatarDataUrl(reader.result);
            }
        };
        reader.readAsDataURL(file);
    }

    async function handleSaveEdit(boyNumber: number) {
        const clean = editName.trim();
        if (!clean) {
            setNote('اكتب الاسم الأول.');
            return;
        }
        setBusy(true);
        setNote('');
        try {
            await onUpdate(boyNumber, {
                name: clean,
                phone1: editPhone1.trim(),
                phone2: editPhone2.trim(),
                avatarDataUrl: editAvatarDataUrl || undefined,
            });
            setEditing(null);
            setEditAvatarDataUrl('');
            setNote('تم حفظ التعديلات.');
        } catch (err) {
            setNote(err instanceof Error ? err.message : 'حصل خطأ أثناء الحفظ.');
        } finally {
            setBusy(false);
        }
    }

    async function handleDelete(boyNumber: number) {
        setBusy(true);
        try {
            await onDelete(boyNumber);
            setConfirmDelete(null);
            setNote('تم الحذف.');
        } catch (err) {
            setNote(err instanceof Error ? err.message : 'حصل خطأ.');
        } finally {
            setBusy(false);
        }
    }

    return (
        <div className="app-roster-mgr">
            <form className="app-inline-form" onSubmit={handleAdd}>
                <Field
                    label="إضافة فرد جديد"
                    value={newName}
                    onChange={setNewName}
                    placeholder="اكتب اسم الفرد..."
                />
                <button type="submit" className="app-btn-primary" disabled={busy}>
                    إضافة
                </button>
            </form>
            {note ? <p className="app-ok-note">{note}</p> : null}

            <div className="app-roster-list">
                {boys.map((boy) => {
                    const isEditing = editing === boy.n;
                    const previewSrc = isEditing && editAvatarDataUrl ? editAvatarDataUrl : boy.avatarUrl;
                    return (
                        <div key={boy.n} className={`app-roster-item${isEditing ? ' is-editing' : ''}`}>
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
                                    <input
                                        className="app-input"
                                        value={editName}
                                        onChange={(e) => setEditName(e.target.value)}
                                        placeholder="الاسم"
                                        aria-label="الاسم"
                                    />
                                    <div className="app-roster-phones">
                                        <input
                                            className="app-input"
                                            type="tel"
                                            dir="ltr"
                                            value={editPhone1}
                                            onChange={(e) => setEditPhone1(e.target.value)}
                                            placeholder="رقم تليفون 1"
                                            aria-label="رقم تليفون 1"
                                        />
                                        <input
                                            className="app-input"
                                            type="tel"
                                            dir="ltr"
                                            value={editPhone2}
                                            onChange={(e) => setEditPhone2(e.target.value)}
                                            placeholder="رقم تليفون 2 (اختياري)"
                                            aria-label="رقم تليفون 2"
                                        />
                                    </div>
                                    <div className="app-roster-edit-actions">
                                        <label className="app-receipt-label">
                                            <input
                                                type="file"
                                                accept="image/png,image/jpeg,image/webp"
                                                onChange={handleAvatarPick}
                                            />
                                            <span>{editAvatarDataUrl ? 'تم اختيار صورة ✓' : 'تغيير الصورة'}</span>
                                        </label>
                                        <button
                                            type="button"
                                            className="app-btn-primary is-sm"
                                            disabled={busy}
                                            onClick={() => handleSaveEdit(boy.n)}
                                        >
                                            {busy ? 'جاري الحفظ...' : 'حفظ'}
                                        </button>
                                        <button
                                            type="button"
                                            className="app-btn-ghost is-sm"
                                            onClick={() => {
                                                setEditing(null);
                                                setEditAvatarDataUrl('');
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
                                        onClick={() => setConfirmDelete(null)}
                                    >
                                        إلغاء
                                    </button>
                                </div>
                            ) : (
                                <>
                                    <div className="app-roster-meta">
                                        <span className="app-roster-name">{boy.name}</span>
                                        {boy.phone1 ? (
                                            <span className="app-roster-phone" dir="ltr">
                                                {boy.phone1}
                                                {boy.phone2 ? ` • ${boy.phone2}` : ''}
                                            </span>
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
                                            onClick={() => setConfirmDelete(boy.n)}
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
        </div>
    );
}
