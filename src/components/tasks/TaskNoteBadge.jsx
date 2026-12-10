import React, { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FileText } from 'lucide-react';
import ActionMenu from '../ActionMenu';
import { useTaskNotes } from '../../hooks/useTaskNotes';

/* NOTE-11: a small note icon with a count on a task. One note opens it; several open a short list. */
const TaskNoteBadge = ({ taskId, className = 'tk-note-badge' }) => {
    const notes = useTaskNotes(taskId);
    const navigate = useNavigate();
    const ref = useRef(null);
    const [menu, setMenu] = useState(null);
    if (notes.length === 0) return null;

    const open = (id) => navigate(`/notes?note=${id}`);
    const label = notes.length === 1 ? `Open note: ${notes[0].title}` : `${notes.length} linked notes`;
    return (
        <>
            <button
                ref={ref}
                type="button"
                className={className}
                title={label}
                aria-label={label}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                    e.stopPropagation();
                    if (notes.length === 1) open(notes[0].id);
                    else setMenu({ rect: ref.current.getBoundingClientRect() });
                }}
            >
                <FileText size={12} aria-hidden="true" /> {notes.length}
            </button>
            {menu && (
                <ActionMenu
                    anchor={menu}
                    onClose={() => setMenu(null)}
                    caption="Linked notes"
                    items={notes.map((n) => ({ label: n.title, icon: <FileText size={15} />, onSelect: () => open(n.id) }))}
                />
            )}
        </>
    );
};

export default TaskNoteBadge;
