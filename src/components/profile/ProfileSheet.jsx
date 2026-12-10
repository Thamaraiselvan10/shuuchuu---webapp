import React, { useEffect, useRef, useState } from 'react';
import ReactDOM from 'react-dom';
import { X, Upload, Plus } from 'lucide-react';
import { GOAL_COLORS } from '../../utils/goalInsights';
import { MASCOTS as DRAWN, mascotValue } from './mascots';

const MASCOTS = ['avatar1', 'avatar2', 'avatar3', 'avatar4', 'avatar5'].map(id => ({ id, src: `./avatars/${id}.gif` }));
const MAX_VALUES = 3;

/** Resize to a small square JPEG so the profile stays light in storage. */
const resizeImage = (file, size = 320) => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = () => {
        const img = new Image();
        img.onerror = reject;
        img.onload = () => {
            const s = Math.min(img.width, img.height);
            const c = document.createElement('canvas');
            c.width = size;
            c.height = size;
            c.getContext('2d').drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size);
            resolve(c.toDataURL('image/jpeg', 0.86));
        };
        img.src = reader.result;
    };
    reader.readAsDataURL(file);
});

/**
 * Edit profile in a side sheet. The page's identity card shows the draft live
 * (onDraft), so you see what you are changing as you type.
 */
const ProfileSheet = ({ isOpen, profile, onDraft, onSave, onCancel }) => {
    const [valueDraft, setValueDraft] = useState('');
    const [error, setError] = useState('');
    const firstRef = useRef(null);

    useEffect(() => {
        if (!isOpen) return undefined;
        setValueDraft('');
        setError('');
        const t = setTimeout(() => firstRef.current?.focus(), 80);
        const onKey = (e) => { if (e.key === 'Escape') onCancel(); };
        window.addEventListener('keydown', onKey);
        return () => { clearTimeout(t); window.removeEventListener('keydown', onKey); };
    }, [isOpen, onCancel]);

    if (!isOpen) return null;
    const set = (patch) => onDraft({ ...profile, ...patch });

    const upload = async (e) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        try { set({ photo: await resizeImage(file) }); setError(''); } catch { setError('That image could not be read. Try a JPG or PNG.'); }
    };
    const addValue = () => {
        const v = valueDraft.trim();
        if (!v || profile.values.includes(v) || profile.values.length >= MAX_VALUES) return;
        set({ values: [...profile.values, v] });
        setValueDraft('');
    };

    return ReactDOM.createPortal(
        <div className="pf-sheet-wrap" onMouseDown={(e) => { if (e.target === e.currentTarget) onCancel(); }}>
            <aside className="pf-sheet" role="dialog" aria-label="Edit profile">
                <header>
                    <h2>Edit profile</h2>
                    <button type="button" className="tk-icon-btn" onClick={onCancel} aria-label="Close without saving"><X size={16} /></button>
                </header>

                <div className="pf-sheet-body">
                    <div className="gl-field">
                        <span className="gl-label">Picture</span>
                        <div className="pf-photo-row">
                            <label className="tk-btn tk-btn-soft">
                                <input type="file" accept="image/*" onChange={upload} hidden />
                                <Upload size={14} /> Upload a photo
                            </label>
                            {profile.photo && <button type="button" className="tk-btn tk-btn-quiet" onClick={() => set({ photo: null })}>Remove</button>}
                        </div>
                        <div className="pf-mascots pf-mascots-drawn" role="radiogroup" aria-label="Animated mascots">
                            {DRAWN.map(m => (
                                <button key={m.id} type="button" role="radio" aria-checked={profile.photo === mascotValue(m.id)} className={profile.photo === mascotValue(m.id) ? 'is-on' : ''} onClick={() => set({ photo: mascotValue(m.id) })} aria-label={m.name} title={m.name}>
                                    <m.Art />
                                </button>
                            ))}
                        </div>
                        <div className="pf-mascots" role="radiogroup" aria-label="Mascots">
                            {MASCOTS.map(m => (
                                <button key={m.id} type="button" role="radio" aria-checked={profile.photo === m.src} className={profile.photo === m.src ? 'is-on' : ''} onClick={() => set({ photo: m.src })} aria-label={`Mascot ${m.id.slice(-1)}`}>
                                    <img src={m.src} alt="" />
                                </button>
                            ))}
                        </div>
                        {!profile.photo && (
                            <div className="gl-swatches" role="radiogroup" aria-label="Badge color">
                                {GOAL_COLORS.map(c => (
                                    <button key={c} type="button" role="radio" aria-checked={profile.color === c} className={`gl-swatch gl-c-${c} ${profile.color === c ? 'is-on' : ''}`} onClick={() => set({ color: c })} aria-label={`Badge color ${c}`} />
                                ))}
                            </div>
                        )}
                        {error && <p className="pf-error" role="alert">{error}</p>}
                    </div>

                    <div className="gl-field">
                        <label className="gl-label" htmlFor="pf-name">Name</label>
                        <input ref={firstRef} id="pf-name" className="gl-input" value={profile.name} maxLength={40} onChange={(e) => set({ name: e.target.value })} placeholder="What should Shuuchuu call you?" />
                    </div>

                    <div className="gl-field">
                        <label className="gl-label" htmlFor="pf-about">About you <em>({profile.bio.length}/140)</em></label>
                        <textarea id="pf-about" className="gl-input" rows={2} value={profile.bio} maxLength={140} onChange={(e) => set({ bio: e.target.value })} placeholder="A line that sounds like you" />
                        <p className="gl-hint">Shown on your profile and on the "Who am I?" card when the app opens.</p>
                    </div>

                    <div className="gl-field">
                        <label className="gl-label" htmlFor="pf-why">Your why <em>(optional)</em></label>
                        <textarea id="pf-why" className="gl-input" rows={2} value={profile.mission} maxLength={160} onChange={(e) => set({ mission: e.target.value })} placeholder="Why do you do all this?" />
                    </div>

                    <div className="gl-field">
                        <span className="gl-label">Your values <em>(up to {MAX_VALUES})</em></span>
                        {profile.values.length > 0 && (
                            <ul className="pf-values is-edit">
                                {profile.values.map(v => (
                                    <li key={v}>{v}<button type="button" onClick={() => set({ values: profile.values.filter(x => x !== v) })} aria-label={`Remove ${v}`}><X size={11} /></button></li>
                                ))}
                            </ul>
                        )}
                        {profile.values.length < MAX_VALUES && (
                            <div className="pf-value-add">
                                <input className="gl-input" value={valueDraft} maxLength={24} placeholder="Curiosity, Kindness, Craft…" onChange={(e) => setValueDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addValue(); } }} />
                                <button type="button" className="tk-icon-btn" onClick={addValue} aria-label="Add value"><Plus size={16} /></button>
                            </div>
                        )}
                    </div>
                </div>

                <footer>
                    <button type="button" className="tk-btn tk-btn-ghost" onClick={onCancel}>Cancel</button>
                    <button type="button" className="tk-btn tk-btn-primary" onClick={onSave}>Save profile</button>
                </footer>
            </aside>
        </div>,
        document.body
    );
};

export default ProfileSheet;
