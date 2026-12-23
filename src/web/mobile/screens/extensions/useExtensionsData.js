// MIRRORS src/pages/Extensions.jsx @ 3ddd965
// Same service (extensionService, app_meta), same limits, same Undo behaviour as the desktop page. No network calls.
import { useCallback, useEffect, useRef, useState } from 'react';
import { EXTENSIONS } from '../../../../data/extensions';
import { extensionService } from '../../../../services/appMetaService';
import { deleteWithUndo } from '../../../../utils/undo';

export const MAX_SUGGESTIONS = 20;

export function useExtensionsData() {
    const [interest, setInterest] = useState({});
    const [suggestions, setSuggestions] = useState([]);
    const [draft, setDraft] = useState('');
    const [error, setError] = useState('');
    const [ready, setReady] = useState(false);
    const ideasRef = useRef(suggestions);
    ideasRef.current = suggestions;

    useEffect(() => {
        let alive = true;
        Promise.all([extensionService.getInterest(), extensionService.getSuggestions()])
            .then(([i, s]) => { if (alive) { setInterest(i); setSuggestions(s); setReady(true); } })
            .catch((e) => { console.error('Extensions: could not load saved choices', e); if (alive) setReady(true); });
        return () => { alive = false; };
    }, []);

    const toggle = useCallback((id) => {
        if (!ready) return;
        const next = { ...interest };
        if (next[id]) delete next[id]; else next[id] = true;
        setInterest(next);
        extensionService.setInterest(next).catch((e) => { console.error('Extensions: could not save', e); setError('Could not save that choice.'); });
    }, [interest, ready]);

    const saveIdea = (e) => {
        e?.preventDefault?.();
        const text = draft.trim();
        if (!text) return;
        const next = [{ text, at: new Date().toISOString() }, ...suggestions].slice(0, MAX_SUGGESTIONS);
        setSuggestions(next);
        setDraft('');
        setError('');
        extensionService.setSuggestions(next).catch((err) => { console.error('Extensions: could not save', err); setError('Could not save your idea.'); });
    };

    const saveIdeas = (next) => {
        setSuggestions(next);
        return extensionService.setSuggestions(next).catch((err) => console.error('Extensions: could not save', err));
    };

    // Small and reversible: remove at once, Undo puts the idea back in its place.
    const removeIdea = (idea) => deleteWithUndo({
        message: 'Idea removed.',
        remove: () => saveIdeas(ideasRef.current.filter(s => s.at !== idea.at)),
        restore: () => {
            const cur = ideasRef.current;
            if (cur.some(s => s.at === idea.at)) return undefined;
            return saveIdeas([...cur, idea].sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, MAX_SUGGESTIONS));
        },
    });

    const count = EXTENSIONS.filter(x => interest[x.id]).length;
    return { interest, suggestions, draft, setDraft, error, ready, toggle, saveIdea, removeIdea, count };
}
