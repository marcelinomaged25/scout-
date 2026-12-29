import { useEffect, useState, type FormEvent } from 'react';

export function LoginDialog({
    onLogin,
    onClose,
}: {
    onLogin: (name: string, password: string) => Promise<void>;
    onClose: () => void;
}) {
    const [name, setName] = useState('');
    const [password, setPassword] = useState('');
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
        const cleanName = name.trim();
        const cleanPassword = password.trim();
        if (!cleanName || !cleanPassword) {
            setNote('اكتب الاسم وكلمة المرور الأول.');
            return;
        }
        setBusy(true);
        setNote('');
        try {
            await onLogin(cleanName, cleanPassword);
        } catch (err) {
            setNote(err instanceof Error ? err.message : 'الاسم أو كلمة المرور مش صحيحة.');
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
                    <h3 id="login-title">دخول الخادم</h3>
                    <button type="button" className="app-modal-close" aria-label="إغلاق" onClick={onClose}>
                        ×
                    </button>
                </div>
                <label className="app-field">
                    <span>الاسم</span>
                    <input
                        className="app-input"
                        type="text"
                        autoComplete="username"
                        placeholder="اكتب اسمك..."
                        value={name}
                        onChange={(event) => setName(event.target.value)}
                        autoFocus
                    />
                </label>
                <label className="app-field">
                    <span>كلمة المرور</span>
                    <input
                        className="app-input"
                        type="password"
                        autoComplete="current-password"
                        placeholder="اكتب كلمة المرور..."
                        value={password}
                        onChange={(event) => setPassword(event.target.value)}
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
