// WEB-ONLY. Bottom tab bar: Today, Tasks, Focus, Calendar, More. Badges come from useNavSignals (same rules as the desktop sidebar,
// counts only when Settings > Sidebar > show counts is on). Focus shows a live ring + mm:ss while the timer runs.
// data-tour: the bar is "sidebar", items are nav-today/tasks/focus/calendar/more; the More icon doubles as group-grow, its label nav-momentum,
// so the quick tour spotlights real UI on phones.
import React from 'react';
import { useLocation } from 'react-router-dom';
import { TABS, tabForPath } from '../lib/routes';
import { useMobileNav } from '../hooks/useMobileNav';
import useNavSignals from '../../../layouts/useNavSignals';
import { TODAY_GLYPHS } from '../../../layouts/navItems';
import { ringState } from '../../../utils/navSignals';
import { useSettings } from '../../../context/SettingsContext';
import { useTimerContext } from '../../../context/TimerContext';
import { useAccount } from '../../../context/AccountContext';

const R = 15;
const C = 2 * Math.PI * R;
const MORE_IDS = ['goals', 'habits', 'notes', 'diary', 'wellness', 'momentum', 'extensions'];

export default function TabBar({ visible = true }) {
    const { pathname, search } = useLocation();
    const nav = useMobileNav();
    const { settings } = useSettings();
    const { signals, glyph } = useNavSignals();
    const { mode, sessionType, timeLeft, duration, formatTime } = useTimerContext();
    const { syncStatus, status } = useAccount();
    const active = tabForPath(pathname, search);
    const counts = Boolean(settings.sidebar?.showCounts);
    const running = mode === 'running' || mode === 'paused';
    const ring = ringState({ timeLeft, duration });
    const syncError = status?.signedIn && syncStatus?.state === 'error';

    const mark = (sig, extra) => {
        if (!sig && !extra) return null;
        const n = sig?.count || 0;
        return <span className={`mx-tab-mark${counts && n ? ' has-count' : ''}${extra ? ' is-warn' : ''}`} aria-hidden="true">{counts && n ? (n > 9 ? '9+' : n) : null}</span>;
    };
    const moreSig = MORE_IDS.map((id) => signals[id]).find(Boolean);

    return (
        <nav className={`mx-tabbar${visible ? '' : ' is-hidden'}`} aria-label="Main" data-tour="sidebar" aria-hidden={visible ? undefined : 'true'}>
            {TABS.map((t) => {
                const on = active === t.id;
                const Icon = t.id === 'today' ? (TODAY_GLYPHS[glyph] || t.icon) : t.icon;
                const sig = signals[t.id];
                return (
                    <button key={t.id} type="button" className={`mx-tab${on ? ' is-on' : ''}`} data-tour={`nav-${t.id}`}
                        aria-current={on ? 'page' : undefined} tabIndex={visible ? 0 : -1}
                        aria-label={sig?.reason ? `${t.label}. ${sig.reason}` : t.label}
                        onClick={() => { nav.toTab(t.id); if (on) window.dispatchEvent(new Event('shuuchuu:mx-scroll-top')); }}>
                        <span className="mx-tab-icon" data-tour={t.id === 'more' ? 'group-grow' : undefined}>
                            {t.id === 'focus' && running ? (
                                <svg className={`mx-tab-ring${mode === 'paused' ? ' is-paused' : ''}${sessionType !== 'focus' ? ' is-break' : ''}`} viewBox="0 0 36 36" aria-hidden="true">
                                    <circle className="trk" cx="18" cy="18" r={R} />
                                    <circle className="bar" cx="18" cy="18" r={R} strokeDasharray={C} strokeDashoffset={C * (1 - ring.fraction)} transform="rotate(-90 18 18)" />
                                </svg>
                            ) : (
                                <Icon size={24} strokeWidth={on ? 2.4 : 2} fill={on && t.id !== 'focus' && t.id !== 'more' ? 'currentColor' : 'none'} fillOpacity={0.16} />
                            )}
                            {t.id === 'more' ? mark(moreSig, syncError) : t.id !== 'focus' ? mark(sig) : null}
                        </span>
                        <span className="mx-tab-label" data-tour={t.id === 'more' ? 'nav-momentum' : undefined}>
                            {t.id === 'focus' && running ? formatTime(timeLeft) : t.label}
                        </span>
                    </button>
                );
            })}
        </nav>
    );
}
