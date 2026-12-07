// WEB-ONLY. Everything phone/tablet components need from context: history layers, palette, sheets, action sheets, keyboard inset,
// haptics switch, modal history bridge. Used by MobileRoot (phone) and TabletOutlet (tablet).
import React, { useEffect } from 'react';
import { LayerProvider } from '../hooks/useBackStack';
import { PaletteProvider } from '../hooks/usePaletteControl';
import { SheetProvider } from './Sheet';
import { ActionSheetProvider } from './ActionSheet';
import ModalHistoryBridge from '../hooks/useModalHistoryBridge';
import { useKeyboardInset } from '../hooks/useKeyboardInset';
import { setHapticsEnabled } from '../lib/haptics';
import { useSettings } from '../../../context/SettingsContext';
import '../css/index.css';

function Plumbing() {
    const { settings } = useSettings();
    useKeyboardInset();
    useEffect(() => { setHapticsEnabled(settings.soundEnabled !== false); }, [settings.soundEnabled]);
    return <ModalHistoryBridge />;
}

export default function MobileProviders({ children }) {
    return (
        <LayerProvider>
            <PaletteProvider>
                <SheetProvider>
                    <ActionSheetProvider>
                        <Plumbing />
                        {children}
                    </ActionSheetProvider>
                </SheetProvider>
            </PaletteProvider>
        </LayerProvider>
    );
}
