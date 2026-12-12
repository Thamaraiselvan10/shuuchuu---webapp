import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { X, Coffee } from '../icons';
import { useSettings } from '../../context/SettingsContext';
import { useTimerContext } from '../../context/TimerContext';
import { onNavigate, sendNativeNotification } from '../../platform';
import { BREAK_KINDS, PRACTICES } from '../../data/practices';
import { breakTick } from '../../utils/wellnessRules';
import './wellness.css';
import { Emoji } from '../icons/Emoji';

/*
 * App-wide Wellness engine (WELL-3, WELL-4). Mounted once inside the Router.
 * - Break reminders after continuous activity in the app; never during focus.
 * - Opens pages when a Windows notification is clicked.
 * The Wellness page dispatches 'shuuchuu:break-taken' when a practice is done.
 */
const WellnessEngine = () => {
    const navigate = useNavigate();
    const { settings } = useSettings();
    const { mode } = useTimerContext();
    const cfg = settings.wellness || {};
    const breaks = cfg.breaks || { enabled: true, everyMin: 50 };
    const [card, setCard] = useState(null);        // { kind }
    const state = useRef({ activeSince: null, lastInput: Date.now(), snoozeUntil: null });
    const rotation = useRef(Number(localStorage.getItem('wellness_break_rotation') || 0));
    const live = useRef({});
    live.current = { breaks, mode };

    // Notification clicks -> open a page.
    useEffect(() => onNavigate((route) => navigate(route)), [navigate]);

    // Activity tracking.
    useEffect(() => {
        const mark = () => { state.current.lastInput = Date.now(); };
        const evs = ['pointerdown', 'keydown', 'wheel', 'mousemove'];
        evs.forEach(e => window.addEventListener(e, mark, { passive: true }));
        const onBreak = () => { state.current.activeSince = null; state.current.lastInput = Date.now(); setCard(null); };
        window.addEventListener('shuuchuu:break-taken', onBreak);
        return () => {
            evs.forEach(e => window.removeEventListener(e, mark));
            window.removeEventListener('shuuchuu:break-taken', onBreak);
        };
    }, []);

    // Break reminder loop.
    useEffect(() => {
        const t = setInterval(() => {
            const { breaks: b, mode: m } = live.current;
            const { state: next, remind } = breakTick(state.current, {
                now: Date.now(), everyMin: b.everyMin || 50, focusing: m === 'running', enabled: b.enabled !== false,
            });
            state.current = next;
            if (!remind) return;
            const kind = BREAK_KINDS[rotation.current % BREAK_KINDS.length];
            rotation.current += 1;
            localStorage.setItem('wellness_break_rotation', String(rotation.current));
            const p = PRACTICES[kind];
            setCard({ kind });
            if (!document.hasFocus()) {
                sendNativeNotification({ title: `Time for a short break`, body: `${b.everyMin} minutes at the screen. ${p.title}, about ${p.minutes} min?`, route: `/wellness?practice=${kind}` });
            }
        }, 20000);
        return () => clearInterval(t);
    }, []);

    if (!card) return null;
    const p = PRACTICES[card.kind];
    return (
        <div className="wl-breakcard" role="status">
            <span className="wl-breakcard-emoji"><Emoji e={p.emoji} /></span>
            <div className="wl-breakcard-text">
                <strong>Time for a short break</strong>
                <span>{breaks.everyMin} min at the screen. {p.title}, about {p.minutes} min.</span>
                <div className="wl-breakcard-actions">
                    <button type="button" className="tk-btn tk-btn-primary" onClick={() => { setCard(null); navigate(`/wellness?practice=${card.kind}`); }}><Coffee size={14} /> Start</button>
                    <button type="button" className="tk-btn tk-btn-ghost" onClick={() => { state.current.snoozeUntil = Date.now() + 10 * 60000; state.current.activeSince = Date.now() - ((breaks.everyMin || 50) * 60000); setCard(null); }}>In 10 min</button>
                    <button type="button" className="tk-btn tk-btn-quiet" onClick={() => setCard(null)}>Skip</button>
                </div>
            </div>
            <button type="button" className="tk-icon-btn" onClick={() => setCard(null)} aria-label="Dismiss"><X size={14} /></button>
        </div>
    );
};

export default WellnessEngine;
