import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import MiniTimer from './pages/MiniTimer.jsx'
import CaptureBox from './components/notes/CaptureBox.jsx'
import { isMiniTimerWindow, isCaptureWindow, claimSingleTab } from './platform'
// Fonts are bundled so the app looks the same offline (BRAND-1).
import './fonts.css'
import './index.css'
import './web/mobile/index.css' // WEB-MOBILE: phone/tablet layer, must stay after index.css

// Extra windows load the same bundle with ?view=...:
// - mini: the floating timer; it mirrors the main window's timer over IPC.
// - capture: the global-hotkey quick-capture box (Notes Inbox).
// They render only their widget (no providers), so they never run their own timer.
const Root = isMiniTimerWindow() ? MiniTimer : isCaptureWindow() ? CaptureBox : App;

// One tab at a time: two tabs writing the same local database would overwrite each other.
const root = ReactDOM.createRoot(document.getElementById('root'));
claimSingleTab().then((ok) => {
    root.render(
        ok ? (
            <React.StrictMode>
                <Root />
            </React.StrictMode>
        ) : (
            <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'system-ui, sans-serif', padding: 24, textAlign: 'center' }}>
                Shuuchuu is open in another tab.
            </div>
        ),
    );
});
