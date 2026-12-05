import React, { createContext, useState, useEffect, useContext, useRef } from 'react';
import { syncedStore } from '../services/syncedStore';
import { downscaleAvatar, needsDownscale } from '../utils/avatar';

const ProfileContext = createContext();

export const useProfile = () => useContext(ProfileContext);

// `bio` is the one-line "about me" (kept under its old name: the startup card reads it).
export const EMPTY_PROFILE = {
    name: '',
    bio: '',
    photo: null,   // data URL, a bundled mascot path, or null (initials badge)
    color: 'blue', // badge color when there is no photo
    mission: '',   // "your why"
    values: [],    // up to 3 short values
};

const KEY = 'user-profile'; // SYNC-2: follows the person to every device (app_meta state:user-profile)

const readProfile = () => {
    const raw = syncedStore.getRaw(KEY);
    if (!raw) return EMPTY_PROFILE;
    try { return { ...EMPTY_PROFILE, ...JSON.parse(raw) }; } catch { return EMPTY_PROFILE; }
};

export const ProfileProvider = ({ children }) => {
    const [profile, setProfile] = useState(readProfile);
    const latest = useRef(profile);
    latest.current = profile;

    // Follow changes that arrive from another device.
    useEffect(() => syncedStore.subscribe(KEY, ({ remote }) => { if (remote) setProfile(readProfile()); }), []);

    const save = (updated) => syncedStore.set(KEY, updated);

    const updateProfile = (newProfile) => {
        const updated = { ...latest.current, ...newProfile };
        latest.current = updated;
        setProfile(updated);
        if (!needsDownscale(updated.photo)) { save(updated); return; }
        // A big photo is shrunk to 256 px before it is stored and synced.
        downscaleAvatar(updated.photo).then((small) => {
            if (latest.current.photo !== updated.photo) return; // the person changed it again meanwhile
            const next = { ...latest.current, photo: small };
            latest.current = next;
            setProfile(next);
            save(next);
        });
    };

    // An old big photo already stored on this PC is shrunk once.
    useEffect(() => {
        if (needsDownscale(readProfile().photo)) updateProfile({});
    }, []);

    return (
        <ProfileContext.Provider value={{ profile, updateProfile }}>
            {children}
        </ProfileContext.Provider>
    );
};
