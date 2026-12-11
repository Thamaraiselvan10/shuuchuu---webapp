import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Lightbulb, Puzzle, ShieldCheck, Trash2 } from '../components/icons';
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

const Extensions = () => {
    const [interest, setInterest] = useState({});
    const [suggestions, setSuggestions] = useState([]);
    const [draft, setDraft] = useState('');
    const [openId, setOpenId] = useState(null);
    const [error, setError] = useState('');
    const [ready, setReady] = useState(false);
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

    return (
        <div className="ex-page">
            <header className="ex-hero">
                <span className="ex-hero-art" aria-hidden="true"><Puzzle size={30} /></span>
                <div>
                    <h1 className="ex-hero-title">Make Shuuchuu yours.</h1>
                    <p className="ex-hero-lede">Add the tools your life needs, and nothing else. Extensions are coming soon.</p>
                    {count > 0 && <p className="ex-hero-count" aria-live="polite">You'd use {count} of {EXTENSIONS.length}. Thank you, that helps us decide what to build first.</p>}
                </div>
            </header>

            {SHELVES.map(shelf => (
                <section key={shelf.id} className="ex-shelf" aria-labelledby={`ex-shelf-${shelf.id}`}>
                    <div className="ex-shelf-head">
                        <h2 id={`ex-shelf-${shelf.id}`}>{shelf.label}</h2>
                        <span>{shelf.blurb}</span>
                    </div>
                    <ul className="ex-grid">
                        {EXTENSIONS.filter(x => x.shelf === shelf.id).map(ext => (
                            <ExtensionCard key={ext.id} ext={ext} interested={Boolean(interest[ext.id])} onToggle={toggle} onOpen={(x) => setOpenId(x.id)} />
                        ))}
                    </ul>
                </section>
            ))}

            <section className="ex-ask" aria-labelledby="ex-ask-title">
                <h2 id="ex-ask-title"><Lightbulb size={17} /> Something else?</h2>
                <p>What tool would you add?</p>
                <form onSubmit={saveIdea} className="ex-ask-form">
                    <input value={draft} maxLength={300} onChange={(e) => setDraft(e.target.value)} placeholder="For example: a plant care log" aria-label="What tool would you add?" />
                    <button type="submit" className="tk-btn tk-btn-primary" disabled={!draft.trim()}>Save my idea</button>
                </form>
                <p className="ex-fine">Saved on this computer and included in your backups. Nothing is sent anywhere.</p>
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
