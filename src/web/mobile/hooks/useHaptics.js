// WEB-ONLY. Hook form of lib/haptics (same switch: settings.soundEnabled !== false).
import { useCallback } from 'react';
import { haptic } from '../lib/haptics';

export function useHaptics() {
    return useCallback((kind) => haptic(kind), []);
}
export { haptic };
