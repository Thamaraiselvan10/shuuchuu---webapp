import React, { useRef, useState } from 'react';
import { X } from 'lucide-react';
import CategoryIcon from '../CategoryIcon';

/*
 * TASK-7: floating pill dock for minimized task windows.
 * A toolbar (arrow keys move between chips, Enter restores, Delete closes). Hovering or focusing a chip
 * raises a small preview of its top three open tasks. Styles: tasks.css (tk-dock- prefix).
 * Icons are plain text/emoji today; UI-4 swaps in CategoryIcon.
 */

const NAME_MAX = 14;
const short = (s) => (s.length > NAME_MAX ? `${s.slice(0, NAME_MAX - 1)}…` : s);

const TaskDock = ({ items, onRestore, onClose, blurred }) => {
    const [focusIdx, setFocusIdx] = useState(0);
    const refs = useRef([]);

    if (!items.length) return null;
    const idx = Math.min(focusIdx, items.length - 1);

    const move = (to) => {
        const n = (to + items.length) % items.length;
        setFocusIdx(n);
        refs.current[n]?.focus();
    };

    const onKeyDown = (e, i, item) => {
        if (e.key === 'ArrowRight') { e.preventDefault(); move(i + 1); }
        else if (e.key === 'ArrowLeft') { e.preventDefault(); move(i - 1); }
        else if (e.key === 'Home') { e.preventDefault(); move(0); }
        else if (e.key === 'End') { e.preventDefault(); move(items.length - 1); }
        else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); onClose(item.name); move(Math.max(0, i - 1)); }
    };

    return (
        <div className={`tk-dock ${blurred ? 'is-blurred' : ''}`} role="toolbar" aria-label="Minimized task windows" aria-orientation="horizontal">
            {items.map((item, i) => (
                <div className="tk-dock-slot" key={item.name}>
                    <button
                        type="button"
                        ref={(el) => { refs.current[i] = el; }}
                        className="tk-dock-chip"
                        tabIndex={i === idx ? 0 : -1}
                        onFocus={() => setFocusIdx(i)}
                        onKeyDown={(e) => onKeyDown(e, i, item)}
                        onClick={(e) => {
                            const r = e.currentTarget.getBoundingClientRect();
                            onRestore(item, { x: r.left + r.width / 2, y: r.top + r.height / 2 });
                        }}
                        aria-label={`Restore ${item.name}, ${item.open.length} open ${item.open.length === 1 ? 'task' : 'tasks'}`}
                    >
                        <CategoryIcon className="tk-dock-icon" value={item.icon} name={item.name} hue={item.hue} size={22} />
                        <span className="tk-dock-name">{short(item.name)}</span>
                        <span className="tk-dock-count">{item.open.length}</span>
                    </button>
                    <button
                        type="button"
                        className="tk-dock-x"
                        tabIndex={-1}
                        onClick={() => onClose(item.name)}
                        aria-label={`Close ${item.name}`}
                        title="Close window"
                    >
                        <X size={11} strokeWidth={2.5} />
                    </button>
                    <div className="tk-dock-peek" role="presentation">
                        <strong>{item.name}</strong>
                        {item.open.length === 0 ? (
                            <span className="tk-dock-peek-empty">Nothing open here.</span>
                        ) : (
                            <ul>
                                {item.open.slice(0, 3).map((t) => <li key={t.id}>{t.title}</li>)}
                            </ul>
                        )}
                        {item.open.length > 3 && <em>+{item.open.length - 3} more</em>}
                    </div>
                </div>
            ))}
        </div>
    );
};

export default TaskDock;
