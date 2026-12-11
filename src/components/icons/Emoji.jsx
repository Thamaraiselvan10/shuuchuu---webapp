import React from 'react';
import icons from './index';
import './icons.css';

/*
 * Emoji -> Shuuchuu icon. The app no longer shows system emoji: anything that used to be an emoji
 * (saved habit/goal glyphs, headings, moods, weather, streaks) is drawn with our own icon set.
 * Saved values stay as emoji strings in the database (no migration); they are translated here, at render time.
 */
const MAP = {
  '🎯': 'Target', '💪': 'Dumbbell', '🌱': 'Sprout', '🏆': 'Trophy', '📚': 'BookOpen', '🌙': 'Moon', '💧': 'Droplets', '🚶': 'Footprints', '🚶‍♂️': 'Footprints',
  '✍': 'PenLine', '📵': 'PhoneOff', '🎉': 'PartyPopper', '⚡': 'Zap', '🔥': 'Flame', '📝': 'FileText', '🏃': 'Footprints', '💰': 'Coins', '😴': 'Moon',
  '🎨': 'Palette', '🙏': 'Heart', '🟫': 'Square', '✨': 'Sparkles', '🔋': 'Battery', '🧘': 'Leaf', '💡': 'Lightbulb', '✈': 'Plane', '🎓': 'GraduationCap',
  '💭': 'MessageCircle', '📔': 'BookOpen', '🪫': 'BatteryLow', '🌤': 'CloudSun', '🌥': 'Cloud', '⛈': 'CloudRain', '📁': 'Folder', '📞': 'Phone', '🎸': 'Music',
  '🥗': 'Leaf', '🧠': 'Brain', '🔁': 'Repeat', '💻': 'Monitor', '🏠': 'Home', '🍎': 'Apple', '🌻': 'Flower2', '🌅': 'Sunrise', '🪴': 'Sprout', '🗺': 'Flag',
  '☀': 'Sun', '👀': 'Eye', '🗣': 'MessageCircle', '🧹': 'Sparkles', '📋': 'ListChecks', '📌': 'Pin', '⭐': 'Star', '💼': 'Briefcase', '👤': 'User', '🛒': 'ShoppingCart',
  '📖': 'BookOpen', '👁': 'Eye', '🎵': 'Music', '🌈': 'Sparkles', '🔔': 'Bell', '🛠': 'Wrench', '🚀': 'Rocket', '🛋': 'Armchair', '🏡': 'Home', '☕': 'Coffee',
  '🎧': 'Headphones', '🙂': 'Smile', '🌸': 'Flower2', '🐱': 'PawPrint', '💜': 'Heart', '🗓': 'Calendar', '✋': 'Hand', '🪵': 'Trees', '🪟': 'Square', '🚪': 'Square',
  '🏁': 'Flag', '📍': 'MapPin', '🪧': 'Flag', '▶': 'Play', '🔕': 'BellOff', '🌬': 'Wind', '💬': 'MessageCircle', '📎': 'Link2', '✅': 'CheckCircle', '📊': 'BarChart3',
  '📈': 'BarChart3', '📉': 'BarChart3', '🏢': 'Landmark', '📧': 'Mail', '🔧': 'Wrench', '❤': 'Heart', '🎂': 'Gift', '🎁': 'Gift', '🚗': 'Car', '🍽': 'Utensils',
  '✏': 'Pencil', '🔬': 'Lightbulb', '🧮': 'BarChart3', '🌍': 'Globe', '📐': 'PenTool', '🖊': 'Pen', '💊': 'HeartPulse', '🏥': 'HeartPulse', '🦷': 'Smile', '🎬': 'Clapperboard',
  '📷': 'Camera', '🎮': 'Gamepad2', '🎭': 'Smile', '🎪': 'PartyPopper', '🔒': 'Lock', '🔑': 'KeyRound', '⚙': 'Settings', '📢': 'Volume2', '💎': 'Star', '🚂': 'Car', '🚃': 'Car',
  '🍅': 'Timer', '🙅': 'Hand', '⏱': 'Timer', '📅': 'Calendar', '😞': 'Frown', '🙁': 'Frown', '😐': 'Meh', '😄': 'Smile', '🍀': 'Leaf', '💖': 'Heart', '🐶': 'PawPrint',
  '🍰': 'Gift', '🌊': 'Waves', '🏔': 'Mountain', '🌼': 'Flower2', '🌷': 'Flower2', '🏵': 'Flower2', '🌺': 'Flower2', '🪻': 'Flower2', '👨‍👩‍👧': 'Users', '🌿': 'Leaf',
  '📄': 'FileText', '😮‍💨': 'Wind', '🟦': 'Square', '🔭': 'Search', '😌': 'Smile', '🔄': 'RefreshCw', '🤲': 'Hand', '🌳': 'Trees', '🙆': 'Smile', '↙': 'ArrowDown',
  '↘': 'ArrowDown', '🌀': 'Loader', '🙌': 'Hand', '🖐': 'Hand', '👂': 'Volume2', '👃': 'Wind', '👅': 'Smile', '🚰': 'Droplets', '🌵': 'Leaf', '🟠': 'Circle', '🪑': 'Armchair',
  '🖼': 'Image', '🖥': 'Monitor', '🐈': 'PawPrint', '🛏': 'Armchair', '📥': 'Inbox', '🗒': 'StickyNote', '🔎': 'Search', '⏳': 'Hourglass', '🧊': 'Box', '🌌': 'Moon', '💦': 'Droplets',
};

const norm = (e) => (e || '').replace(/\uFE0F/g, '').trim();
for (const k of Object.keys(MAP)) { const n = norm(k); if (n !== k) { MAP[n] = MAP[k]; delete MAP[k]; } }
export const iconNameFor = (e) => MAP[norm(e)] || null;
export const EMOJI_RE = /(?:\p{Extended_Pictographic}\uFE0F?(?:\u200D\p{Extended_Pictographic}\uFE0F?)*)/gu;

/** One emoji as one of our icons. Sizes with the surrounding text by default (1.15em). Unknown emoji get a quiet sparkle. */
export const Emoji = ({ e, size = '1.15em', className = '', strokeWidth, ...rest }) => {
    if (!e) return null;
    const Icon = icons[iconNameFor(e)] || icons.Sparkles;
    return <Icon size={size} strokeWidth={strokeWidth} className={`app-emoji ${className}`.trim()} {...rest} />;
};

/** Plain text with emoji turned into inline icons: <EText>{`${goal.emoji} ${goal.title}`}</EText> */
export const EText = ({ children }) => {
    const s = typeof children === 'string' ? children : Array.isArray(children) ? children.join('') : String(children ?? '');
    const out = []; let last = 0; let m; let i = 0;
    EMOJI_RE.lastIndex = 0;
    while ((m = EMOJI_RE.exec(s))) {
        if (m.index > last) out.push(s.slice(last, m.index));
        out.push(<Emoji key={i++} e={m[0]} />);
        last = m.index + m[0].length;
    }
    if (last < s.length) out.push(s.slice(last));
    return <>{out}</>;
};

/** For places that can only show text (toasts, notifications, <option>): drop the emoji and tidy the spaces. */
export const stripEmoji = (s) => String(s ?? '').replace(EMOJI_RE, '').replace(/\s{2,}/g, ' ').trim();
