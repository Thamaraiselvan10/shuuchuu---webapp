/*
 * Pre-rendered narration (WELL-6, PLAN Q-5). One <audio> element plays a clip per article block, so the reader can keep
 * highlighting block by block. Clips are static files in public/narration/ (rendered offline by scripts/render-narration.mjs),
 * so nothing is fetched from the network. A block without a clip (or whose text changed since rendering) returns null
 * and the caller falls back to the system voice.
 * This is read-aloud the person starts themselves, so it does not go through services/sound.js (quiet hours do not apply),
 * and it stops when the reader closes (ArticleReader calls stop()).
 */
import { narration } from '../data/narration';

const base = () => (import.meta.env?.BASE_URL || './');
const norm = (t) => String(t || '').replace(/\s+/g, ' ').trim();

/** URL of a rendered file in public/narration/ (also used by the habit stories). */
export const clipUrl = (file) => `${base()}narration/${file}`;

let audio = null;
let token = 0;

/** URL of the clip for this block, or null when there is none (or the text changed since it was rendered). */
export function clipFor(articleId, index, text) {
    const c = narration.clips?.[articleId]?.[index];
    if (!c) return null;
    if (text != null && c[1] !== norm(text).length) return null;
    return `${base()}narration/${c[0]}`;
}

/** True when this article has at least one clip. */
export const hasNarration = (articleId) => Boolean(narration.clips?.[articleId]?.some(Boolean));

/** Play one clip. onEnd runs when it finishes, onError when it cannot be played (the caller then uses the system voice). */
export function playClip(url, { rate = 1, onEnd, onError } = {}) {
    stop();
    const my = ++token;
    audio = audio || new Audio();
    audio.preload = 'auto';
    audio.src = url;
    audio.playbackRate = rate;
    audio.onended = () => { if (my === token) onEnd?.(); };
    audio.onerror = () => { if (my === token) onError?.(); };
    audio.play().catch(() => { if (my === token) onError?.(); });
}

export const setRate = (rate) => { if (audio) audio.playbackRate = rate; };
export const pause = () => { audio?.pause(); };
export const resume = () => { audio?.play().catch(() => {}); };
export const isActive = () => Boolean(audio && audio.src && !audio.ended);

/** Stop and forget the current clip. Safe to call at any time. */
export function stop() {
    token += 1;
    if (!audio) return;
    audio.onended = null;
    audio.onerror = null;
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
}
