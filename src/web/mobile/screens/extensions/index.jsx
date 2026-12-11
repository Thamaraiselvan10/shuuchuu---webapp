// WEB-ONLY. Extensions (coming soon) on phones: hero, shelves of cards, detail sheet, idea box with swipe-to-delete + Undo.
// Logic: useExtensionsData.js (mirrors src/pages/Extensions.jsx). Leaf UI: ExtensionCard, ExtensionSheet.
import React, { useState } from 'react';
import { Lightbulb, Puzzle, ShieldCheck, Trash2 } from '../../../../components/icons';
import { EXTENSIONS, EXTENSIONS_BY_ID, SHELVES } from '../../../../data/extensions';
import ExtensionCard from '../../../../components/extensions/ExtensionCard';
import ExtensionSheet from '../../../../components/extensions/ExtensionSheet';
import Screen from '../../components/Screen';
import SwipeRow from '../../components/SwipeRow';
import { useExtensionsData } from './useExtensionsData';
import '../../../../components/tasks/tasks.css';
import '../../../../components/extensions/extensions.css';
import './extensions.css';

function Body() {
    const x = useExtensionsData();
    const [openId, setOpenId] = useState(null);
    return (
        <div className="ex-page mx-ex">
            <header className="ex-hero">
                <span className="ex-hero-art" aria-hidden="true"><Puzzle size={30} /></span>
                <div>
                    <h1 className="ex-hero-title">Make Shuuchuu yours.</h1>
                    <p className="ex-hero-lede">Add the tools your life needs, and nothing else. Extensions are coming soon.</p>
                    {x.count > 0 && <p className="ex-hero-count" aria-live="polite">You'd use {x.count} of {EXTENSIONS.length}. Thank you, that helps us decide what to build first.</p>}
                </div>
            </header>

            {SHELVES.map(shelf => (
                <section key={shelf.id} className="ex-shelf" aria-labelledby={`ex-shelf-${shelf.id}`}>
                    <div className="ex-shelf-head">
                        <h2 id={`ex-shelf-${shelf.id}`}>{shelf.label}</h2>
                        <span>{shelf.blurb}</span>
                    </div>
                    <ul className="ex-grid">
                        {EXTENSIONS.filter(e => e.shelf === shelf.id).map(ext => (
                            <ExtensionCard key={ext.id} ext={ext} interested={Boolean(x.interest[ext.id])} onToggle={x.toggle} onOpen={(e) => setOpenId(e.id)} />
                        ))}
                    </ul>
                </section>
            ))}

            <section className="ex-ask" aria-labelledby="ex-ask-title">
                <h2 id="ex-ask-title"><Lightbulb size={17} /> Something else?</h2>
                <p>What tool would you add?</p>
                <form onSubmit={x.saveIdea} className="ex-ask-form">
                    <input value={x.draft} maxLength={300} onChange={(e) => x.setDraft(e.target.value)} placeholder="For example: a plant care log" aria-label="What tool would you add?" enterKeyHint="send" />
                    <button type="submit" className="tk-btn tk-btn-primary" disabled={!x.draft.trim()}>Save my idea</button>
                </form>
                <p className="ex-fine">Saved on this device and included in your backups. Nothing is sent anywhere.</p>
                {x.error && <p className="ex-error" role="alert">{x.error}</p>}
                {x.suggestions.length > 0 && (
                    <ul className="ex-ideas">
                        {x.suggestions.map(s => (
                            <li key={s.at}>
                                <SwipeRow fullSwipeCommits="trailing" trailing={[{ id: 'del', label: 'Remove', icon: <Trash2 size={20} />, color: 'var(--danger)', onCommit: () => x.removeIdea(s) }]}>
                                    <div className="mx-ex-idea">
                                        <span>{s.text}</span>
                                        <button type="button" onClick={() => x.removeIdea(s)} aria-label={`Remove idea: ${s.text}`}><Trash2 size={16} /></button>
                                    </div>
                                </SwipeRow>
                            </li>
                        ))}
                    </ul>
                )}
            </section>

            <p className="ex-trust"><ShieldCheck size={16} /> Extensions will run inside Shuuchuu, work offline, and never see your diary unless you allow it.</p>

            <ExtensionSheet ext={openId ? EXTENSIONS_BY_ID[openId] : null} interested={Boolean(openId && x.interest[openId])} onToggle={x.toggle} onClose={() => setOpenId(null)} />
        </div>
    );
}

export default function ExtensionsScreen() {
    return (
        <Screen title="Extensions" subtitle="Coming soon" back search={false} large>
            <Body />
        </Screen>
    );
}
