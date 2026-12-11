// WEB-ONLY. Settings on phones: a grouped list (one inset list of the registry's groups) with pushed subpages, a pinned search,
// and ?group= / ?row= deep links. EVERY row comes from the same buildRows() registry as the desktop page (see useSettingsRows.js).
import Avatar from '../../../../components/Avatar';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { MoreHorizontal, RotateCcw, Search, User, X } from '../../../../components/icons';
import { SavedTick, Switch } from '../../../../components/settings/controls';
import { useProfile } from '../../../../context/ProfileContext';
import { useAccount } from '../../../../context/AccountContext';
import Screen from '../../components/Screen';
import { ListRow, ListSection } from '../../components/ListRow';
import EmptyHero from '../../components/EmptyHero';
import { useActionSheet } from '../../components/ActionSheet';
import { useMobileNav } from '../../hooks/useMobileNav';
import { GROUPS, matchRows, useSettingsRows } from './useSettingsRows';
import '../../../../components/tasks/tasks.css';
import '../../../../components/goals/goals.css';
import '../../../../components/settings/settings.css';
import './settings.css';

/* ---------- One row ---------- */

function SettingRow({ r, saved, touch }) {
    const { choose } = useActionSheet();
    const inline = r.control?.type === Switch;
    const onRowTap = (e) => {
        if (!inline || e.target.closest('button, input, select, a, label')) return;
        e.currentTarget.querySelector('input[type="checkbox"]:not(:disabled)')?.click();
    };
    const more = () => choose({
        title: r.title,
        actions: [{ id: 'reset', label: 'Reset to default', icon: <RotateCcw size={18} />, onSelect: () => { touch(r.id); r.reset(); } }],
    });
    return (
        <li id={`st-${r.id}`} className={`mx-st-row${inline ? ' is-inline' : ''}${r.full ? ' is-full' : ''}`}
            onPointerDownCapture={() => touch(r.id)} onKeyDownCapture={() => touch(r.id)} onFocusCapture={() => touch(r.id)} onClick={onRowTap}>
            <div className="mx-st-head">
                <div className="mx-st-text">
                    <span className="mx-st-title">
                        {r.title}
                        {r.changed && <i className="mx-st-dot" title="Changed from the default" aria-label="Changed from the default" />}
                        {saved && <SavedTick />}
                    </span>
                    {r.desc && <span className="mx-st-desc">{r.desc}</span>}
                </div>
                {inline && <div className="mx-st-ctl">{r.control}</div>}
                {r.reset && <button type="button" className="mx-st-more" onClick={more} aria-label={`More for ${r.title}`}><MoreHorizontal size={20} /></button>}
            </div>
            {!inline && <div className="mx-st-control">{r.control}</div>}
        </li>
    );
}

function RowList({ rows, savedRow, touch }) {
    return <ul className="mx-st-rows">{rows.map(r => <SettingRow key={r.id} r={r} saved={savedRow === r.id} touch={touch} />)}</ul>;
}

/* ---------- Root ---------- */

function Root({ st }) {
    const nav = useMobileNav();
    const { profile } = useProfile();
    const { status, syncNow } = useAccount();
    const [query, setQuery] = useState('');
    const matches = useMemo(() => matchRows(st.rows, query), [st.rows, query]);
    const q = query.trim();
    const sub = (g) => {
        const n = st.changedBy[g.id];
        if (g.id === 'account') return status?.signedIn ? `Signed in${status.email ? ` as ${status.email}` : ''}` : g.blurb;
        return n ? `${g.blurb}` : g.blurb;
    };
    return (
        <Screen title="Settings" subtitle="Make it yours" back={undefined} onRefresh={status?.signedIn ? async () => { await syncNow?.(); } : undefined}>
            <div className="mx-st-search">
                <Search size={17} aria-hidden="true" />
                <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find a setting" aria-label="Find a setting" enterKeyHint="search" />
                {query && <button type="button" onClick={() => setQuery('')} aria-label="Clear search"><X size={16} /></button>}
            </div>

            {q ? (
                matches.length === 0 ? (
                    <EmptyHero icon={<Search size={28} />} title={`No setting matches "${q}"`} body='Try a simpler word like "sound", "sleep", "backup" or "shortcut".' />
                ) : (
                    <>
                        <p className="mx-st-count" role="status">{matches.length} setting{matches.length === 1 ? '' : 's'} for "{q}"</p>
                        {GROUPS.filter(g => matches.some(r => r.group === g.id)).map(g => (
                            <section key={g.id} className="mx-st-block">
                                <h2 className="mx-section-title">{g.label}</h2>
                                <div className="mx-st-card"><RowList rows={matches.filter(r => r.group === g.id)} savedRow={st.savedRow} touch={st.touch} /></div>
                            </section>
                        ))}
                    </>
                )
            ) : (
                <>
                    <ListSection>
                        <ListRow onClick={() => nav.push('/profile')} chevron minHeight={64}
                            leading={<span className="mx-st-avatar"><Avatar value={profile.photo}>{profile.name ? profile.name[0].toUpperCase() : <User size={20} />}</Avatar></span>}
                            title={profile.name || 'Your profile'} subtitle="View profile" />
                    </ListSection>
                    <ListSection>
                        {GROUPS.map(g => {
                            const Icon = g.icon;
                            const n = st.changedBy[g.id];
                            return (
                                <ListRow key={g.id} onClick={() => nav.push(`/settings?group=${g.id}`)} chevron icon={<Icon size={18} />} title={g.label}
                                    subtitle={sub(g)} meta={n ? <span className="mx-st-badge" aria-label={`${n} changed`}>{n}</span> : undefined} data-group={g.id} />
                            );
                        })}
                    </ListSection>
                    {st.totalChanged > 0 && (
                        <ListSection footer={`${st.totalChanged} setting${st.totalChanged === 1 ? '' : 's'} differ from the defaults. Your data is never touched.`}>
                            <ListRow onClick={st.resetAll} icon={<RotateCcw size={18} />} title="Reset all settings" danger />
                        </ListSection>
                    )}
                </>
            )}
            <p className="mx-st-credit">Built by Thamaraiselvan S</p>
        </Screen>
    );
}

/* ---------- Subpage ---------- */

function Group({ st, group, flashRow }) {
    const g = GROUPS.find(x => x.id === group);
    const { status, syncNow } = useAccount();
    const rows = useMemo(() => st.rows.filter(r => r.group === group), [st.rows, group]);
    const done = useRef(false);

    useEffect(() => {
        if (!flashRow || done.current || !rows.some(r => r.id === flashRow)) return undefined;
        const t = setTimeout(() => {
            done.current = true;
            const el = document.getElementById(`st-${flashRow}`);
            if (!el) return;
            el.scrollIntoView({ block: 'center' });
            el.classList.add('is-flash');
            setTimeout(() => el.classList.remove('is-flash'), 1600);
        }, 360);
        return () => clearTimeout(t);
    }, [flashRow, rows]);

    const changed = st.changedBy[group] || 0;
    const canReset = g.resetKeys.length > 0 || g.resetTheme;
    return (
        <Screen title={g.label} subtitle={g.blurb} back large search={false} tabBar={false}
            onRefresh={group === 'account' && status?.signedIn ? async () => { await syncNow?.(); } : undefined}>
            {canReset && changed > 0 && (
                <div className="mx-st-sectionbar">
                    <span>{changed} setting{changed === 1 ? '' : 's'} changed from the default.</span>
                </div>
            )}
            <div className="mx-st-card"><RowList rows={rows} savedRow={st.savedRow} touch={st.touch} /></div>
            {canReset && changed > 0 && (
                <div className="mx-st-resets">
                    <button type="button" className="mx-btn mx-btn-ghost" onClick={() => st.resetGroup(g)}><RotateCcw size={16} /> Reset this section</button>
                    {st.totalChanged > changed && <button type="button" className="mx-btn mx-btn-ghost" onClick={st.resetAll}>Reset all settings</button>}
                </div>
            )}
        </Screen>
    );
}

/* ---------- Screen (route /settings/*) ---------- */

export default function SettingsScreen() {
    const { search, state: locState } = useLocation();
    const nav = useMobileNav();
    const st = useSettingsRows();
    const p = new URLSearchParams(search);
    const rowId = p.get('row');
    const rowGroup = rowId ? st.rows.find(r => r.id === rowId)?.group : null;
    const param = p.get('group');
    const group = GROUPS.some(g => g.id === param) ? param : rowGroup;

    // /settings?row=<id> (from the command palette): open that row's group, then tidy the URL so Back goes to the previous page.
    useEffect(() => {
        if (rowId && rowGroup) { nav.replace(`/settings?group=${rowGroup}`, { flashRow: rowId }); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [rowId, rowGroup]);

    if (group) return <Group st={st} group={group} flashRow={rowId || locState?.flashRow || null} />;
    return <Root st={st} />;
}
