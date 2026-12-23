import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Lightbulb, ShieldCheck, Sparkles, Trash2 } from '../components/icons';
import { EXTENSIONS, EXTENSIONS_BY_ID, SHELVES } from '../data/extensions';
import { extensionService } from '../services/appMetaService';
import ExtensionCard from '../components/extensions/ExtensionCard';
import ExtensionSheet from '../components/extensions/ExtensionSheet';
import { deleteWithUndo } from '../utils/undo';
import '../components/tasks/tasks.css';
import '../components/extensions/extensions.css';

/*
 * Extensions: Coming soon (EXT-1). Brief: docs/phase-one/briefs/extensions.md
 * Shows the vision honestly. Nothing installs. The only actions are a private
 * "I'd use this" toggle and a suggestion box, both saved locally (app_meta, in backups).
 * No network calls.
 */

const MAX_SUGGESTIONS = 20;

/* EXT-3: three soft puzzle pieces fitting together, in the accent. Code-drawn, no image files. */
const PuzzleArt = () => (
    <svg className="ex-hero-art" width="96" height="96" viewBox="0 0 96 96" aria-hidden="true" focusable="false">
        <circle className="ex-art-glow" cx="48" cy="48" r="44" />
        <path className="ex-art-a" d="M18 22 H40 V30 a6 6 0 1 1 0 12 V50 H18 Z" />
        <path className="ex-art-b" d="M44 22 H70 V48 H62 a6 6 0 1 0 -12 0 H44 V40 a6 6 0 1 0 0 -12 Z" />
        <path className="ex-art-c" d="M26 56 H50 a6 6 0 1 0 12 0 H70 V78 H26 Z" transform="translate(0 2)" />
        <circle className="ex-art-spark" cx="78" cy="18" r="3" />
        <circle className="ex-art-spark is-b" cx="14" cy="70" r="2" />
    </svg>
);

const Extensions = () => {
    const [interest, setInterest] = useState({});
    const [suggestions, setSuggestions] = useState([]);
    const [draft, setDraft] = useState('');
    const [openId, setOpenId] = useState(null);
    const [error, setError] = useState('');
    const [ready, setReady] = useState(false);
    const [shelf, setShelf] = useState('all'); // EXT-3: All | body | mind | life
    const ideasRef = useRef(suggestions);
    ideasRef.current = suggestions;

    useEffect(() => {
        let alive = true;
        Promise.all([extensionService.getInterest(), extensionService.getSuggestions()])
            .then(([i, s]) => { if (alive) { setInterest(i); setSuggestions(s); setReady(true); } })
            .catch((e) => { console.error('Extensions: could not load saved choices', e); if (alive) setReady(true); });
        return () => { alive = false; };
    }, []);

    const toggle = useCallback((id) => {
        if (!ready) return;
        const next = { ...interest };
        if (next[id]) delete next[id]; else next[id] = true;
        setInterest(next);
        extensionService.setInterest(next).catch((e) => { console.error('Extensions: could not save', e); setError('Could not save that choice.'); });
    }, [interest, ready]);

    const saveIdea = (e) => {
        e.preventDefault();
        const text = draft.trim();
        if (!text) return;
        const next = [{ text, at: new Date().toISOString() }, ...suggestions].slice(0, MAX_SUGGESTIONS);
        setSuggestions(next);
        setDraft('');
        setError('');
        extensionService.setSuggestions(next).catch((err) => { console.error('Extensions: could not save', err); setError('Could not save your idea.'); });
    };

    const saveIdeas = (next) => {
        setSuggestions(next);
        return extensionService.setSuggestions(next).catch((err) => console.error('Extensions: could not save', err));
    };

    // Small and reversible: remove at once, Undo puts the idea back in its place (UI-1).
    const removeIdea = (idea) => deleteWithUndo({
        message: 'Idea removed.',
        remove: () => saveIdeas(ideasRef.current.filter(s => s.at !== idea.at)),
        restore: () => {
            const cur = ideasRef.current;
            if (cur.some(s => s.at === idea.at)) return undefined;
            return saveIdeas([...cur, idea].sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, MAX_SUGGESTIONS));
        },
    });

    const count = EXTENSIONS.filter(x => interest[x.id]).length;
    const shown = shelf === 'all' ? EXTENSIONS : EXTENSIONS.filter(x => x.shelf === shelf);
    const shelfLabel = (id) => SHELVES.find(s => s.id === id)?.label;
    const blurb = shelf === 'all' ? 'Every tool, in one place.' : SHELVES.find(s => s.id === shelf)?.blurb;

    return (
        <div className="ex-page">
            {/* EXT-3: hero with a code-drawn puzzle, one honest "Coming soon" for the whole page */}
            <header className="ex-hero">
                <PuzzleArt />
                <div className="ex-hero-text">
                    <h1 className="ex-hero-title">Extensions</h1>
                    <p className="ex-hero-lede">Make Shuuchuu yours. Add only the tools your life needs, and nothing else.</p>
                    <span className="ex-hero-soon"><Sparkles size={13} /> Coming soon. Nothing installs yet; tell us what you'd use.</span>
                </div>
            </header>

            <div className="ex-bar">
                <div className="ex-filter" role="radiogroup" aria-label="Show extensions for">
                    {[{ id: 'all', label: 'All' }, ...SHELVES].map(o => {
                        const n = o.id === 'all' ? EXTENSIONS.length : EXTENSIONS.filter(x => x.shelf === o.id).length;
                        return (
                            <button key={o.id} type="button" role="radio" aria-checked={shelf === o.id} className={shelf === o.id ? 'is-on' : ''} onClick={() => setShelf(o.id)}>
                                {o.label} <span>{n}</span>
                            </button>
                        );
                    })}
                </div>
                <span className={`ex-count ${count ? 'is-on' : ''}`} aria-live="polite">{count ? `You'd use ${count} of ${EXTENSIONS.length}` : 'Tap "I\'d use this" on the ones you want'}</span>
            </div>
            <p className="ex-blurb">{blurb}</p>

            <ul className="ex-tiles">
                {shown.map(ext => (
                    <ExtensionCard key={ext.id} ext={ext} shelfLabel={shelf === 'all' ? shelfLabel(ext.shelf) : null} interested={Boolean(interest[ext.id])} onToggle={toggle} onOpen={(x) => setOpenId(x.id)} />
                ))}
            </ul>

            <section className="ex-ask" aria-labelledby="ex-ask-title">
                <div className="ex-ask-head">
                    <span className="ex-ask-icon" aria-hidden="true"><Lightbulb size={17} /></span>
                    <div>
                        <h2 id="ex-ask-title">Something else?</h2>
                        <p>What tool would you add? Saved on this computer and in your backups. Nothing is sent anywhere.</p>
                    </div>
                </div>
                <form onSubmit={saveIdea} className="ex-ask-form">
                    <input value={draft} maxLength={300} onChange={(e) => setDraft(e.target.value)} placeholder="For example: a plant care log" aria-label="What tool would you add?" />
                    <button type="submit" className="tk-btn tk-btn-primary" disabled={!draft.trim()}>Save my idea</button>
                </form>
                {error && <p className="ex-error" role="alert">{error}</p>}
                {suggestions.length > 0 && (
                    <ul className="ex-ideas">
                        {suggestions.map(s => (
                            <li key={s.at}>
                                <span>{s.text}</span>
                                <button type="button" onClick={() => removeIdea(s)} aria-label={`Remove idea: ${s.text}`}><Trash2 size={13} /></button>
                            </li>
                        ))}
                    </ul>
                )}
            </section>

            <p className="ex-trust"><ShieldCheck size={16} /> Extensions will run inside Shuuchuu, work offline, and never see your diary unless you allow it.</p>

            <ExtensionSheet ext={openId ? EXTENSIONS_BY_ID[openId] : null} interested={Boolean(openId && interest[openId])} onToggle={toggle} onClose={() => setOpenId(null)} />
        </div>
    );
};

export default Extensions;
