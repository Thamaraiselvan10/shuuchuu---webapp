import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useToast } from '../context/ToastContext';
import { cornerService } from '../services/cornerService';
import { deleteWithUndo } from '../utils/undo';
import { GameShell } from '../components/game/GameShell';
import Modal from '../components/Modal';
import { CornersHome } from '../components/corners/CornersHome';
import { WorldPicker } from '../components/corners/WorldPicker';
import { ShapePicker } from '../components/corners/ShapePicker';
import { CornerEditor } from '../components/corners/CornerEditor';
import { cornerWorld } from '../data/cornerWorlds';
import '../components/corners/corners.css';

/*
 * Shuuchuu Corners (GAME-7, replaces the grid Cozy Room of GAME-1). My corners -> Choose a world -> Choose your room -> editor.
 * Everything is free: no coins here, ever (rule 5). Paused while a focus session runs (GameShell). Loaded lazily (three.js is large).
 * Rooms and what stands in them: services/cornerService.js. Placement rules: utils/cornerRules.js. Brief: briefs/room-builder.md
 */

const CozyRoom = () => {
    const { showToast } = useToast() || {};
    const [params, setParams] = useSearchParams();
    const [screen, setScreen] = useState('loading'); // loading | home | world | shape | editor
    const [corners, setCorners] = useState([]);
    const [thumbs, setThumbs] = useState({});
    const [draft, setDraft] = useState({ world: null });
    const [current, setCurrent] = useState(null);
    const [renaming, setRenaming] = useState(null);
    const [nameDraft, setNameDraft] = useState('');
    const [startCategory, setStartCategory] = useState(null);
    const handledPlace = useRef(false);

    const refresh = useCallback(async () => {
        const [list, th] = await Promise.all([cornerService.list(), cornerService.thumbs().catch(() => ({}))]);
        setCorners(list);
        setThumbs(th);
        return list;
    }, []);

    useEffect(() => {
        let live = true;
        (async () => {
            try { await cornerService.migrateFromOldRoom(); } catch (e) { console.error('Shuuchuu Corners: could not carry over the old room', e); }
            const list = await refresh();
            if (!live) return;
            // GAME-6: the Garden's basket opens the room with ?place=<rowId>: open the newest corner on "From your garden".
            if (params.get('place') && list.length && !handledPlace.current) {
                handledPlace.current = true;
                const newest = [...list].sort((a, b) => String(b.updated_at || '').localeCompare(String(a.updated_at || '')))[0];
                setParams({}, { replace: true });
                setStartCategory('garden');
                setCurrent(newest);
                setScreen('editor');
                return;
            }
            setScreen(list.length ? 'home' : 'world');
        })();
        return () => { live = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const open = (id) => {
        const c = corners.find(x => x.id === id);
        if (!c) return;
        setStartCategory(null);
        setCurrent(c);
        setScreen('editor');
    };

    const startNew = () => { setDraft({ world: null }); setScreen('world'); };

    const create = async (shape) => {
        const n = corners.length + 1;
        const c = await cornerService.create({ name: n === 1 ? 'My first corner' : `Corner ${n}`, world: draft.world, shape });
        await refresh();
        setStartCategory(cornerWorld(draft.world).firstCategory);
        setCurrent(c);
        setScreen('editor');
    };

    const backHome = async () => {
        const list = await refresh();
        setCurrent(null);
        setScreen(list.length ? 'home' : 'world');
    };

    const duplicate = async (c) => {
        const copy = await cornerService.duplicate(c.id);
        const th = await cornerService.getThumb(c.id);
        if (copy && th) await cornerService.setThumb(copy.id, th);
        await refresh();
        showToast?.('Duplicated. The copy is at the end of the list.', 'success');
    };

    const remove = async (c) => {
        let snapshot = null;
        let thumb = null;
        await deleteWithUndo({
            message: `${c.name || 'Corner'} deleted.`,
            remove: async () => { thumb = await cornerService.getThumb(c.id); snapshot = await cornerService.remove(c.id); await cornerService.clearThumb(c.id); await refresh(); },
            restore: async () => { if (snapshot) await cornerService.restore(snapshot); if (thumb) await cornerService.setThumb(c.id, thumb); },
            onRestored: refresh,
        });
    };

    const saveRename = async (e) => {
        e.preventDefault();
        if (!renaming) return;
        await cornerService.rename(renaming.id, nameDraft);
        setRenaming(null);
        await refresh();
    };

    const onCornerChange = useCallback((c) => {
        setCorners(list => list.map(x => (x.id === c.id ? { ...x, ...c } : x)));
        setCurrent(c);
    }, []);

    let status = '';
    let plain = null;
    if (screen === 'home') {
        status = corners.length === 1 ? 'One room. Open it, or start another.' : `${corners.length} rooms, each saved as you go.`;
        plain = (
            <CornersHome corners={corners} thumbs={thumbs} onOpen={open} onNew={startNew}
                onRename={(c) => { setNameDraft(c.name || ''); setRenaming(c); }} onDuplicate={duplicate} onDelete={remove} />
        );
    } else if (screen === 'world') {
        status = 'Pick a world, then a room shape.';
        plain = <WorldPicker onBack={corners.length ? backHome : null} onPick={(w) => { setDraft({ world: w }); setScreen('shape'); }} />;
    } else if (screen === 'shape') {
        status = 'Now the shape of your room.';
        plain = <ShapePicker world={draft.world} onBack={() => setScreen('world')} onPick={create} />;
    } else if (screen === 'loading') {
        status = 'Opening…';
        plain = <div className="cc-page" aria-busy="true" />;
    }

    if (screen === 'editor' && current) {
        return <CornerEditor key={current.id} corner={current} startCategory={startCategory} onExit={backHome} onCornerChange={onCornerChange} />;
    }

    return (
        <>
            <GameShell title="Shuuchuu Corners" status={status} pausedTitle="Your corners wait while you focus."
                offText="Shuuchuu Corners lives in Momentum. Turn rewards on in Settings to play." plain={plain} />
            <Modal isOpen={Boolean(renaming)} onClose={() => setRenaming(null)} title="Rename this corner" size="sm">
                <form className="cc-rename" onSubmit={saveRename}>
                    <input type="text" value={nameDraft} maxLength={40} autoFocus aria-label="Corner name" onChange={(e) => setNameDraft(e.target.value)} />
                    <div className="cc-rename-foot">
                        <button type="button" className="tk-btn tk-btn-ghost" onClick={() => setRenaming(null)}>Cancel</button>
                        <button type="submit" className="tk-btn tk-btn-primary">Save name</button>
                    </div>
                </form>
            </Modal>
        </>
    );
};

export default CozyRoom;
