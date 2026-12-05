// Pure rules for the account sheet (AUTH-1). No React, no Electron.

export const MIN_PASSWORD = 8;
export const CODE_LENGTH = 6;

export const isEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(e || '').trim());

/** 0 = too short, 1 = fine (8+), 2 = good (10+ with a mix), 3 = strong (12+ with a mix). */
export const passwordStrength = (pw) => {
    const p = String(pw || '');
    if (p.length < MIN_PASSWORD) return 0;
    const classes = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((re) => re.test(p)).length;
    if (p.length >= 12 && classes >= 3) return 3;
    if (p.length >= 10 && classes >= 2) return 2;
    return 1;
};

export const STRENGTH_TEXT = [
    'Use 8 or more characters.',
    'Good enough. A longer one is stronger.',
    'A good password.',
    'A strong password.',
];

/** "123 456" or "12-34-56" pasted into the code boxes becomes digits only. */
export const digitsOnly = (s) => String(s || '').replace(/\D/g, '').slice(0, CODE_LENGTH);

/** "1:05" style countdown label. */
export const clock = (secs) => `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
