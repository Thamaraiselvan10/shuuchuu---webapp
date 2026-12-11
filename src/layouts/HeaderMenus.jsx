import React, { useEffect, useRef, useState } from 'react';
import FaceAvatar from '../components/Avatar';
import { Bell, BellOff, Check, ChevronRight, Clock, LogIn, Monitor, Moon, Settings as SettingsIcon, Sparkles, Sun, Trees, User, X } from '../components/icons';
import { useAccount } from '../context/AccountContext';
import { differenceInMinutes, formatDistanceToNow } from 'date-fns';
import { LEAF_WORDS } from '../utils/groveRules';
import './headerMenus.css';

/*
 * Header menus: the notification bell and the profile pill, each with its own panel.
 * Briefs: docs/phase-one/briefs/profile-settings.md (header polish), header-brand.md (NAV-2: soft dot, 28 px avatar).
 */

/** Open/close with outside click and Escape; focus returns to the trigger on Escape. */
const usePopover = () => {
    const [open, setOpen] = useState(false);
    const ref = useRef(null);
    const triggerRef = useRef(null);
    useEffect(() => {
        if (!open) return undefined;
        const onDown = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
        const onKey = (e) => { if (e.key === 'Escape') { setOpen(false); triggerRef.current?.focus(); } };
        document.addEventListener('mousedown', onDown);
        document.addEventListener('keydown', onKey);
        return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
    }, [open]);
    return { open, setOpen, ref, triggerRef };
};

/* ---------- Momentum coins (MOM-3) ---------- */

export const CoinPill = ({ balance, level, onOpen }) => (
    <button type="button" className="hd-coins" onClick={onOpen}
        title={`Level ${level.level}: ${level.title}. ${balance} coins. Open Momentum.`}
        aria-label={`${balance} coins, level ${level.level} ${level.title}. Open Momentum`}>
        <span className="hd-coin" aria-hidden="true" />
        <span className="hd-coins-num">{balance}</span>
        <span className="hd-lvl" aria-hidden="true">Lv {level.level}</span>
    </button>
);

/* ---------- Notifications ---------- */


/** One line for a "From your grove" row (plain words, never urgent). */
export const groveLine = (i) => {
    const who = i.name || i.from?.name || 'Someone';
    switch (i.kind) {
        case 'request': return `${who} wants to grow with you.`;
        case 'accepted': return `You're growing with ${who} now.`;
        case 'invite': return `${who} invited you to grow ${i.itemKind === 'habit' ? 'a habit' : 'a goal'} together: ${i.title}.`;
        case 'joined': return `${who} joined what you shared.`;
        case 'leaf': return `${who} sent you a leaf: ${LEAF_WORDS[i.word] || 'Nice one'}.`;
        default: return who;
    }
};

/*
 * grove (SOC-5): { items, offline, busy, onRespond(item, accept), onOpen(item), onDecline(item) (habit and goal invites, SOC-8, SOC-10), onAccept(item) (goal invites), onDismiss(item) } or null.
 * calm: a focus session or quiet hours, so the bell does not shake (the number still counts).
 */
export const NotificationMenu = ({ tasks, messages, enabled, onDismissMessage, onClearMessages, onOpenTasks, onOpenSettings, grove = null, calm = false }) => {
    const { open, setOpen, ref, triggerRef } = usePopover();
    const groveItems = grove?.items || [];
    const count = tasks.length + messages.length + groveItems.length;
    const [ringing, setRinging] = useState(false);
    const prev = useRef(count);

    // One gentle bell shake when something new arrives (not a constant glow).
    useEffect(() => {
        if (count > prev.current && !calm) {
            setRinging(true);
            const t = setTimeout(() => setRinging(false), 900);
            prev.current = count;
            return () => clearTimeout(t);
        }
        prev.current = count;
        return undefined;
    }, [count]);

    const now = new Date();
    const label = count > 0 ? `Notifications, ${count} waiting` : 'Notifications, none waiting';

    return (
        <div className="hd-wrap" ref={ref}>
            <button
                ref={triggerRef}
                type="button"
                className={`hd-bell ${count > 0 ? 'has-items' : ''} ${open ? 'is-open' : ''} ${ringing ? 'is-ringing' : ''}`}
                onClick={() => setOpen(o => !o)}
                aria-label={label}
                aria-haspopup="dialog"
                aria-expanded={open}
            >
                {enabled ? <Bell size={18} strokeWidth={2} /> : <BellOff size={18} strokeWidth={2} />}
                {count > 0 && <span className="hd-dot" aria-hidden="true" />}
            </button>

            {open && (
                <div className="hd-panel hd-notif" role="dialog" aria-label="Notifications">
                    <header className="hd-panel-head">
                        <h2>Notifications</h2>
                        {count > 0 && <span className="hd-count">{count}</span>}
                    </header>

                    <div className="hd-scroll">
                        {count === 0 ? (
                            <div className="hd-empty">
                                <span className="hd-empty-icon"><Check size={22} strokeWidth={2.5} /></span>
                                <strong>{enabled ? 'You\'re all caught up' : 'Notifications are off'}</strong>
                                <p>{enabled ? 'Tasks that are due soon and gentle nudges will show up here.' : 'Turn them on in settings to see due-soon reminders and nudges.'}</p>
                            </div>
                        ) : (
                            <>
                                {tasks.length > 0 && (
                                    <section>
                                        <h3 className="hd-section">Coming up</h3>
                                        <ul className="hd-list">
                                            {tasks.map(t => {
                                                const due = new Date(t.due_at);
                                                const late = differenceInMinutes(due, now) < 0;
                                                return (
                                                    <li key={t.id}>
                                                        <button type="button" className="hd-row" onClick={() => { setOpen(false); onOpenTasks(); }}>
                                                            <span className={`hd-tile ${late ? 'is-late' : ''}`}><Clock size={16} /></span>
                                                            <span className="hd-row-text">
                                                                <span className="hd-row-title">{t.title}</span>
                                                                <span className={`hd-row-meta ${late ? 'is-late' : ''}`}>{late ? 'Was due' : 'Due'} {formatDistanceToNow(due, { addSuffix: true })}</span>
                                                            </span>
                                                            <ChevronRight size={15} className="hd-go" />
                                                        </button>
                                                    </li>
                                                );
                                            })}
                                        </ul>
                                    </section>
                                )}
                                {groveItems.length > 0 && (
                                    <section data-testid="bell-grove">
                                        <h3 className="hd-section">From your grove</h3>
                                        <ul className="hd-list">
                                            {groveItems.map(i => (
                                                <li key={i.id} className="hd-msg">
                                                    <span className="hd-row">
                                                        <span className="hd-tile"><Trees size={16} /></span>
                                                        <span className="hd-row-text">
                                                            <span className="hd-row-title">{groveLine(i)}</span>
                                                            {i.at && <span className="hd-row-time">{formatDistanceToNow(new Date(i.at), { addSuffix: true })}</span>}
                                                            {i.kind === 'request' && (
                                                                <span className="hd-grove-actions">
                                                                    <button type="button" className="is-primary" disabled={grove.offline || grove.busy} onClick={() => grove.onRespond(i, true)}>Let them</button>
                                                                    <button type="button" disabled={grove.offline || grove.busy} onClick={() => grove.onRespond(i, false)}>Not now</button>
                                                                </span>
                                                            )}
                                                            {i.kind === 'invite' && (
                                                                <span className="hd-grove-actions">
                                                                    {i.itemKind === 'goal' && grove.onAccept ? (
                                                                        // SOC-10: a shared goal joins right here (the goal opens when it has arrived)
                                                                        <button type="button" className="is-primary" disabled={grove.offline || grove.busy} onClick={() => { setOpen(false); grove.onAccept(i); }}>Accept</button>
                                                                    ) : (
                                                                        <button type="button" className={i.itemKind === 'habit' ? 'is-primary' : ''} onClick={() => { setOpen(false); grove.onOpen(i); }}>{i.itemKind === 'habit' ? 'Accept' : 'View'}</button>
                                                                    )}
                                                                    {(i.itemKind === 'habit' || (i.itemKind === 'goal' && grove.onAccept)) && grove.onDecline && <button type="button" disabled={grove.offline || grove.busy} onClick={() => grove.onDecline(i)}>Not now</button>}
                                                                </span>
                                                            )}
                                                        </span>
                                                        {i.kind !== 'request' && i.kind !== 'invite' && (
                                                            <button type="button" className="hd-x" onClick={() => grove.onDismiss(i)} aria-label={`Dismiss: ${groveLine(i)}`}><X size={14} /></button>
                                                        )}
                                                    </span>
                                                </li>
                                            ))}
                                        </ul>
                                    </section>
                                )}
                                {messages.length > 0 && (
                                    <section>
                                        <div className="hd-section-row">
                                            <h3 className="hd-section">Messages</h3>
                                            <button type="button" className="hd-link" onClick={onClearMessages}>Clear {messages.length > 1 ? 'all' : ''}</button>
                                        </div>
                                        <ul className="hd-list">
                                            {messages.map(m => (
                                                <li key={m.id} className="hd-msg">
                                                    <span className="hd-row">
                                                        <span className="hd-tile"><Sparkles size={16} /></span>
                                                        <span className="hd-row-text">
                                                            <span className="hd-row-title">{m.title}</span>
                                                            {m.message && <span className="hd-row-meta">{m.message}</span>}
                                                            <span className="hd-row-time">{formatDistanceToNow(new Date(m.timestamp), { addSuffix: true })}</span>
                                                        </span>
                                                        <button type="button" className="hd-x" onClick={() => onDismissMessage(m.id)} aria-label={`Dismiss ${m.title}`}><X size={14} /></button>
                                                    </span>
                                                </li>
                                            ))}
                                        </ul>
                                    </section>
                                )}
                            </>
                        )}
                    </div>

                    <footer className="hd-panel-foot">
                        <button type="button" className="hd-link" onClick={() => { setOpen(false); onOpenSettings(); }}>
                            <SettingsIcon size={14} /> Notification settings
                        </button>
                    </footer>
                </div>
            )}
        </div>
    );
};

/* ---------- Profile ---------- */

const fmtShortcut = (s) => (s ? [s.ctrl && 'Ctrl', s.alt && 'Alt', s.shift && 'Shift', s.key.length === 1 ? s.key.toUpperCase() : s.key].filter(Boolean).join('+') : '');

const MenuAvatar = ({ profile, size }) => {
    const initial = profile.name ? profile.name.trim()[0].toUpperCase() : null;
    return (
        <span className={`hd-avatar ${!profile.name && !profile.photo ? 'is-unset' : ''}`} style={{ width: size, height: size }}>
            <span className={`hd-avatar-in gl-c-${profile.color || 'blue'}`}>
                <FaceAvatar value={profile.photo}>{initial ? <span style={{ fontSize: size * 0.42 }}>{initial}</span> : <User size={size * 0.5} />}</FaceAvatar>
            </span>
        </span>
    );
};

export const ProfileMenu = ({ profile, shortcuts, theme, setTheme, onOpenProfile, onOpenSettings }) => {
    const { open, setOpen, ref, triggerRef } = usePopover();
    const unset = !profile.name && !profile.photo;
    const { status: account, available: accountAvailable, openAccount } = useAccount();
    const go = (fn) => () => { setOpen(false); fn(); };

    return (
        <div className="hd-wrap" ref={ref}>
            <button
                ref={triggerRef}
                type="button"
                className={`hd-me ${open ? 'is-open' : ''} ${unset ? 'is-unset' : ''}`}
                onClick={() => setOpen(o => !o)}
                aria-haspopup="menu"
                aria-expanded={open}
                aria-label={unset ? 'Set up your profile' : `Profile menu for ${profile.name}`}
            >
                <MenuAvatar profile={profile} size={28} />
            </button>

            {open && (
                <div className="hd-panel hd-profile" role="menu" aria-label="Profile menu">
                    <div className="hd-who">
                        <MenuAvatar profile={profile} size={48} />
                        <div>
                            <strong>{profile.name || 'Welcome'}</strong>
                            {profile.bio
                                ? <span>{profile.bio}</span>
                                : <button type="button" className="hd-link" onClick={go(onOpenProfile)}>Add a line about you</button>}
                        </div>
                    </div>

                    <div className="hd-menu">
                        <button type="button" role="menuitem" className="hd-item" onClick={go(onOpenProfile)}>
                            <User size={16} /><span>View profile</span><kbd>{fmtShortcut(shortcuts?.goToProfile)}</kbd>
                        </button>
                        <button type="button" role="menuitem" className="hd-item" onClick={go(onOpenSettings)}>
                            <SettingsIcon size={16} /><span>Settings</span><kbd>{fmtShortcut(shortcuts?.goToSettings)}</kbd>
                        </button>
                        {accountAvailable && (
                            <button type="button" role="menuitem" className="hd-item" onClick={go(() => openAccount(account.signedIn ? 'account' : 'signin'))}>
                                <LogIn size={16} /><span className="hd-item-account">{account.signedIn ? (account.email || 'Account') : 'Sign in to sync'}</span>
                            </button>
                        )}
                    </div>

                    <div className="hd-appearance">
                        <span>Appearance</span>
                        <div className="hd-seg" role="radiogroup" aria-label="Appearance">
                            {[['dark', Moon, 'Dark'], ['light', Sun, 'Light'], ['system', Monitor, 'Match Windows']].map(([id, Icon, label]) => (
                                <button key={id} type="button" role="radio" aria-checked={theme === id} className={theme === id ? 'is-on' : ''} onClick={() => setTheme(id)} title={label} aria-label={label}>
                                    <Icon size={15} />
                                </button>
                            ))}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};
