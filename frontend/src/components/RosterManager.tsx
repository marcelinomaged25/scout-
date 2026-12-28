import { useState } from 'react';
import type { Boy } from '../types';
import { Field } from './Field';

export function RosterManager({
    boys,
    onAdd,
    onRename,
    onDelete,
}: {
    boys: Boy[];
    onAdd: (name: string) => Promise<void>;
    onRename: (boyNumber: number, name: string) => Promise<void>;
    onDelete: (boyNumber: number) => Promise<void>;
}) {
    const [newName, setNewName] = useState('');
    const [note, setNote] = useState('');
    const [renaming, setRenaming] = useState<number | null>(null);
    const [renameText, setRenameText] = useState('');
    const [confirmDelete, setConfirmDelete] = useState<number | null>(null);
    const [busy, setBusy] = useState(false);

    async function handleAdd(e: React.FormEvent) {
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

    async function handleRename(boyNumber: number) {
        const clean = renameText.trim();
        if (!clean) return;
        setBusy(true);
        try {
            await onRename(boyNumber, clean);
            setRenaming(null);
            setNote('تم تعديل الاسم.');
        } catch (err) {
            setNote(err instanceof Error ? err.message : 'حصل خطأ.');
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
                {boys.map((boy) => (
                    <div key={boy.n} className="app-roster-item">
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
                        {renaming === boy.n ? (
                            <div className="app-roster-edit">
                                <input
                                    className="app-input-sm"
                                    value={renameText}
                                    onChange={(e) => setRenameText(e.target.value)}
                                    aria-label="الاسم الجديد"
                                />
                                <button
                                    type="button"
                                    className="app-btn-primary is-sm"
                                    disabled={busy}
                                    onClick={() => handleRename(boy.n)}
                                >
                                    حفظ
                                </button>
                                <button
                                    type="button"
                                    className="app-btn-ghost is-sm"
                                    onClick={() => setRenaming(null)}
                                >
                                    إلغاء
                                </button>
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
                                <span className="app-roster-name">{boy.name}</span>
                                <div className="app-roster-actions">
                                    <button
                                        type="button"
                                        className="app-btn-ghost is-sm"
                                        onClick={() => {
                                            setRenaming(boy.n);
                                            setRenameText(boy.name);
                                        }}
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
                ))}
            </div>
        </div>
    );
}
