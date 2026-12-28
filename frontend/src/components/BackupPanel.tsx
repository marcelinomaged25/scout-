import { useState } from 'react';
import { api } from '../api/client';
import type { Records } from '../types';
import { Field } from './Field';

export function BackupPanel({ onRestored }: { onRestored: () => Promise<void> }) {
    const [restoreText, setRestoreText] = useState('');
    const [note, setNote] = useState('');
    const [busy, setBusy] = useState(false);

    async function copyBackup() {
        setBusy(true);
        try {
            const { records } = await api.getBackup();
            await navigator.clipboard.writeText(JSON.stringify(records));
            setNote('تم نسخ النسخة الاحتياطية.');
        } catch (err) {
            setNote(err instanceof Error ? err.message : 'تعذر النسخ.');
        } finally {
            setBusy(false);
        }
    }

    async function handleRestore(e: React.FormEvent) {
        e.preventDefault();
        let parsed: Records;
        try {
            parsed = JSON.parse(restoreText) as Records;
        } catch {
            setNote('النص غير صالح.');
            return;
        }
        setBusy(true);
        try {
            await api.restoreBackup(parsed);
            await onRestored();
            setRestoreText('');
            setNote('تم الاسترجاع بنجاح.');
        } catch (err) {
            setNote(err instanceof Error ? err.message : 'تعذر الاسترجاع.');
        } finally {
            setBusy(false);
        }
    }

    return (
        <div className="app-backup">
            <div className="app-backup-row">
                <div>
                    <h3 className="app-sub-title">نسخة احتياطية</h3>
                    <p className="app-hint">انسخ كل سجلات الدفع للاحتفاظ بها أو استرجع نسخة سابقة.</p>
                </div>
                <button type="button" className="app-btn-ghost" disabled={busy} onClick={copyBackup}>
                    نسخ البيانات (JSON)
                </button>
            </div>

            <form className="app-inline-form" onSubmit={handleRestore}>
                <Field
                    label="استرجاع نسخة"
                    value={restoreText}
                    onChange={setRestoreText}
                    placeholder='{"2027":{"1":[0,1]}}'
                />
                <button type="submit" className="app-btn-primary" disabled={busy}>
                    استرجاع
                </button>
            </form>

            {note ? <p className="app-ok-note">{note}</p> : null}
        </div>
    );
}
