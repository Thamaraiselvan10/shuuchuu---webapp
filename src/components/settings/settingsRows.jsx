import React, { useEffect, useState } from 'react';
import { Cloud, Sliders, Volume2, Timer, Bell, LayoutGrid, Keyboard, Sparkles, ShieldCheck, LifeBuoy, FolderOpen, Download, Upload, Play, Wifi, RotateCcw, Trees, Trash2 } from '../icons';
import { useConfirm } from '../../context/ConfirmContext';
import { deleteWithUndo } from '../../utils/undo';
import { DEFAULT_SETTINGS } from '../../context/SettingsContext';
import { DEFAULT_ACCENT } from '../../data/themes';
import {
    backupData, restoreData, openDataFolder, getStorageInfo, getAppVersion, sendNativeNotification, setCaptureHotkey, isDesktop, capabilities,
} from '../../platform';
import AccountRow from '../account/AccountRow';
import { DiaryPassphraseRow, SyncStatusRow } from '../account/SyncSettings';
import { previewArrival } from '../arrival/arrivalEvents';
import { previewWelcome, startTour } from '../onboarding/onboardingEvents';
import { writePref } from '../../services/syncedStore';
import {
    AccentPicker, ChipToggles, KeyRecorder, MusicBlock, NumberField, Segmented, Select, Switch, TimeField, comboLabel, sameCombo,
} from './controls';
import { play as playSound } from '../../services/sound';
import { SOUND_CATEGORIES, DEFAULT_SOUND_CATEGORIES } from '../../data/soundKit';
import { trackRef } from '../../utils/focusMusic';
import { HYDRATION_INTERVALS } from '../../utils/hydration';
import { DEFAULT_GROVE, VISIBILITY_ITEMS } from '../../utils/groveRules';
import { BlockedList } from '../grove/GroveParts';

/*
 * Settings registry. Every row: group, title, one plain sentence, search keywords,
 * the control, and whether it differs from the default. Groups map to the left list.
 */

export const GROUPS = [
    { id: 'general', label: 'General', icon: Sliders, blurb: 'Look, clock and how the app starts.', resetKeys: ['general', 'startup', 'sidebar'], resetTheme: true },
    { id: 'sound', label: 'Sound', icon: Volume2, blurb: 'Soft, playful sounds made in the app. Quiet in quiet hours, and during a focus session only the timer sounds play.', resetKeys: ['soundEnabled', 'soundVolume', 'soundCategories'] },
    { id: 'account', label: 'Account & sync', icon: Cloud, blurb: 'An optional account, to keep your devices in step. Everything stays on this PC unless you sync.', resetKeys: [] },
    { id: 'grove', label: 'Grove', icon: Trees, blurb: 'Grow alongside a few friends. Optional, private by default, and it needs a free account.', resetKeys: ['grove'] },
    { id: 'focus', label: 'Focus & breaks', icon: Timer, blurb: 'Timer lengths, music, and reminders to rest.', resetKeys: ['timer', 'isMusicEnabled', 'musicVolume', 'focusLines', 'focusMeteors', 'wellness', 'hydration'] },
    { id: 'notifications', label: 'Notifications', icon: Bell, blurb: 'What may interrupt you, and when it may not.', resetKeys: ['notificationsEnabled', 'taskNotificationMinutes', 'motivationalNotificationsEnabled', 'motivationalNotificationInterval', 'notifyAboutHabits', 'notifyAboutFocusTasks', 'notifyAboutGoals', 'notifications'] },
    { id: 'sections', label: 'Sections', icon: LayoutGrid, blurb: 'Options for Tasks, Calendar, Dashboard and more.', resetKeys: ['autoDeleteDoneTasks', 'autoDeleteDoneTasksHours', 'calendar', 'dashboardWidgets', 'dashboardOrder', 'dashboardCollapsed', 'momentum', 'sidebar'] },
    { id: 'keyboard', label: 'Keyboard', icon: Keyboard, blurb: 'Shortcuts, all of them yours to change.', resetKeys: ['shortcuts', 'notes'] },
    { id: 'ai', label: 'AI assistant', icon: Sparkles, blurb: 'Where the assistant connects.', resetKeys: ['aiEndpoint'] },
    { id: 'data', label: 'Privacy & data', icon: ShieldCheck, blurb: 'Your data lives on this computer. Back it up or take it with you.', resetKeys: [] },
    { id: 'help', label: 'Help & about', icon: LifeBuoy, blurb: 'How each section works, and what version you have.', resetKeys: [] },
];

const D = DEFAULT_SETTINGS;
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const SHORTCUT_NAMES = {
    toggleSidebar: 'Show or hide the sidebar', toggleMusic: 'Play or pause focus music', startTimer: 'Start the focus timer',
    pauseTimer: 'Pause the timer', stopTimer: 'Stop the timer', goToDashboard: 'Go to Dashboard', goToTasks: 'Go to Tasks',
    goToGoals: 'Go to Goals & Projects', goToHabits: 'Go to Habits', goToNotes: 'Go to Notes', goToCalendar: 'Go to Calendar',
    goToDiary: 'Go to Diary', goToWellness: 'Go to Wellness', goToProfile: 'Go to Profile', goToSettings: 'Go to Settings',
};

/* ---------- Stateful blocks ---------- */

const ShortcutList = ({ shortcuts, onChange, capture }) => {
    const record = (action) => (combo) => {
        if (['Shift', 'Control', 'Alt', 'Meta'].includes(combo.key)) return 'Choose a key, not only a modifier.';
        const clash = Object.entries(shortcuts).find(([a, s]) => a !== action && sameCombo(s, combo));
        if (clash) return `Already used for "${SHORTCUT_NAMES[clash[0]] || clash[0]}". Pick another.`;
        onChange({ ...shortcuts, [action]: combo });
        return null;
    };
    return (
        <ul className="st-shortcuts">
            {Object.entries(shortcuts).map(([action, combo]) => (
                <li key={action}>
                    <span>{SHORTCUT_NAMES[action] || action}</span>
                    <KeyRecorder combo={combo} onRecord={record(action)} label={SHORTCUT_NAMES[action] || action} />
                    {!sameCombo(combo, D.shortcuts[action] || combo) && (
                        <button type="button" className="st-reset" onClick={() => onChange({ ...shortcuts, [action]: D.shortcuts[action] })}>Reset</button>
                    )}
                </li>
            ))}
            {capture}
        </ul>
    );
};

const CaptureHotkey = ({ value, onChange, notify }) => {
    const toCombo = (acc) => {
        const parts = String(acc).split('+');
        const key = parts[parts.length - 1];
        return { key: key === 'Space' ? ' ' : key, ctrl: parts.includes('CommandOrControl') || parts.includes('Ctrl'), alt: parts.includes('Alt'), shift: parts.includes('Shift'), meta: false };
    };
    const toAccel = (c) => [c.ctrl ? 'CommandOrControl' : null, c.alt ? 'Alt' : null, c.shift ? 'Shift' : null, c.key === ' ' ? 'Space' : (c.key.length === 1 ? c.key.toUpperCase() : c.key)].filter(Boolean).join('+');
    const record = async (combo) => {
        const acc = toAccel(combo);
        const ok = await setCaptureHotkey(acc);
        if (!ok) { await setCaptureHotkey(value); notify(`${comboLabel(combo).join(' + ')} is already used by another app.`, 'error'); return null; }
        onChange(acc);
        notify(`Quick capture shortcut: ${comboLabel(combo).join(' + ')}`, 'success');
        return null;
    };
    return <KeyRecorder combo={toCombo(value)} onRecord={(c) => { record(c); return null; }} label="Quick capture shortcut" />;
};

const AiTest = ({ endpoint, onChange }) => {
    const [state, setState] = useState(null);
    const test = async () => {
        setState({ busy: true });
        const ctl = new AbortController();
        const t = setTimeout(() => ctl.abort(), 3500);
        try {
            const res = await fetch(`${endpoint.replace(/\/+$/, '')}/api/tags`, { signal: ctl.signal });
            setState({ ok: res.ok, msg: res.ok ? 'Connected. The assistant can reach this address.' : `The server answered with an error (${res.status}).` });
        } catch {
            setState({ ok: false, msg: 'Not reachable. AI features stay unavailable; everything else works offline.' });
        } finally { clearTimeout(t); }
    };
    return (
        <div className="st-ai">
            <div className="st-ai-row">
                <input className="gl-input" value={endpoint} placeholder="http://localhost:11434" spellCheck={false} aria-label="AI endpoint address" onChange={(e) => onChange(e.target.value.trim())} />
                <button type="button" className="tk-btn tk-btn-ghost" onClick={test} disabled={state?.busy || !endpoint}><Wifi size={14} /> {state?.busy ? 'Testing…' : 'Test connection'}</button>
            </div>
            {state && !state.busy && <p className={`st-status ${state.ok ? 'is-ok' : 'is-bad'}`} role="status">{state.msg}</p>}
        </div>
    );
};

const DataBlock = ({ notify }) => {
    const [info, setInfo] = useState(null);
    const confirm = useConfirm();
    const [busy, setBusy] = useState(false);
    useEffect(() => { getStorageInfo().then(setInfo); }, []);
    const mb = info ? (info.bytes / (1024 * 1024)) : 0;
    const size = info ? (mb < 0.1 ? `${Math.max(1, Math.round(info.bytes / 1024))} KB` : `${mb.toFixed(1)} MB`) : '';

    const backup = async () => {
        setBusy(true);
        const r = await backupData();
        setBusy(false);
        if (r.unsupported) notify('Backups work in the desktop app.', 'info');
        else if (r.saved) notify(`Backup saved (${r.rows} items): ${r.filePath}`, 'success');
    };
    const restore = async () => {
        setBusy(true);
        const r = await restoreData();
        setBusy(false);
        if (r.unsupported) notify('Restore works in the desktop app.', 'info');
        else if (r.restored) { notify(`Restored ${r.rows} items. Reloading…`, 'success'); setTimeout(() => window.location.reload(), 900); }
        else if (r.error) notify(r.error, 'error');
    };
    // Replaces everything, so confirm. Not a danger action: a safety copy is made first.
    const askRestore = async () => {
        const ok = await confirm({
            title: 'Restore from a backup?',
            body: 'Restoring replaces what is in the app now with the contents of the backup file. A safety copy of your current data is saved first, next to the database.',
            tone: 'neutral',
            confirmLabel: 'Choose a backup file',
            cancelLabel: 'Cancel',
            alternative: { label: 'Make a backup first', onSelect: backup },
        });
        if (ok) restore();
    };

    return (
        <div className="st-data">
            <div className="st-data-card">
                <ShieldCheck size={18} />
                <div>
                    <strong>Your data stays on this computer</strong>
                    <span>{isDesktop() ? `${size ? `${size} used. ` : ''}No account is needed and nothing leaves this PC unless you turn on sync. Diary entries can be encrypted with a PIN.` : 'You are running in a browser; data is stored in this browser only.'}</span>
                    {info?.folder && <code>{info.folder}</code>}
                </div>
                {capabilities.openDataFolder && <button type="button" className="tk-btn tk-btn-ghost" onClick={() => openDataFolder()} disabled={!isDesktop()}><FolderOpen size={14} /> Open folder</button>}
            </div>
            <div className="st-data-actions">
                <button type="button" className="tk-btn tk-btn-primary" onClick={backup} disabled={busy}><Download size={14} /> Back up to a file</button>
                <button type="button" className="tk-btn tk-btn-ghost" onClick={askRestore} disabled={busy}><Upload size={14} /> Restore from a file</button>
            </div>
            <p className="st-hint">A backup includes tasks, goals, habits, notes, diary (encrypted entries stay encrypted), calendar, settings and your profile.</p>
        </div>
    );
};

const AboutBlock = ({ navigate }) => {
    const [version, setVersion] = useState('');
    useEffect(() => { getAppVersion().then(v => setVersion(v || '')); }, []);
    return (
        <div className="st-about">
            <div className="st-about-head">
                <strong>Shuuchuu</strong>
                <span>{version ? `Version ${version}` : 'Web preview'}</span>
            </div>
            <p>A focused place for your tasks, goals, habits, notes and calm. It works offline and keeps your data on your computer.</p>
        </div>
    );
};

const SECTION_HELP = [
    ['/', 'Dashboard', 'Your day at a glance: focus, habits, tasks and a daily read.'],
    ['/tasks', 'Tasks', 'Choose what you will do today, then do it. Categories are yours.'],
    ['/focus', 'Focus Time', 'An hourglass timer tied to one task, with a mini timer that floats on top.'],
    ['/goals', 'Goals & Projects', 'Break big goals into milestones and small steps. Send steps to Tasks.'],
    ['/habits', 'Habits', 'Start tiny, tie it to a routine, and never miss twice.'],
    ['/calendar', 'Calendar', 'See all your time in one place and plan when you will do things.'],
    ['/notes', 'Notes', 'Capture fast into the Inbox, write like in Docs, sketch, link ideas.'],
    ['/diary', 'Diary', 'A private place to name how you feel, with an optional PIN lock.'],
    ['/wellness', 'Wellness', 'Breathing, eye rest, break reminders and short reads.'],
];

const HelpBlock = ({ navigate, onReplayHabits }) => (
    <ul className="st-help">
        {SECTION_HELP.map(([to, name, text]) => (
            <li key={to}><button type="button" onClick={() => navigate(to)}><strong>{name}</strong><span>{text}</span></button></li>
        ))}
        <li className="st-help-extra"><button type="button" className="tk-btn tk-btn-ghost" onClick={onReplayHabits}><Play size={13} /> Show the habit intro again</button></li>
    </ul>
);

/* ---------- Row registry ---------- */

export const buildRows = (c) => {
    const { settings: s, updateSettings: up, theme, setTheme, accent, setAccent, customAccent, notify, navigate, setDuration, launch, onLaunch, addTrack, removeTrack, account, grove } = c;
    const sw = (key, label) => <Switch checked={s[key]} onChange={(v) => up({ [key]: v })} label={label} />;
    const setNested = (key, patch) => up({ [key]: { ...s[key], ...patch } });
    const quiet = s.notifications?.quiet || D.notifications.quiet;
    const notifOff = s.notificationsEnabled === false;
    const soundCats = { ...DEFAULT_SOUND_CATEGORIES, ...s.soundCategories };

    const rows = [
        /* ---- General ---- */
        { id: 'theme', group: 'general', title: 'Appearance', desc: 'Dark, light, or match Windows automatically.', keywords: 'theme dark light mode night system windows',
            control: <Segmented value={theme} onChange={setTheme} label="Appearance" options={[{ value: 'dark', label: 'Dark' }, { value: 'light', label: 'Light' }, { value: 'system', label: 'Match Windows' }]} />,
            changed: theme !== 'dark' },
        { id: 'accent', group: 'general', full: true, title: 'Accent theme', desc: 'The color buttons, links and highlights take across the app. Every option stays readable.', keywords: 'accent color colour theme palette anime movie series custom',
            control: <AccentPicker accent={accent} customAccent={customAccent} onPick={setAccent} />,
            changed: accent !== DEFAULT_ACCENT },
        { id: 'sound', group: 'sound', title: 'Sounds', desc: 'Check-in plucks, the timer ta-da and soft chimes. Turn this off for a silent app.', keywords: 'sound audio mute volume chime',
            control: sw('soundEnabled', 'Sounds'), changed: s.soundEnabled !== D.soundEnabled },
        { id: 'volume', group: 'sound', title: 'Volume', desc: 'How loud app sounds are.', keywords: 'volume loud quiet sound test',
            control: (
                <span className="st-volume">
                    <input type="range" min="0.05" max="1" step="0.05" value={s.soundVolume} style={{ '--pct': `${((s.soundVolume - 0.05) / 0.95) * 100}%` }} disabled={!s.soundEnabled} aria-label="Volume" onChange={(e) => up({ soundVolume: Number(e.target.value) })} />
                    <button type="button" className="tk-btn tk-btn-ghost" disabled={!s.soundEnabled} onClick={() => playSound('habitCheck', { sample: true })}><Play size={13} /> Test</button>
                </span>
            ),
            changed: s.soundVolume !== D.soundVolume },
        ...SOUND_CATEGORIES.map(c => ({
            id: `sound-${c.key}`, group: 'sound', title: c.label, desc: c.desc, keywords: `sound ${c.label} ${c.key} sample play`,
            control: (
                <span className="st-volume">
                    <button type="button" className="tk-btn tk-btn-ghost" disabled={!s.soundEnabled} onClick={() => playSound(c.sample, { sample: true })}><Play size={13} /> Play a sample</button>
                    <Switch checked={soundCats[c.key] === true} disabled={!s.soundEnabled} label={c.label}
                        onChange={(v) => up({ soundCategories: { ...soundCats, [c.key]: v } })} />
                </span>
            ),
            changed: soundCats[c.key] !== DEFAULT_SOUND_CATEGORIES[c.key] })),
        { id: 'timefmt', group: 'general', title: 'Clock', desc: 'How times look in the Calendar.', keywords: 'time format 12 24 hour clock am pm',
            control: <Segmented value={s.general.timeFormat} onChange={(v) => setNested('general', { timeFormat: v })} label="Clock" options={[{ value: '12', label: '12-hour' }, { value: '24', label: '24-hour' }]} />,
            changed: s.general.timeFormat !== D.general.timeFormat },
        { id: 'weekstart', group: 'general', title: 'Week starts on', desc: 'The first day of the week in the Calendar.', keywords: 'week start monday sunday first day calendar',
            control: <Segmented value={s.general.weekStartsOn} onChange={(v) => setNested('general', { weekStartsOn: v })} label="Week starts on" options={[{ value: 1, label: 'Monday' }, { value: 0, label: 'Sunday' }]} />,
            changed: s.general.weekStartsOn !== D.general.weekStartsOn },
        { id: 'sidebar-mode', group: 'general', title: 'Sidebar style', desc: 'A slim rail that widens when you rest the pointer on it, a full sidebar that stays open, or one that hides until you touch the left edge. Ctrl+B pins it open.', keywords: 'sidebar menu navigation rail expanded auto hide pin side bar',
            control: <Segmented value={s.sidebar?.mode || 'rail'} onChange={(v) => setNested('sidebar', { mode: v })} label="Sidebar style" options={[{ value: 'rail', label: 'Rail' }, { value: 'expanded', label: 'Always expanded' }, { value: 'auto', label: 'Auto-hide' }]} />,
            changed: (s.sidebar?.mode || 'rail') !== D.sidebar.mode },
        { id: 'sidebar-counts', group: 'general', title: 'Show counts in the sidebar', desc: 'Show a number instead of a soft dot when something needs you now. Off keeps the sidebar calm.', keywords: 'sidebar counts numbers badges dots notifications',
            control: <Switch checked={s.sidebar?.showCounts === true} onChange={(v) => setNested('sidebar', { showCounts: v })} label="Show counts in the sidebar" />,
            changed: (s.sidebar?.showCounts === true) !== D.sidebar.showCounts },
        { id: 'spellcheck', group: 'general', title: 'Underline spelling mistakes', desc: 'Red underlines from Windows spell check in Notes and Diary.', keywords: 'spellcheck spell check spelling red underline squiggle typo notes diary writing',
            control: <Switch checked={s.writing?.spellcheck === true} onChange={(v) => setNested('writing', { spellcheck: v })} label="Underline spelling mistakes" />,
            changed: (s.writing?.spellcheck === true) !== D.writing.spellcheck },
        { id: 'login', needs: 'launchAtLogin', group: 'general', title: 'Open Shuuchuu when I sign in to Windows', desc: launch.supported ? 'Starts the app in the background when your computer starts.' : 'Available in the installed app (not in development).', keywords: 'startup start login windows boot autostart',
            control: <Switch checked={launch.enabled} disabled={!launch.supported} onChange={onLaunch} label="Open at sign-in" />,
            changed: launch.enabled },
        { id: 'arrival', group: 'general', title: 'When the app opens', desc: 'One calm moment the first time you open Shuuchuu each day: who you are becoming, what matters today, and the first step. Never during a focus session or quiet hours.', keywords: 'arrival startup welcome popup open morning evening ritual daily briefing who am i focus rules greeting',
            control: <Segmented value={s.startup.arrival} onChange={(v) => setNested('startup', { arrival: v })} label="Arrival" options={[{ value: 'daily', label: 'Every day' }, { value: 'weekdays', label: 'Weekdays only' }, { value: 'off', label: 'Off' }]} />,
            changed: s.startup.arrival !== D.startup.arrival },
        { id: 'arrival-beats', group: 'general', title: 'What Arrival includes', desc: 'A slow breath to begin, a line about who you are becoming, and a short close at the end of the day.', keywords: 'arrival breath identity line evening close beats',
            control: <ChipToggles items={[{ key: 'breath', label: 'Breath' }, { key: 'identity', label: 'Identity line' }, { key: 'eveningClose', label: 'Evening close' }]} values={{ breath: s.startup.breath, identity: s.startup.identity, eveningClose: s.startup.eveningClose }} onToggle={(k, v) => setNested('startup', { [k]: v })} />,
            changed: ['breath', 'identity', 'eveningClose'].some(k => s.startup[k] !== D.startup[k]) },
        { id: 'arrival-preview', group: 'general', title: 'Preview Arrival', desc: 'See it now, exactly as it would appear. Nothing is saved and the day is not used up.', keywords: 'arrival preview test try startup welcome',
            control: <button type="button" className="tk-btn tk-btn-ghost" onClick={previewArrival}><Play size={13} /> Preview Arrival</button>, changed: false },

        { id: 'tour', group: 'general', title: 'Take the tour again', desc: 'A 2-minute walk through the main parts of the app, on your real screens.', keywords: 'tour onboarding welcome help intro guide walkthrough learn how to start',
            control: (
                <span style={{ display: 'inline-flex', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                    <button type="button" className="tk-btn tk-btn-ghost" onClick={startTour}><Play size={13} /> Take the tour</button>
                    <button type="button" className="tk-btn tk-btn-ghost" onClick={previewWelcome}><Play size={13} /> Preview welcome</button>
                </span>
            ), changed: false },

        /* ---- Account & sync (AUTH-1) ---- */
        { id: 'account', group: 'account', title: account?.signedIn ? 'Your account' : 'Sync across devices', desc: account?.signedIn ? 'When you sign out you choose whether this PC keeps its copy. Your cloud copy is never deleted.' : 'Sign in or create an account to keep your devices in step. It is optional: Shuuchuu works fully without one, and everything stays on this PC unless you sync. Your diary only syncs if you set a passphrase for it.', keywords: 'account sync sign in sign up create account login log in email password cloud devices sign out',
            control: <AccountRow />, changed: false },
        ...(account?.signedIn ? [
            { id: 'sync-status', group: 'account', title: 'Sync', desc: 'Tasks, goals, habits, notes, rewards and settings are copied to your account and kept in step on every device you sign in on.', keywords: 'sync now cloud status last synced pending changes offline retry',
                control: <SyncStatusRow />, changed: false },
            { id: 'diary-sync', group: 'account', full: true, title: 'Diary passphrase', desc: 'Your diary stays on this PC unless you set a passphrase. With one, entries are encrypted here before they reach the cloud, so only you can read them on your other devices.', keywords: 'diary passphrase encrypt encrypted sync cloud forget reset password',
                control: <DiaryPassphraseRow />, changed: false },
        ] : []),

        /* ---- Grove (SOC-3). Only where Grove can run (the desktop app); the command palette builds rows without it. ---- */
        ...(grove?.available ? (() => {
            const g = { ...DEFAULT_GROVE, ...s.grove, visibility: { ...DEFAULT_GROVE.visibility, ...s.grove?.visibility } };
            const on = g.enabled !== false;
            const me = grove.me;
            const cloud = on && Boolean(me) && grove.status.state !== 'offline';
            const need = !grove.signedIn ? 'Sign in and start your grove from Profile first.' : (!me ? 'Start your grove from Profile first.' : '');
            const cloudSwitch = (key, label, invert) => (
                <Switch checked={me ? (invert ? me[key] === 'grove' : me[key] !== false) : false} disabled={!cloud || grove.busy} label={label}
                    onChange={(v) => grove.saveMe(key === 'leavesFrom' ? { leavesFrom: v ? 'grove' : 'off' } : { [key]: v })} />
            );
            return [
                { id: 'grove-use', group: 'grove', title: 'Use Grove', desc: 'Off hides everything about friends and stops Grove from checking for news. Your cloud card stays as it is.', keywords: 'grove friends social use turn off on enable disable pause',
                    control: <Switch checked={on} onChange={(v) => setNested('grove', { enabled: v })} label="Use Grove" />, changed: !on },
                ...(on ? [
                    { id: 'grove-approve', group: 'grove', title: 'Ask before people can grow with you', desc: need || 'On: someone you have not accepted cannot see your card until you say yes.', keywords: 'grove approve ask follow request friends privacy',
                        control: cloudSwitch('approveFollowers', 'Ask before people can grow with you'), changed: Boolean(me) && me.approveFollowers === false },
                    { id: 'grove-findable', group: 'grove', title: 'Let people find me by my grove code', desc: need || 'Off: your code finds no one, even when it is right.', keywords: 'grove findable find code search friends privacy',
                        control: cloudSwitch('findable', 'Let people find me by my grove code'), changed: Boolean(me) && me.findable === false },
                    { id: 'grove-leaves', group: 'grove', title: 'Leaves from my grove', desc: need || 'A leaf is a one-tap kind word from someone you grow with. Off: you receive none.', keywords: 'grove leaves kudos kind words friends',
                        control: cloudSwitch('leavesFrom', 'Leaves from my grove', true), changed: Boolean(me) && me.leavesFrom === 'off' },
                    { id: 'grove-blocked', group: 'grove', full: true, title: 'Blocked people', desc: 'People you blocked cannot find you or see your card, and they are never told. Unblock to let them find you with your code again.', keywords: 'grove blocked block unblock people friends privacy',
                        control: <BlockedList />, changed: false },
                    { id: 'grove-visible', group: 'grove', full: true, title: 'What friends can see', desc: 'Only people who grow with you see these, and only what is ticked. Unticked things never leave this PC. Your diary, notes, tasks, coins and goals are never shared.', keywords: 'grove visibility share show friends snapshot privacy week level focus badges',
                        control: (
                            <div className="gv-visibility">
                                {VISIBILITY_ITEMS.map((i) => (
                                    <label key={i.key}>
                                        <input type="checkbox" checked={g.visibility[i.key]} onChange={(e) => setNested('grove', { visibility: { ...g.visibility, [i.key]: e.target.checked } })} />
                                        {i.label}
                                    </label>
                                ))}
                            </div>
                        ), changed: !eq(g.visibility, DEFAULT_GROVE.visibility) },
                    { id: 'grove-native', group: 'grove', title: 'Tell me on this PC', desc: 'A Windows notice when someone asks to grow with you or invites you. Quiet hours still apply.', keywords: 'grove notification notice windows request invite friends',
                        control: <Switch checked={g.nativeNotify === true} onChange={(v) => setNested('grove', { nativeNotify: v })} label="Tell me on this PC" />, changed: g.nativeNotify === true },
                    { id: 'grove-rotate', group: 'grove', title: 'Rotate my grove code', desc: need || 'Get a new code. The old one stops working; people who already grow with you stay.', keywords: 'grove code rotate new change reset friends',
                        control: <button type="button" className="tk-btn tk-btn-ghost" disabled={!cloud || grove.busy} onClick={() => grove.rotateWithConfirm()}><RotateCcw size={14} /> Rotate code</button>, changed: false },
                    { id: 'grove-delete', group: 'grove', title: 'Delete my Grove data', desc: need || 'Removes your card, code and the people you grow with from the cloud. Shared goals leave this PC. Your own tasks, goals and habits stay. To step away without deleting, pause Grove.', keywords: 'grove delete remove data erase leave friends privacy pause',
                        control: <button type="button" className="tk-btn tk-btn-ghost" style={{ color: 'var(--danger)' }} disabled={!grove.signedIn || !me || !cloud || grove.busy} onClick={() => grove.deleteWithConfirm()}><Trash2 size={14} /> Delete my Grove data</button>, changed: false },
                ] : []),
            ];
        })() : []),

        /* ---- Focus & breaks ---- */
        { id: 'focus-len', group: 'focus', title: 'Focus session', desc: 'The default length of a focus session.', keywords: 'timer focus length minutes pomodoro duration',
            control: <NumberField value={s.timer.focus} min={5} max={180} suffix="minutes" label="Focus minutes" onChange={(n) => { setNested('timer', { focus: n }); setDuration(n); }} />,
            changed: s.timer.focus !== D.timer.focus },
        { id: 'short-break', group: 'focus', title: 'Short break', desc: 'The default length of a short break.', keywords: 'break short rest minutes',
            control: <NumberField value={s.timer.shortBreak} min={1} max={60} suffix="minutes" label="Short break minutes" onChange={(n) => setNested('timer', { shortBreak: n })} />,
            changed: s.timer.shortBreak !== D.timer.shortBreak },
        { id: 'long-break', group: 'focus', title: 'Long break', desc: 'The default length of a long break.', keywords: 'break long rest minutes',
            control: <NumberField value={s.timer.longBreak} min={1} max={90} suffix="minutes" label="Long break minutes" onChange={(n) => setNested('timer', { longBreak: n })} />,
            changed: s.timer.longBreak !== D.timer.longBreak },
        { id: 'focus-lines', group: 'focus', title: 'Show focus lines', desc: 'One short, calm line under the timer that fits the moment. It changes gently, never during a hover. Off shows nothing.', keywords: 'focus lines words quotes text companion motivation phrases mini timer',
            control: sw('focusLines', 'Show focus lines'), changed: s.focusLines !== D.focusLines },
        { id: 'focus-meteors', group: 'focus', title: 'Meteor shower', desc: 'A few quiet shooting stars fall behind the Focus page. Off keeps the background still.', keywords: 'meteor meteors stars space animation theme background motion',
            control: sw('focusMeteors', 'Meteor shower'), changed: s.focusMeteors !== D.focusMeteors },
        { id: 'music-on', group: 'focus', title: 'Music while I focus', desc: 'Play your focus sound while a session runs. A shuffled lo-fi beat is the default.', keywords: 'music focus playlist lofi audio rain sound',
            control: sw('isMusicEnabled', 'Music while I focus'), changed: s.isMusicEnabled !== D.isMusicEnabled },
        { id: 'music', group: 'focus', full: true, title: 'Focus sound', desc: 'Lo-fi beats and calm sounds made in the app; they work offline and never repeat the same way. Add your own MP3s; they stay on this computer.', keywords: 'music mp3 upload playlist tracks rain brown noise drone lofi built-in sound lofi beats chill study hip hop jazz',
            control: <MusicBlock playlist={s.playlist} current={s.currentTrack} onPick={(t) => up({ currentTrack: trackRef(t) })} onAdd={(t) => { addTrack(t); up({ currentTrack: trackRef(t) }); }} onRemove={(id) => {
                const before = { playlist: s.playlist, currentTrack: s.currentTrack };
                const track = (s.playlist || []).find(t => t.id === id);
                deleteWithUndo({ message: `Removed ${track?.name ? `"${track.name}"` : 'the track'} from your playlist.`, remove: () => removeTrack(id), restore: () => up(before) });
            }} notify={notify} />, changed: s.currentTrack?.id !== D.currentTrack?.id },
        { id: 'music-volume', group: 'focus', title: 'Music volume', desc: 'How loud the focus sound is. Separate from app sounds.', keywords: 'music volume loud quiet focus sound',
            control: (
                <span className="st-volume">
                    <input type="range" min="0" max="1" step="0.05" value={s.musicVolume ?? 0.5} style={{ '--pct': `${(s.musicVolume ?? 0.5) * 100}%` }} disabled={!s.isMusicEnabled} aria-label="Music volume" onChange={(e) => up({ musicVolume: Number(e.target.value) })} />
                </span>
            ),
            changed: s.musicVolume !== D.musicVolume },
        { id: 'breaks', group: 'focus', title: 'Break reminders', desc: 'A gentle nudge to rest your eyes or stretch. Never during a focus session.', keywords: 'break reminder eyes stretch rest wellness 20-20-20',
            control: <Switch checked={s.wellness.breaks.enabled} onChange={(v) => setNested('wellness', { breaks: { ...s.wellness.breaks, enabled: v } })} label="Break reminders" />,
            changed: s.wellness.breaks.enabled !== D.wellness.breaks.enabled },
        { id: 'breaks-every', group: 'focus', title: 'Remind me after', desc: 'Time you are active in the app before a break reminder.', keywords: 'break interval minutes reminder every',
            control: <Segmented value={s.wellness.breaks.everyMin} disabled={!s.wellness.breaks.enabled} onChange={(v) => setNested('wellness', { breaks: { ...s.wellness.breaks, everyMin: v } })} label="Break interval" options={[20, 30, 50, 90].map(m => ({ value: m, label: `${m} min` }))} />,
            changed: s.wellness.breaks.everyMin !== D.wellness.breaks.everyMin },
        { id: 'hydration', group: 'focus', title: 'Hydration reminders', desc: 'A soft water-drops sound and a small note to take a sip, after every stretch of focus. It never pauses your session.', keywords: 'hydration water drink sip reminder drops health focus',
            control: <Switch checked={!!s.hydration?.enabled} onChange={(v) => { setNested('hydration', { enabled: v }); if (v) playSound('waterDrops', { sample: true }); }} label="Hydration reminders" />,
            changed: !!s.hydration?.enabled !== D.hydration.enabled },
        { id: 'hydration-every', group: 'focus', title: 'Remind me to sip every', desc: 'Minutes of focus between water reminders. Only focus time counts.', keywords: 'hydration water interval minutes every sip',
            control: <Segmented value={s.hydration?.everyMin ?? D.hydration.everyMin} disabled={!s.hydration?.enabled} onChange={(v) => setNested('hydration', { everyMin: v })} label="Hydration interval" options={HYDRATION_INTERVALS.map(m => ({ value: m, label: `${m} min` }))} />,
            changed: (s.hydration?.everyMin ?? D.hydration.everyMin) !== D.hydration.everyMin },
        { id: 'read-voice', group: 'focus', title: 'Read-aloud voice', desc: 'Natural plays recorded narration of the articles. System uses your Windows voice. Both work offline.', keywords: 'read aloud voice narration articles speech tts wellness natural system',
            control: <Segmented value={s.wellness.voice} onChange={(v) => setNested('wellness', { voice: v })} label="Read-aloud voice" options={[{ value: 'natural', label: 'Natural' }, { value: 'system', label: 'System' }]} />,
            changed: s.wellness.voice !== D.wellness.voice },

        /* ---- Notifications ---- */
        { id: 'notif', group: 'notifications', title: 'Notifications', desc: 'Allow Shuuchuu to show reminders and nudges.', keywords: 'notifications alerts enable disable master all',
            control: sw('notificationsEnabled', 'Notifications'), changed: s.notificationsEnabled !== D.notificationsEnabled },
        { id: 'task-lead', group: 'notifications', title: 'Remind me about tasks', desc: 'How long before a task is due you get a reminder.', keywords: 'task due reminder before lead time',
            control: <Select value={s.taskNotificationMinutes} disabled={notifOff} label="Task reminder lead time" onChange={(v) => up({ taskNotificationMinutes: Number(v) })} options={[{ value: 10, label: '10 minutes before' }, { value: 30, label: '30 minutes before' }, { value: 60, label: '1 hour before' }, { value: 120, label: '2 hours before' }]} />,
            changed: s.taskNotificationMinutes !== D.taskNotificationMinutes },
        { id: 'motivate', group: 'notifications', title: 'Gentle nudges', desc: 'Short, kind messages about your habits, focus tasks and goals.', keywords: 'motivational nudges reminders encouragement',
            control: <Switch checked={s.motivationalNotificationsEnabled} disabled={notifOff} onChange={(v) => up({ motivationalNotificationsEnabled: v })} label="Gentle nudges" />,
            changed: s.motivationalNotificationsEnabled !== D.motivationalNotificationsEnabled },
        { id: 'motivate-every', group: 'notifications', title: 'How often', desc: 'The time between nudges.', keywords: 'nudge frequency interval often minutes hours',
            control: <Select value={s.motivationalNotificationInterval} disabled={notifOff || !s.motivationalNotificationsEnabled} label="Nudge frequency" onChange={(v) => up({ motivationalNotificationInterval: parseFloat(v) })} options={[{ value: 10, label: 'Every 10 minutes' }, { value: 25, label: 'Every 25 minutes' }, { value: 60, label: 'Every hour' }, { value: 150, label: 'Every 2.5 hours' }, { value: 180, label: 'Every 3 hours' }]} />,
            changed: s.motivationalNotificationInterval !== D.motivationalNotificationInterval },
        { id: 'motivate-topics', group: 'notifications', title: 'What they are about', desc: 'Choose the topics you want nudges for.', keywords: 'nudge topics habits focus tasks goals',
            control: <ChipToggles items={[{ key: 'notifyAboutHabits', label: 'Habits' }, { key: 'notifyAboutFocusTasks', label: 'Focus tasks' }, { key: 'notifyAboutGoals', label: 'Goals' }]} values={{ notifyAboutHabits: s.notifyAboutHabits, notifyAboutFocusTasks: s.notifyAboutFocusTasks, notifyAboutGoals: s.notifyAboutGoals }} onToggle={(k, v) => up({ [k]: v })} />,
            changed: ['notifyAboutHabits', 'notifyAboutFocusTasks', 'notifyAboutGoals'].some(k => s[k] !== D[k]) },
        { id: 'quiet', group: 'notifications', title: 'Quiet hours', desc: 'Windows notifications stay silent between these times.', keywords: 'quiet hours do not disturb silent night sleep mute',
            control: (
                <span className="st-quiet">
                    <Switch checked={quiet.enabled} onChange={(v) => setNested('notifications', { quiet: { ...quiet, enabled: v } })} label="Quiet hours" />
                    <TimeField value={quiet.from} disabled={!quiet.enabled} label="Quiet from" onChange={(v) => setNested('notifications', { quiet: { ...quiet, from: v } })} />
                    <span>to</span>
                    <TimeField value={quiet.to} disabled={!quiet.enabled} label="Quiet until" onChange={(v) => setNested('notifications', { quiet: { ...quiet, to: v } })} />
                </span>
            ),
            changed: !eq(quiet, D.notifications.quiet) },
        { id: 'notif-test', group: 'notifications', title: 'Send a test', desc: 'See exactly how a notification looks and sounds.', keywords: 'test notification try preview',
            control: <button type="button" className="tk-btn tk-btn-ghost" onClick={() => { sendNativeNotification({ title: 'Shuuchuu', body: 'This is how reminders will look.', force: true }); notify(capabilities.nativeNotifications ? 'Test notification sent.' : 'Notifications show in the desktop app.', 'info'); }}><Bell size={14} /> Send test notification</button>,
            changed: false },

        /* ---- Sections ---- */
        { id: 'autodel', group: 'sections', title: 'Tidy finished tasks', desc: 'Remove a task from the board a while after you finish it. Your history stays.', keywords: 'tasks auto delete done completed remove clean',
            control: sw('autoDeleteDoneTasks', 'Tidy finished tasks'), changed: s.autoDeleteDoneTasks !== D.autoDeleteDoneTasks },
        { id: 'autodel-after', group: 'sections', title: 'Remove it after', desc: 'How long a finished task stays on the board.', keywords: 'tasks auto delete hours after done',
            control: <Select value={s.autoDeleteDoneTasksHours} disabled={!s.autoDeleteDoneTasks} label="Remove after" onChange={(v) => up({ autoDeleteDoneTasksHours: parseFloat(v) })} options={[1, 2, 5, 12, 24].map(h => ({ value: h, label: `${h} hour${h === 1 ? '' : 's'}` }))} />,
            changed: s.autoDeleteDoneTasksHours !== D.autoDeleteDoneTasksHours },
        { id: 'work-hours', group: 'sections', title: 'Working hours', desc: 'Used for the Calendar\'s day-load bars and "Find a time".', keywords: 'calendar working hours work start end day load find a time',
            control: (
                <span className="st-quiet">
                    <TimeField value={s.calendar.workStart} label="Work starts" onChange={(v) => setNested('calendar', { workStart: v })} />
                    <span>to</span>
                    <TimeField value={s.calendar.workEnd} label="Work ends" onChange={(v) => setNested('calendar', { workEnd: v })} />
                </span>
            ),
            changed: s.calendar.workStart !== D.calendar.workStart || s.calendar.workEnd !== D.calendar.workEnd },
        { id: 'widgets', group: 'sections', title: 'Dashboard widgets', desc: 'Choose what your Dashboard shows. You can also reorder cards with Customize on the Dashboard.', keywords: 'dashboard widgets home cards hide show',
            control: <ChipToggles items={[{ key: 'dayStrip', label: 'Day timeline' }, { key: 'glance', label: 'Today at a glance' }, { key: 'tasks', label: "What matters today" }, { key: 'habits', label: 'Habits' }, { key: 'goals', label: 'Goal next steps' }, { key: 'dailyArticle', label: 'Wellness suggestion' }, { key: 'soon', label: 'Coming soon' }]} values={s.dashboardWidgets} onToggle={(k, v) => setNested('dashboardWidgets', { [k]: v })} />,
            changed: !eq(s.dashboardWidgets, D.dashboardWidgets) },
        { id: 'momentum', group: 'sections', title: 'Momentum rewards', desc: 'Coins, XP, badges and quests for the work you do. Turn off if you prefer no game layer: your work is never affected.', keywords: 'momentum rewards coins xp badges achievements quests game streak freeze',
            control: <Switch checked={s.momentum?.enabled !== false} onChange={(v) => setNested('momentum', { enabled: v })} label="Momentum rewards" />,
            changed: s.momentum?.enabled === false },
        { id: 'momentum-toasts', group: 'sections', title: 'Reward notes', desc: 'Small "+5 coins" notes when you finish something.', keywords: 'momentum rewards coins toast popup note',
            control: <Switch checked={s.momentum?.toasts !== false} disabled={s.momentum?.enabled === false} onChange={(v) => setNested('momentum', { toasts: v })} label="Reward notes" />,
            changed: s.momentum?.toasts === false },
        { id: 'momentum-garden-sound', group: 'sections', title: 'Garden sounds', desc: 'Wind, a stream, birds by day and crickets at night while you are in the Shuuchuu Garden. Off by default. It follows the sound volume and stays quiet in quiet hours and during focus.', keywords: 'momentum garden shuuchuu ambient sound birds wind stream crickets nature relax',
            control: <Switch checked={s.momentum?.gardenSound === true} disabled={s.momentum?.enabled === false} onChange={(v) => setNested('momentum', { gardenSound: v })} label="Garden sounds" />,
            changed: s.momentum?.gardenSound === true },
        { id: 'momentum-reveals', group: 'sections', title: 'Reveal moments', desc: 'Open new badges from a crate and see streak and XP fill when you visit Momentum.', keywords: 'momentum reveal crate chest badge animation streak xp celebrate',
            control: <Switch checked={s.momentum?.reveals !== false} disabled={s.momentum?.enabled === false} onChange={(v) => setNested('momentum', { reveals: v })} label="Reveal moments" />,
            changed: s.momentum?.reveals === false },
        { id: 'ext-sidebar', group: 'sections', title: 'Extensions in the sidebar', desc: 'Show the Extensions page (coming soon) in the sidebar. Hiding it only removes the menu item.', keywords: 'extensions sidebar hide show coming soon plugins add-ons',
            control: <Switch checked={s.sidebar?.showExtensions !== false} onChange={(v) => setNested('sidebar', { showExtensions: v })} label="Extensions in the sidebar" />,
            changed: s.sidebar?.showExtensions === false },
        { id: 'diary', group: 'sections', title: 'Diary privacy', desc: 'The PIN lock, auto-lock time and encryption are set up in the Diary itself, next to your entries.', keywords: 'diary lock pin privacy encryption journal',
            control: <button type="button" className="tk-btn tk-btn-ghost" onClick={() => navigate('/diary')}><ShieldCheck size={14} /> Open the Diary</button>, changed: false },

        /* ---- Keyboard ---- */
        { id: 'capture-key', needs: 'captureHotkey', group: 'keyboard', title: 'Quick capture, from anywhere', desc: 'Opens a tiny note box over any app, even when Shuuchuu is minimized.', keywords: 'capture global hotkey quick note shortcut inbox',
            control: <CaptureHotkey value={s.notes.captureHotkey} notify={notify} onChange={(acc) => setNested('notes', { captureHotkey: acc })} />,
            changed: s.notes.captureHotkey !== D.notes.captureHotkey },
        { id: 'shortcuts', group: 'keyboard', full: true, title: 'In-app shortcuts', desc: 'Click a shortcut, then press the keys you want. Use Ctrl or Alt with a key.', keywords: 'keyboard shortcuts keys hotkeys navigate rebind customize',
            control: <ShortcutList shortcuts={s.shortcuts} onChange={(next) => up({ shortcuts: next })} />,
            changed: !eq(s.shortcuts, D.shortcuts) },

        /* ---- AI ---- */
        { id: 'ai-endpoint', group: 'ai', full: true, title: 'Assistant address', desc: 'Your local Ollama server by default. Later this points to the Shuuchuu backend.', keywords: 'ai assistant endpoint ollama address server url connection',
            control: <AiTest endpoint={s.aiEndpoint ?? ''} onChange={(v) => up({ aiEndpoint: v })} />, changed: s.aiEndpoint !== D.aiEndpoint },
        { id: 'ai-access', group: 'ai', title: 'What the assistant can read', desc: 'Choose which sections the assistant may look at. It always asks before changing anything.', keywords: 'ai assistant access permissions privacy sections',
            control: <span className="gl-soon st-soon">Soon</span>, changed: false },

        /* ---- Privacy & data ---- */
        { id: 'data', group: 'data', full: true, title: 'Your data', desc: 'Back up, restore, and see where everything lives.', keywords: 'data backup restore export import storage folder privacy copy',
            control: <DataBlock notify={notify} />, changed: false },

        /* ---- Help & about ---- */
        { id: 'help', group: 'help', full: true, title: 'How each section works', desc: 'A line on every section. Click one to open it.', keywords: 'help guide how tutorial sections learn',
            control: <HelpBlock navigate={navigate} onReplayHabits={() => { writePref('habits_intro_seen', false); navigate('/habits'); }} />, changed: false },
        { id: 'about', group: 'help', full: true, title: 'About', desc: '', keywords: 'about version credits app',
            control: <AboutBlock navigate={navigate} />, changed: false },
    ];

    /* SET-9: "Reset to default" for one row, offered in the row's "..." menu only while `changed`. */
    const top = (...keys) => () => up(Object.fromEntries(keys.map(k => [k, D[k]])));
    const nest = (key, ...subs) => () => setNested(key, Object.fromEntries(subs.map(k => [k, D[key][k]])));
    const wellness = (sub, ...keys) => () => setNested('wellness', { [sub]: { ...s.wellness[sub], ...Object.fromEntries(keys.map(k => [k, D.wellness[sub][k]])) } });
    const RESETS = {
        theme: () => setTheme('dark'),
        accent: () => setAccent(DEFAULT_ACCENT),
        sound: top('soundEnabled'),
        volume: top('soundVolume'),
        ...Object.fromEntries(SOUND_CATEGORIES.map(c => [`sound-${c.key}`, () => up({ soundCategories: { ...soundCats, [c.key]: DEFAULT_SOUND_CATEGORIES[c.key] } })])),
        timefmt: nest('general', 'timeFormat'),
        weekstart: nest('general', 'weekStartsOn'),
        'sidebar-mode': nest('sidebar', 'mode'),
        'sidebar-counts': nest('sidebar', 'showCounts'),
        login: () => onLaunch(false),
        arrival: nest('startup', 'arrival'),
        'arrival-beats': nest('startup', 'breath', 'identity', 'eveningClose'),
        'grove-use': nest('grove', 'enabled'),
        'grove-visible': nest('grove', 'visibility'),
        'grove-native': nest('grove', 'nativeNotify'),
        'focus-len': () => { setNested('timer', { focus: D.timer.focus }); setDuration(D.timer.focus); },
        'short-break': nest('timer', 'shortBreak'),
        'long-break': nest('timer', 'longBreak'),
        'focus-lines': top('focusLines'),
        'focus-meteors': top('focusMeteors'),
        'music-on': top('isMusicEnabled'),
        breaks: wellness('breaks', 'enabled'),
        'breaks-every': wellness('breaks', 'everyMin'),
        hydration: nest('hydration', 'enabled'),
        'hydration-every': nest('hydration', 'everyMin'),
        notif: top('notificationsEnabled'),
        'task-lead': top('taskNotificationMinutes'),
        motivate: top('motivationalNotificationsEnabled'),
        'motivate-every': top('motivationalNotificationInterval'),
        'motivate-topics': top('notifyAboutHabits', 'notifyAboutFocusTasks', 'notifyAboutGoals'),
        quiet: () => setNested('notifications', { quiet: D.notifications.quiet }),
        autodel: top('autoDeleteDoneTasks'),
        'autodel-after': top('autoDeleteDoneTasksHours'),
        'work-hours': nest('calendar', 'workStart', 'workEnd'),
        widgets: top('dashboardWidgets'),
        momentum: nest('momentum', 'enabled'),
        'momentum-toasts': nest('momentum', 'toasts'),
        'momentum-reveals': nest('momentum', 'reveals'),
        'momentum-garden-sound': nest('momentum', 'gardenSound'),
        'ext-sidebar': nest('sidebar', 'showExtensions'),
        'capture-key': nest('notes', 'captureHotkey'),
        'ai-endpoint': top('aiEndpoint'),
    };
    return rows
        .filter(r => !r.needs || capabilities[r.needs])
        .map(r => (r.changed && RESETS[r.id] ? { ...r, reset: RESETS[r.id] } : r));
};
