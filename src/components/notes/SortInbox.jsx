import React, { useEffect, useMemo, useState } from 'react';
import { Check, CheckSquare, Archive, Trash2, SkipForward, Tag, Plus } from '../icons';
import Modal from '../Modal';
import { useSpellcheck } from '../../utils/spellcheck';
import { Emoji } from '../icons/Emoji';

/*
 * Sort the inbox (NOTE-7, non-AI): one capture at a time, decide once.
 * Keep as note (with labels / goal link) · Turn into task · Archive · Delete · Skip.
 */
const SortInbox = ({ isOpen, onClose, inbox, labels, goals, onKeep, onTask, onArchive, onDelete, onCreateLabel, limit = null }) => {
    const spell = useSpellcheck(); // NOTE-13
    const [queue, setQueue] = useState([]);
    const [pos, setPos] = useState(0);
    const [done, setDone] = useState(0);
    const [picked, setPicked] = useState([]);
    const [goalId, setGoalId] = useState('');
    const [newLabel, setNewLabel] = useState('');

    useEffect(() => {
        if (!isOpen) return;
        const ids = inbox.map(n => n.id);
        setQueue(limit ? ids.slice(0, limit) : ids);
        setPos(0);
        setDone(0);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen]);

    const note = useMemo(() => inbox.find(n => n.id === queue[pos]) || null, [inbox, queue, pos]);
    useEffect(() => { setPicked(note?.labelIds || []); setGoalId(''); setNewLabel(''); }, [note?.id]); // eslint-disable-line react-hooks/exhaustive-deps

    const next = (counted = true) => {
        if (counted) setDone(d => d + 1);
        setPos(p => p + 1);
    };
    const act = async (fn) => { await fn(note, { labelIds: picked, goalId }); next(); };
    const addLabel = async () => {
        const name = newLabel.trim();
        if (!name) return;
        const id = await onCreateLabel(name);
        setPicked(p => [...p, id]);
        setNewLabel('');
    };

    const finished = pos >= queue.length;

    return (
        <Modal isOpen={isOpen} onClose={onClose} title="Sort the inbox" maxWidth="600px">
            <div className="nt-sort">
                {finished ? (
                    <div className="nt-sort-done">
                        <span className="gl-empty-icon"><Emoji e="✨" /></span>
                        <h3>{inbox.length === 0 ? 'Inbox zero' : `${done} sorted`}</h3>
                        <p>{inbox.length === 0 ? 'Everything has a place. Your head is clear.' : `${inbox.length} still in the Inbox. Sort the rest another time.`}</p>
                        <button type="button" className="tk-btn tk-btn-primary tk-btn-lg" onClick={onClose}>Done</button>
                    </div>
                ) : note && (
                    <>
                        <div className="nt-sort-progress">
                            <span>{pos + 1} of {queue.length}</span>
                            <span className="nt-sort-bar"><span style={{ width: `${(pos / queue.length) * 100}%` }} /></span>
                        </div>
                        <article className="nt-sort-card">
                            <h3>{note.title || 'Untitled'}</h3>
                            {note.plain_text && <p>{note.plain_text.slice(0, 600)}</p>}
                        </article>

                        <div className="gl-field">
                            <span className="gl-label"><Tag size={13} /> Labels</span>
                            <div className="gl-area">
                                {labels.map(l => (
                                    <button key={l.id} type="button" className={`gl-chip ${picked.includes(l.id) ? 'is-on' : ''}`}
                                        onClick={() => setPicked(p => (p.includes(l.id) ? p.filter(x => x !== l.id) : [...p, l.id]))}>{l.name}</button>
                                ))}
                                <span className="nt-newlabel">
                                    <input className="gl-input" spellCheck={spell} value={newLabel} onChange={(e) => setNewLabel(e.target.value)} placeholder="New label"
                                        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addLabel(); } }} maxLength={30} />
                                    <button type="button" className="tk-icon-btn" onClick={addLabel} aria-label="Add label"><Plus size={15} /></button>
                                </span>
                            </div>
                        </div>
                        {goals.length > 0 && (
                            <div className="gl-field">
                                <label className="gl-label" htmlFor="nt-sort-goal">Link to a goal <em>(optional)</em></label>
                                <select id="nt-sort-goal" className="gl-input" value={goalId} onChange={(e) => setGoalId(e.target.value)}>
                                    <option value="">No goal</option>
                                    {goals.map(g => <option key={g.id} value={g.id}>{g.title}</option>)}
                                </select>
                            </div>
                        )}

                        <div className="nt-sort-actions">
                            <button type="button" className="tk-btn tk-btn-primary" onClick={() => act(onKeep)}><Check size={14} /> Keep as note</button>
                            <button type="button" className="tk-btn tk-btn-soft" onClick={() => act(onTask)}><CheckSquare size={14} /> Turn into task</button>
                            <button type="button" className="tk-btn tk-btn-ghost" onClick={() => act(onArchive)}><Archive size={14} /> Archive</button>
                            <button type="button" className="tk-btn tk-btn-ghost cl-danger-text" onClick={() => act(onDelete)}><Trash2 size={14} /> Delete</button>
                            <button type="button" className="tk-btn tk-btn-quiet" onClick={() => next(false)}><SkipForward size={14} /> Skip</button>
                        </div>
                    </>
                )}
            </div>
        </Modal>
    );
};

export default SortInbox;
