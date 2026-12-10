import { useEffect, useState } from 'react';
import { musicState, onMusicState } from '../services/sound';

/** FOCUS-9: live focus-music state { state: 'stopped'|'playing'|'paused'|'error', trackId }. */
export default function useMusicState() {
    const [s, set] = useState(musicState());
    useEffect(() => onMusicState(set), []);
    return s;
}
