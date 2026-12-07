// WEB-ONLY. Full-screen search / jump (the desktop command palette, restyled by css/overlays.css under body[data-device=phone]).
// Same data and actions as Ctrl+K on desktop (sections, quick actions, settings rows); it is a history layer, so back closes it first.
import React from 'react';
import { createPortal } from 'react-dom';
import CommandPalette from '../../../layouts/CommandPalette';
import { usePaletteControl } from '../hooks/usePaletteControl';
import { useLayer } from '../hooks/useBackStack';

export default function PaletteScreen() {
    const { isOpen, close } = usePaletteControl();
    useLayer(isOpen, { kind: 'palette', onClose: close });
    return (
        <>
            <CommandPalette open={isOpen} onClose={close} />
            {isOpen && createPortal(<button type="button" className="mx-palette-cancel" onClick={close}>Cancel</button>, document.body)}
        </>
    );
}
