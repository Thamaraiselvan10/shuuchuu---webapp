/*
 * Undo for small, reversible deletes (UI-1, docs/phase-one/briefs/dialogs.md).
 *
 *   await deleteWithUndo({
 *     message: 'Task deleted.',
 *     remove:  () => taskService.delete(id),          // runs at once
 *     restore: () => taskService.restore(captured),   // runs only if the person presses Undo
 *   });
 *
 * Capture what `remove` deletes BEFORE calling this (same ids, related rows), so `restore`
 * can put it all back. Pure JS on purpose: no React, no DB, so it is easy to test.
 * ToastProvider registers the toast function with setToastHandler().
 */

import { play as playSound } from '../services/sound';

export const UNDO_MS = 6000;

let toastHandler = null;

/** Called by ToastProvider. Pass null to unregister. */
export const setToastHandler = (fn) => { toastHandler = typeof fn === 'function' ? fn : null; };

/**
 * Run `remove` now, then offer Undo for 6 seconds.
 * Resolves to true when the delete ran. If `remove` throws, nothing is shown and the error is rethrown.
 *
 * @param {object} o
 * @param {() => Promise<void>|void} o.remove
 * @param {() => Promise<void>|void} o.restore
 * @param {string} o.message              "Task deleted."
 * @param {string} [o.undoLabel]          default "Undo"
 * @param {string} [o.restoredMessage]    shown after a successful Undo (default none)
 * @param {() => void} [o.onRestored]     e.g. refresh a list
 * @param {number} [o.duration]
 */
export const deleteWithUndo = async ({ remove, restore, message, undoLabel = 'Undo', restoredMessage, onRestored, duration = UNDO_MS }) => {
    await remove();
    if (!toastHandler) return true;
    let used = false;
    toastHandler(message, 'info', {
        duration,
        action: {
            label: undoLabel,
            onClick: async () => {
                if (used) return;
                used = true;
                playSound('undo'); // UI-5: Interface clicks (off by default)
                try {
                    await restore();
                    if (onRestored) onRestored();
                    if (restoredMessage) toastHandler(restoredMessage, 'success');
                } catch (err) {
                    console.error('Undo failed:', err);
                    toastHandler('Could not undo that. Nothing was changed.', 'error');
                }
            },
        },
    });
    return true;
};
