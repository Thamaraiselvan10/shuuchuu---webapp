// WEB-ONLY. Drag-to-reorder list on dnd-kit (already a dependency). TouchSensor delay 200 ms so scrolling still works.
//   <ReorderList items={arr} getId={(x)=>x.id} onReorder={(next)=>...} handle="grip"|"row"
//                renderItem={(item, { handle, dragging }) => <ListRow trailing={handle} .../>} />
// handle="grip": `handle` is a ready 44px grip button to place in the row; handle="row": the whole row drags after a 200 ms hold.
import React from 'react';
import { DndContext, KeyboardSensor, PointerSensor, TouchSensor, closestCenter, useSensor, useSensors } from '@dnd-kit/core';
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { GripVertical } from '../../../components/icons';
import { haptic } from '../lib/haptics';

function Item({ id, item, handle, renderItem }) {
    const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
    const grip = handle === 'grip'
        ? <button type="button" className="mx-grip" aria-label="Drag to reorder" {...attributes} {...listeners}><GripVertical size={20} /></button>
        : null;
    return (
        <div ref={setNodeRef} className={`mx-reorder-item${isDragging ? ' is-dragging' : ''}`}
            style={{ transform: transform ? `translate3d(0, ${Math.round(transform.y)}px, 0)` : undefined, transition }}
            {...(handle === 'row' ? { ...attributes, ...listeners } : {})}>
            {renderItem(item, { handle: grip, dragging: isDragging })}
        </div>
    );
}

export default function ReorderList({ items, getId = (x) => x.id, onReorder, renderItem, handle = 'grip', className = '' }) {
    const sensors = useSensors(
        useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
        useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 6 } }),
        useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
    );
    const ids = items.map(getId);
    return (
        <DndContext sensors={sensors} collisionDetection={closestCenter}
            onDragStart={() => haptic('tick')}
            onDragEnd={({ active, over }) => {
                if (!over || active.id === over.id) return;
                onReorder?.(arrayMove(items, ids.indexOf(active.id), ids.indexOf(over.id)));
            }}>
            <SortableContext items={ids} strategy={verticalListSortingStrategy}>
                <div className={`mx-reorder ${className}`.trim()}>
                    {items.map((it) => <Item key={getId(it)} id={getId(it)} item={it} handle={handle} renderItem={renderItem} />)}
                </div>
            </SortableContext>
        </DndContext>
    );
}
