import Cat from './Cat';
import Sprout from './Sprout';
import Moon from './Moon';
import Coffee from './Coffee';
import Blob from './Blob';
import Fox from './Fox';
import Owl from './Owl';
import Whale from './Whale';
import Candle from './Candle';
import Hourglass from './Hourglass';
import Cloud from './Cloud';
import Bunny from './Bunny';
import './mascots.css';

/* PROF-1: the 12 code-drawn mascots. Stored on the profile as "mascot:<id>". */
export const MASCOTS = [
    { id: 'cat', name: 'Blinking cat', Art: Cat },
    { id: 'sprout', name: 'Swaying sprout', Art: Sprout },
    { id: 'moon', name: 'Sleepy moon', Art: Moon },
    { id: 'coffee', name: 'Coffee cup', Art: Coffee },
    { id: 'blob', name: 'Bouncing blob', Art: Blob },
    { id: 'fox', name: 'Fox', Art: Fox },
    { id: 'owl', name: 'Owl', Art: Owl },
    { id: 'whale', name: 'Whale', Art: Whale },
    { id: 'candle', name: 'Candle', Art: Candle },
    { id: 'hourglass', name: 'Hourglass', Art: Hourglass },
    { id: 'cloud', name: 'Rain cloud', Art: Cloud },
    { id: 'bunny', name: 'Hopping bunny', Art: Bunny },
];

export const mascotValue = (id) => `mascot:${id}`;
export const mascotFor = (value) => (typeof value === 'string' && value.startsWith('mascot:') ? MASCOTS.find(m => m.id === value.slice(7)) || null : null);

// Nice-to-have: loops pause while the window is hidden.
if (typeof document !== 'undefined' && !window.__mcVisibility) {
    window.__mcVisibility = true;
    const sync = () => { if (document.hidden) document.documentElement.setAttribute('data-win-hidden', ''); else document.documentElement.removeAttribute('data-win-hidden'); };
    document.addEventListener('visibilitychange', sync);
}
