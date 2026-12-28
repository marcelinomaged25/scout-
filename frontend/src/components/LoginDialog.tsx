import { useEffect, useState, type FormEvent } from 'react';

export function LoginDialog({
    onLogin,
    onClose,
}: {
    onLogin: (code: string) => Promise<void>;
    onClose: () => void;
}) {
    const [code, setCode] = useState('');
    const [note, setNote] = useState('');
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        function onKey(event: KeyboardEvent) {
            if (event.key === 'Escape') onClose();
        }
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [onClose]);

    async function handleSubmit(event: FormEvent) {
        event.preventDefault();
        if (!code.trim()) {
            setNote('اكتب كود القائد الأول.');
            return;
        }
        setBusy(true);
        setNote('');
        try {
            await onLogin(code);
        } catch (err) {
            setNote(err instanceof Error ? err.message : 'الكود مش صح.');
            setBusy(false);
        }
    }

    return (
        <div className="app-modal-backdrop" onClick={onClose}>
            <form
                className="app-modal"
                role="dialog"
                aria-modal="true"
                aria-labelledby="login-title"
                onClick={(event) => event.stopPropagation()}
                onSubmit={handleSubmit}
            >
                <div className="app-modal-head">
                    <h3 id="login-title">دخول القائد</h3>
                    <button type="button" className="app-modal-close" aria-label="إغلاق" onClick={onClose}>
                        ×
                    </button>
                </div>
                <label className="app-field">
                    <span>كود القائد</span>
                    <input
                        className="app-input"
                        type="password"
                        value={code}
                        onChange={(event) => setCode(event.target.value)}
                        autoFocus
                    />
                </label>
                {note ? <p className="app-warn-note">{note}</p> : null}
                <button type="submit" className="app-btn-primary" disabled={busy}>
                    {busy ? 'جاري الدخول...' : 'دخول'}
                </button>
            </form>
        </div>
    );
}
