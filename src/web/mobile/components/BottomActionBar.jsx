// WEB-ONLY. Sticky action bar at the bottom of a Screen (above the tab bar if shown, above the keyboard always).
//   <BottomActionBar><button className="mx-btn mx-btn-primary">Save</button></BottomActionBar>
// Prefer Screen's `bottomBar` prop: it also pads the scroller so nothing hides behind the bar.
import React from 'react';

export default function BottomActionBar({ children, className = '' }) {
    return <div className={`mx-bab ${className}`.trim()}>{children}</div>;
}
