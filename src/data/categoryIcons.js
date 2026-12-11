import {
    Baby, Bike, BookOpen, Brain, Briefcase, Camera, Car, CalendarDays, Clapperboard, Code, Coffee, Dumbbell, Flame,
    Folder, Gamepad2, Globe, GraduationCap, HeartPulse, Home, Landmark, Lightbulb, Mail, Music, Palette, PawPrint,
    PenLine, Phone, Plane, Rocket, ShoppingBag, ShoppingCart, Sprout, Star, StickyNote, Target, User, Users, Utensils,
    Wallet, Wrench,
} from '../components/icons';

/* UI-4: the curated category icon set (calm line icons, lucide).
   A category's icon is stored as "lucide:Name". Old emoji values still render. */

export const CATEGORY_ICONS = [
    { name: 'Briefcase', label: 'Work', Icon: Briefcase, tags: 'job office career' },
    { name: 'GraduationCap', label: 'Study', Icon: GraduationCap, tags: 'school learn exam college' },
    { name: 'BookOpen', label: 'Reading', Icon: BookOpen, tags: 'book read library' },
    { name: 'Home', label: 'Home', Icon: Home, tags: 'house chores family' },
    { name: 'HeartPulse', label: 'Health', Icon: HeartPulse, tags: 'doctor medical wellness' },
    { name: 'Dumbbell', label: 'Fitness', Icon: Dumbbell, tags: 'gym workout exercise' },
    { name: 'Wallet', label: 'Money', Icon: Wallet, tags: 'finance budget bills' },
    { name: 'Landmark', label: 'Bank', Icon: Landmark, tags: 'tax finance legal' },
    { name: 'Users', label: 'People', Icon: Users, tags: 'friends team meeting' },
    { name: 'User', label: 'Personal', Icon: User, tags: 'me self' },
    { name: 'Palette', label: 'Creative', Icon: Palette, tags: 'art design draw' },
    { name: 'PenLine', label: 'Writing', Icon: PenLine, tags: 'blog journal write' },
    { name: 'Plane', label: 'Travel', Icon: Plane, tags: 'trip flight holiday' },
    { name: 'Code', label: 'Code', Icon: Code, tags: 'dev programming software' },
    { name: 'ShoppingCart', label: 'Errands', Icon: ShoppingCart, tags: 'shopping groceries buy' },
    { name: 'ShoppingBag', label: 'Shopping', Icon: ShoppingBag, tags: 'store buy' },
    { name: 'Utensils', label: 'Food', Icon: Utensils, tags: 'cook meal recipe' },
    { name: 'Coffee', label: 'Break', Icon: Coffee, tags: 'cafe rest' },
    { name: 'Car', label: 'Car', Icon: Car, tags: 'drive vehicle commute' },
    { name: 'Bike', label: 'Outdoors', Icon: Bike, tags: 'cycle sport ride' },
    { name: 'Music', label: 'Music', Icon: Music, tags: 'sing guitar practice' },
    { name: 'Camera', label: 'Photo', Icon: Camera, tags: 'picture' },
    { name: 'Clapperboard', label: 'Film', Icon: Clapperboard, tags: 'video movie watch' },
    { name: 'Gamepad2', label: 'Games', Icon: Gamepad2, tags: 'play fun' },
    { name: 'Sprout', label: 'Growth', Icon: Sprout, tags: 'plant garden habit' },
    { name: 'PawPrint', label: 'Pets', Icon: PawPrint, tags: 'dog cat animal' },
    { name: 'Baby', label: 'Family', Icon: Baby, tags: 'kids child' },
    { name: 'Wrench', label: 'Fix', Icon: Wrench, tags: 'repair tools maintenance' },
    { name: 'Lightbulb', label: 'Ideas', Icon: Lightbulb, tags: 'think plan' },
    { name: 'Rocket', label: 'Projects', Icon: Rocket, tags: 'launch startup' },
    { name: 'Target', label: 'Goals', Icon: Target, tags: 'aim focus' },
    { name: 'CalendarDays', label: 'Events', Icon: CalendarDays, tags: 'schedule date' },
    { name: 'Phone', label: 'Calls', Icon: Phone, tags: 'call contact' },
    { name: 'Mail', label: 'Email', Icon: Mail, tags: 'inbox message' },
    { name: 'Globe', label: 'World', Icon: Globe, tags: 'language web' },
    { name: 'Brain', label: 'Mind', Icon: Brain, tags: 'learn think mental' },
    { name: 'Star', label: 'Favourite', Icon: Star, tags: 'important' },
    { name: 'Flame', label: 'Urgent', Icon: Flame, tags: 'hot priority' },
    { name: 'StickyNote', label: 'General', Icon: StickyNote, tags: 'note misc other' },
    { name: 'Folder', label: 'Folder', Icon: Folder, tags: 'misc files' },
];

const BY_NAME = Object.fromEntries(CATEGORY_ICONS.map(i => [i.name, i]));

/** Old emoji defaults, shown with the matching line icon so existing categories look the same as new ones. */
const LEGACY = {
    '📝': 'StickyNote', '💼': 'Briefcase', '👤': 'User', '📚': 'GraduationCap', '🎯': 'Target', '📅': 'CalendarDays',
    '🛒': 'ShoppingCart', '💪': 'Dumbbell', '💰': 'Wallet', '📁': 'Folder', '📌': 'Folder', '🏠': 'Home',
    '✈️': 'Plane', '💻': 'Code', '🎨': 'Palette', '🎵': 'Music',
};

export const DEFAULT_CATEGORY_ICON = 'lucide:Folder';
export const lucideValue = (name) => `lucide:${name}`;

/** Resolve a stored icon value: { Icon } for a line icon, { emoji } for any other (old) value. */
export const resolveCategoryIcon = (value) => {
    const v = String(value || '').trim();
    if (!v) return { Icon: Folder };
    if (v.startsWith('lucide:')) return { Icon: (BY_NAME[v.slice(7)] || BY_NAME.Folder).Icon };
    if (LEGACY[v] && BY_NAME[LEGACY[v]]) return { Icon: BY_NAME[LEGACY[v]].Icon };
    return { emoji: v };
};

/** Suggested icon value for a category name (used for the defaults). */
export const iconForName = (name) => {
    const map = {
        General: 'StickyNote', Work: 'Briefcase', Personal: 'User', Study: 'GraduationCap', Goal: 'Target',
        Events: 'CalendarDays', Shopping: 'ShoppingCart', Health: 'HeartPulse', Finance: 'Wallet',
    };
    return lucideValue(map[name] || 'Folder');
};
