import { useEffect, useState } from 'react';
import { noteService } from '../services/noteService';
import { onNotesChanged } from '../platform';

/*
 * NOTE-11: which notes are linked to which task, for the small note count on task rows.
 * One shared copy, loaded when the first row mounts and again when Notes changes. Reads note_links (target_type = 'task').
 */
let byTask = new Map();
const listeners = new Set();
let loading = false;

const load = async () => {
    if (loading) return;
    loading = true;
    try {
        const rows = await noteService.taskLinks();
        const next = new Map();
        for (const r of rows) {
            if (!next.has(r.task_id)) next.set(r.task_id, []);
            next.get(r.task_id).push({ id: r.note_id, title: r.title || 'Untitled' });
        }
        byTask = next;
        listeners.forEach((fn) => fn(next));
    } catch { /* offline-safe: no badge */ } finally { loading = false; }
};

const EMPTY = [];

/** The notes linked to one task: [{ id, title }]. */
export const useTaskNotes = (taskId) => {
    const [map, setMap] = useState(byTask);
    useEffect(() => {
        listeners.add(setMap);
        load();
        const off = onNotesChanged(load);
        return () => { listeners.delete(setMap); off?.(); };
    }, []);
    return map.get(taskId) || EMPTY;
};
