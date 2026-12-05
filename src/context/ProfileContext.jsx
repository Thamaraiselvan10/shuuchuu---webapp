import React, { createContext, useState, useEffect, useContext } from 'react';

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

export const ProfileProvider = ({ children }) => {
    const [profile, setProfile] = useState(EMPTY_PROFILE);

    useEffect(() => {
        const savedProfile = localStorage.getItem('user-profile');
        if (savedProfile) {
            try {
                setProfile({ ...EMPTY_PROFILE, ...JSON.parse(savedProfile) });
            } catch {
                // keep the empty profile
            }
        }
    }, []);

    const updateProfile = (newProfile) => {
        setProfile(prev => {
            const updated = { ...prev, ...newProfile };
            localStorage.setItem('user-profile', JSON.stringify(updated));
            return updated;
        });
    };

    return (
        <ProfileContext.Provider value={{ profile, updateProfile }}>
            {children}
        </ProfileContext.Provider>
    );
};
