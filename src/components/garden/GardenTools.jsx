import React, { useEffect, useRef } from 'react';
import { Armchair, Compost, Droplets, Hand, Hoe, Lock, Sickle, Sprout, Sun, WateringCan, Wheelbarrow } from '../icons';
import { KINDS, SPECIES_BY_ID, speciesOfKind } from '../../data/gardenSpecies';
import { TOOLS, CAN_MAX, canText, growText, lockedText } from '../../utils/gardenTools';
import { speciesUnlocked } from '../../utils/gardenEssence';
import { DECOR } from '../../data/gardenDecor';
import { decorLockedText, decorUnlocked } from '../../utils/gardenRelax';

/*
 * Shuuchuu Garden tool bar and seed pouch (GAME-8, G-C). Prefix: gd-. Keys 1 to 8 pick a tool (8 is Decor, GAME-8 G-E); Esc goes back to Hands.
 * The bar lives in the GameShell toolbar slot (bottom left of the stage); the pouch opens above it.
 */

export const TOOL_ICON = { Hand, Sickle, Hoe, Compost, Sprout, WateringCan, Sun, Armchair, Wheelbarrow };

const POUCH_LABEL = { flower: 'Flowers', shrub: 'Shrubs', tree: 'Trees' };

export const ToolBar = ({ tool, onTool, species, seedCount, can, sun, pouchOpen, onRefill, decor, decorOpen, barrow, onBarrow }) => (
    <div className="gm-toolbar gd-tools" role="toolbar" aria-label="Garden tools">
        {TOOLS.map(t => {
            const Icon = TOOL_ICON[t.icon];
            const on = tool === t.id;
            const sp = t.id === 'seeds' ? SPECIES_BY_ID[species] : null;
            return (
                <button
                    key={t.id} type="button" data-tool={t.id}
                    className={`gd-tool ${on ? 'is-on' : ''}`} aria-pressed={on} aria-keyshortcuts={t.key}
                    aria-haspopup={t.id === 'seeds' || t.id === 'decor' ? 'dialog' : undefined} aria-expanded={t.id === 'seeds' ? pouchOpen : t.id === 'decor' ? decorOpen : undefined}
                    title={`${t.label} (${t.key}). ${t.tip}`} onClick={() => onTool(t.id)}
                >
                    {sp && on ? <span className="gd-tool-emoji" aria-hidden="true">{sp.emoji}</span> : <Icon size={16} />}
                    <span className="gd-tool-label">{t.id === 'seeds' && sp ? sp.name : t.id === 'decor' && decor ? decor.name : t.label}</span>
                    {t.id === 'seeds' && sp && <span className="gd-count" title="Seeds left">{seedCount}</span>}
                    {t.id === 'water' && <span className={`gd-count ${can <= 0 ? 'is-empty' : ''}`} title={`Watering can: ${canText(can)}`}>{can}</span>}
                    {t.id === 'sun' && <span className={`gd-count is-sun ${sun <= 0 ? 'is-empty' : ''}`} title="Sunshine drops held">{sun}</span>}
                </button>
            );
        })}
        <span className="gd-sep" aria-hidden="true" />
        {barrow && (
            <button
                type="button" className={`gd-tool gd-barrow ${barrow.on ? 'is-on' : ''}`} aria-pressed={barrow.on} aria-keyshortcuts="X"
                title={barrow.on ? 'Wheelbarrow on: Clear, Till and Compost work a 2 by 2 patch (X)' : 'Wheelbarrow: work a 2 by 2 patch at a time with Clear, Till and Compost (X)'} onClick={onBarrow}
            >
                <Wheelbarrow size={16} /><span className="gd-tool-label">Wheelbarrow</span>
            </button>
        )}
        <button type="button" className="gd-can" disabled={can >= CAN_MAX} onClick={onRefill} title={can >= CAN_MAX ? `The can is full (${canText(can)})` : `Refill the can, ${canText(can)} (or click the well or the stream)`} aria-label={`Refill the watering can, ${canText(can)}`}>
            <Droplets size={16} />
            <span className="gd-can-bar" aria-hidden="true"><i style={{ width: `${(can / CAN_MAX) * 100}%` }} /></span>
        </button>
    </div>
);

export const SeedPouch = ({ seeds, level, species, onPick, onClose }) => {
    const ref = useRef(null);
    useEffect(() => {
        const first = ref.current?.querySelector('button.gd-seed:not([aria-disabled="true"])');
        (first || ref.current)?.focus();
        const away = (e) => { if (!e.target.closest?.('.gd-pouch, [data-tool="seeds"]')) onClose(); };
        document.addEventListener('pointerdown', away);
        return () => document.removeEventListener('pointerdown', away);
    }, [onClose]);
    const have = (id) => Number(seeds[id]) || 0;
    const owned = KINDS.flatMap(k => speciesOfKind(k)).filter(s => speciesUnlocked(s.id, level) && have(s.id) > 0);
    return (
        <div className="gd-pouch" ref={ref} role="dialog" aria-label="Seed pouch" tabIndex={-1}>
            <div className="gd-pouch-head">
                <strong>Seed pouch</strong>
                <span>{owned.length ? 'Pick a seed, then click or drag over tilled soil.' : 'No seeds right now. Plants give a seed back when they return, and a focus session brings sunshine.'}</span>
            </div>
            <div className="gd-pouch-body">
                {KINDS.map(kind => (
                    <section key={kind} className="gd-pouch-group" aria-label={POUCH_LABEL[kind]}>
                        <h4>{POUCH_LABEL[kind]}{kind === 'tree' ? <em>2 by 2 tiles</em> : null}</h4>
                        <div className="gd-pouch-grid">
                            {speciesOfKind(kind).map(sp => {
                                const open = speciesUnlocked(sp.id, level);
                                const n = have(sp.id);
                                const usable = open && n > 0;
                                return (
                                    <button
                                        key={sp.id} type="button" className={`gd-seed ${species === sp.id ? 'is-picked' : ''} ${usable ? '' : 'is-faded'}`}
                                        aria-disabled={usable ? undefined : 'true'} aria-pressed={species === sp.id}
                                        onClick={() => { if (usable) onPick(sp.id); }}
                                    >
                                        <span className="gd-seed-art" aria-hidden="true">{sp.emoji}</span>
                                        <span className="gd-seed-text">
                                            <strong>{sp.name}</strong>
                                            <em>{open ? `${growText(sp.growHours)} · ${sp.essence} essence` : lockedText(sp.unlockLevel)}</em>
                                        </span>
                                        {open ? <span className="gd-seed-n" title="Seeds you hold">{n}</span> : <Lock size={13} className="gd-seed-lock" aria-hidden="true" />}
                                    </button>
                                );
                            })}
                        </div>
                    </section>
                ))}
            </div>
        </div>
    );
};

/** The decor box: lantern, sprinkler, bench, bird bath (GAME-8 G-E). Pick one, then click cleared ground. Everything is free. */
export const DecorBox = ({ level, item, onPick, onClose }) => {
    const ref = useRef(null);
    useEffect(() => {
        const first = ref.current?.querySelector('button.gd-seed:not([aria-disabled="true"])');
        (first || ref.current)?.focus();
        const away = (e) => { if (!e.target.closest?.('.gd-pouch, [data-tool="decor"]')) onClose(); };
        document.addEventListener('pointerdown', away);
        return () => document.removeEventListener('pointerdown', away);
    }, [onClose]);
    return (
        <div className="gd-pouch gd-decor-box" ref={ref} role="dialog" aria-label="Decor box" tabIndex={-1}>
            <div className="gd-pouch-head">
                <strong>Decor box</strong>
                <span>Pick something, then click cleared ground to place it. Pick it up again with Hands.</span>
            </div>
            <div className="gd-pouch-body">
                <div className="gd-pouch-grid">
                    {DECOR.map(d => {
                        const open = decorUnlocked(d.id, level);
                        return (
                            <button
                                key={d.id} type="button" className={`gd-seed ${item === d.id ? 'is-picked' : ''} ${open ? '' : 'is-faded'}`}
                                aria-disabled={open ? undefined : 'true'} aria-pressed={item === d.id} onClick={() => { if (open) onPick(d.id); }}
                            >
                                <span className="gd-seed-art" aria-hidden="true">{d.emoji}</span>
                                <span className="gd-seed-text"><strong>{d.name}</strong><em>{open ? d.tip : decorLockedText(d.id)}</em></span>
                                {!open && <Lock size={13} className="gd-seed-lock" aria-hidden="true" />}
                            </button>
                        );
                    })}
                </div>
            </div>
        </div>
    );
};
