// WEB-ONLY. Top app bar.
//   <AppBar title="Tasks" back actions={[{ id, icon, label, onClick, badge?, hidden? }]} />
// A compact 52px bar (+ top safe area). `large` adds a 28px large title that collapses into the bar when scrolled:
// inside <Screen> the large title lives in the scroller (1:1 scroll); a bare <AppBar large scrollRef> renders it below the bar
// and folds it away once the scroller moves. Use Screen unless you build a custom frame.
// back: true -> pop (or the parent URL when this page was reached directly) | '/tasks' -> pop, fall back to that URL | fn -> your handler.
// actions: the first 2 inline, the rest in an overflow action sheet. Every action needs `label` (aria-label).
import React, { forwardRef } from 'react';
import { ChevronLeft, MoreHorizontal } from '../../../components/icons';
import { useMobileNav } from '../hooks/useMobileNav';
import { useActionSheet } from './ActionSheet';
import { useScrollCollapse } from '../hooks/useScrollCollapse';

export const IconButton = forwardRef(function IconButton({ icon, label, onClick, badge, className = '', active, ...rest }, ref) {
    return (
        <button ref={ref} type="button" className={`mx-iconbtn${active ? ' is-active' : ''} ${className}`.trim()} onClick={onClick} aria-label={label} title={label} {...rest}>
            {icon}
            {badge ? <span className={`mx-iconbtn-badge${badge === true ? ' is-dot' : ''}`} aria-hidden="true">{badge === true ? '' : badge > 9 ? '9+' : badge}</span> : null}
        </button>
    );
});

/** The large title block (28px heading font). Screen renders this inside the scroller. */
export const LargeTitle = forwardRef(function LargeTitle({ title, subtitle, trailing }, ref) {
    return (
        <div className="mx-large" ref={ref}>
            <div className="mx-large-text">
                <h1 className="mx-large-title">{title}</h1>
                {subtitle ? <p className="mx-large-sub">{subtitle}</p> : null}
            </div>
            {trailing ? <div className="mx-large-trailing">{trailing}</div> : null}
        </div>
    );
});

export default function AppBar({
    title, subtitle, large = false, back, actions = [], scrollRef, leading, trailing,
    inScroller = false, collapsed: collapsedProp, scrolled: scrolledProp, className = '',
}) {
    const nav = useMobileNav();
    const { choose } = useActionSheet();
    const own = useScrollCollapse(scrollRef || { current: null });
    const collapsed = collapsedProp ?? (large && !inScroller ? own.collapsed : false);
    const scrolled = scrolledProp ?? own.scrolled;

    const visible = actions.filter((a) => a && !a.hidden);
    const inline = visible.slice(0, 2);
    const overflow = visible.slice(2);

    const onBack = () => {
        if (typeof back === 'function') back();
        else nav.pop(typeof back === 'string' ? back : undefined);
    };

    const showCompactTitle = !large || collapsed;
    return (
        <header className={`mx-appbar${scrolled ? ' is-scrolled' : ''}${large ? ' is-large' : ''}${collapsed ? ' is-collapsed' : ''} ${className}`.trim()} data-mx-appbar>
            <div className="mx-appbar-row">
                {leading ?? (back ? <IconButton icon={<ChevronLeft size={26} />} label="Back" onClick={onBack} className="mx-appbar-back" /> : null)}
                <h1 className={`mx-appbar-title${showCompactTitle ? ' is-shown' : ''}${back || leading ? '' : ' no-lead'}`} aria-hidden={large && !showCompactTitle ? 'true' : undefined}>{title}</h1>
                <div className="mx-appbar-actions">
                    {trailing}
                    {inline.map((a) => (
                        <IconButton key={a.id} icon={a.icon} label={a.label} onClick={a.onClick} badge={a.badge} data-tour={a['data-tour'] || a.tour} />
                    ))}
                    {overflow.length > 0 && (
                        <IconButton
                            icon={<MoreHorizontal size={22} />}
                            label="More actions"
                            onClick={() => choose({ title, actions: overflow.map((a) => ({ label: a.label, icon: a.icon, onSelect: a.onClick, danger: a.danger, disabled: a.disabled })) })}
                        />
                    )}
                </div>
            </div>
            {large && !inScroller && (
                <div className={`mx-appbar-large${collapsed ? ' is-folded' : ''}`}>
                    <LargeTitle title={title} subtitle={subtitle} />
                </div>
            )}
        </header>
    );
}
