// WEB-ONLY. Palette (search screen) open state, shared through context. MobileRoot provides it and renders PaletteScreen.
import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';

const Ctx = createContext({ isOpen: false, open: () => {}, close: () => {} });

export function PaletteProvider({ children }) {
    const [isOpen, setOpen] = useState(false);
    const open = useCallback(() => setOpen(true), []);
    const close = useCallback(() => setOpen(false), []);
    const value = useMemo(() => ({ isOpen, open, close }), [isOpen, open, close]);
    return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
export const usePaletteControl = () => useContext(Ctx);
