import React from 'react';
import { useAccount } from '../../context/AccountContext';
import './account.css';

/* Settings > Account & sync control (AUTH-1). Signed out: two buttons. Signed in: the email and Sign out. */
const AccountRow = () => {
    const { status, available, openAccount, signOut } = useAccount();
    const [busy, setBusy] = React.useState(false);
    const out = async () => { setBusy(true); try { await signOut(); } finally { setBusy(false); } };
    if (!available) return <span className="acc-settings-email">Available in the desktop app</span>;
    if (status.signedIn) {
        return (
            <span className="acc-settings">
                <span className="acc-settings-email" title={status.email || ''}>{status.email}</span>
                <button type="button" className="acc-btn acc-btn-ghost acc-btn-sm" onClick={out} disabled={busy}>Sign out</button>
            </span>
        );
    }
    return (
        <span className="acc-settings">
            <button type="button" className="acc-btn acc-btn-ghost acc-btn-sm" onClick={() => openAccount('signup')}>Create account</button>
            <button type="button" className="acc-btn acc-btn-primary acc-btn-sm" onClick={() => openAccount('signin')}>Sign in</button>
        </span>
    );
};

export default AccountRow;
