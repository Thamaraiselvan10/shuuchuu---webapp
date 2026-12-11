import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, UserPlus, WifiOff } from '../components/icons';
import { useGrove } from '../context/GroveContext';
import { useAccount } from '../context/AccountContext';
import { useProfile } from '../context/ProfileContext';
import { social, onSocialChanged } from '../platform';
import AddByCode from '../components/grove/AddByCode';
import { LeafPicker } from '../components/grove/LeafButton';
import { CodeCard, GroveNote, MyCard, PersonCard, PersonRow, StartForm } from '../components/grove/GroveParts';
import '../components/goals/goals.css';
import '../components/grove/grove.css';

/*
 * Grove (SOC-4): the people you grow with. /grove is the home (your card and code, three tabs, add by code);
 * /grove/:userId is one person. Needs an account; nothing else in Shuuchuu does. The search box filters your own lists only.
 * Brief: docs/phase-one/briefs/friends.md Section 6
 */

const TABS = [
    { id: 'following', label: 'You grow with', empty: 'Your grove is quiet. Share your grove code with a friend, or add theirs.' },
    { id: 'followers', label: 'Growing with you', empty: 'Nobody is growing with you yet. Share your grove code so a friend can ask.' },
    { id: 'requests', label: 'Requests', empty: 'No requests right now.' },
];

const Frame = ({ children }) => (
    <div className="gv-page"><div className="gv-scroll"><div className="gv-wrap">{children}</div></div></div>
);

const Message = ({ title, children }) => (
    <Frame>
        <div className="gv-head"><h1>Grove</h1></div>
        <div className="gv-card gv-signedout"><strong>{title}</strong>{children}</div>
    </Frame>
);

/** Gate shared by both views: not on desktop, off, signed out, no card yet. Returns an element, or null when the grove is usable. */
const useGate = () => {
    const grove = useGrove();
    const { openAccount } = useAccount();
    const { profile } = useProfile();
    const navigate = useNavigate();
    const [error, setError] = useState('');
    if (!grove.available) return <Message title="Grove is part of the desktop app."><p>Open Shuuchuu on your PC to grow alongside friends.</p></Message>;
    if (!grove.enabled) {
        return (
            <Message title="Grove is off.">
                <p>Turn on Use Grove in Settings to see your friends again. Nothing was removed.</p>
                <div className="gv-row"><button type="button" className="tk-btn tk-btn-primary" onClick={() => navigate('/settings?group=grove')}>Open Grove settings</button></div>
            </Message>
        );
    }
    if (!grove.signedIn) {
        return (
            <Message title="Grove is for growing alongside a few friends.">
                <p>It needs a free account so we can connect you. Everything else in Shuuchuu works without one.</p>
                <div className="gv-row">
                    <button type="button" className="tk-btn tk-btn-primary" onClick={() => openAccount('signup')}>Create account</button>
                    <button type="button" className="tk-btn tk-btn-ghost" onClick={() => openAccount('signin')}>Sign in</button>
                </div>
            </Message>
        );
    }
    if (!grove.loaded) return <Frame><div className="gv-head"><h1>Grove</h1></div></Frame>;
    if (!grove.me) {
        const start = async (name, avatar) => {
            setError('');
            const out = await grove.startGrove(name, avatar);
            if (!out?.ok) setError(out?.error?.message || 'Could not start your grove. Try again in a moment.');
        };
        return (
            <Frame>
                <div className="gv-head"><h1>Grove</h1></div>
                {grove.status.state === 'needsProfile' || grove.status.state === 'ready'
                    ? <StartForm profile={profile} busy={grove.busy} error={error} onStart={start} />
                    : <GroveNote status={grove.status} />}
            </Frame>
        );
    }
    return null;
};

const GroveHome = () => {
    const grove = useGrove();
    const navigate = useNavigate();
    const [params, setParams] = useSearchParams();
    const [tab, setTab] = useState('following');
    const [q, setQ] = useState('');
    const [adding, setAdding] = useState(false);
    const [leafTo, setLeafTo] = useState(null);
    const [copied, setCopied] = useState(false);
    const offline = grove.status.state === 'offline';
    const { lists, reloadLists } = grove;

    // Fresh lists when the page opens (the engine keeps a cache between cycles).
    useEffect(() => { reloadLists({ fresh: true }); }, [reloadLists]);
    useEffect(() => { if (params.get('add')) { setAdding(true); setParams({}, { replace: true }); } }, [params, setParams]);
    useEffect(() => { if (params.get('code')) setParams({}, { replace: true }); }, [params, setParams]);

    const tabs = TABS.filter((t) => t.id !== 'requests' || lists.requests.length > 0);
    const current = tabs.some((t) => t.id === tab) ? tab : 'following';
    const rows = useMemo(() => {
        const needle = q.trim().toLowerCase();
        return (lists[current] || []).filter((p) => !needle || `${p.name} ${p.about || ''}`.toLowerCase().includes(needle));
    }, [lists, current, q]);

    const open = (p) => navigate(`/grove/${encodeURIComponent(p.userId)}`);
    const copy = async () => { if (await grove.copyCode()) { setCopied(true); setTimeout(() => setCopied(false), 1600); } };
    const followingIds = new Set(lists.following.map((p) => p.userId));

    return (
        <Frame>
            <div className="gv-head">
                <h1>Grove</h1>
                <button type="button" className="tk-btn tk-btn-primary" onClick={() => setAdding(true)} disabled={offline} title={offline ? 'Needs the internet' : undefined}>
                    <UserPlus size={14} /> Add a friend
                </button>
            </div>
            <MyCard me={grove.me} />
            <CodeCard me={grove.me} busy={grove.busy || offline} copied={copied} onCopy={copy} onRotate={grove.rotateWithConfirm} />
            <GroveNote status={grove.status} />
            {offline && lists.cachedAt && <p className="gv-note" data-testid="grove-stale"><WifiOff size={13} /> Last updated {agoText(lists.cachedAt)}.</p>}

            <div className="gv-bar">
                <div className="gv-tabs" role="tablist" aria-label="Your grove">
                    {tabs.map((t) => (
                        <button key={t.id} type="button" role="tab" aria-selected={current === t.id} className={`gv-tab${current === t.id ? ' is-on' : ''}`} onClick={() => setTab(t.id)}>
                            {t.label} ({lists[t.id].length})
                        </button>
                    ))}
                </div>
                <input className="tk-input gv-search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search your grove" aria-label="Search your grove" />
            </div>

            {rows.length === 0 ? (
                <div className="gv-card gv-empty">{q.trim() ? `No one in this list matches "${q.trim()}".` : TABS.find((t) => t.id === current).empty}</div>
            ) : (
                <ul className="gv-list" data-testid="grove-list">
                    {rows.map((p) => (
                        <PersonRow
                            key={p.userId} person={p} kind={current} offline={offline} onOpen={open}
                            onGrow={current === 'followers' && !followingIds.has(p.userId) ? grove.growWith : null}
                            onRespond={(person, accept) => grove.respondTo(person, accept)}
                            onStop={grove.stopGrowingWith} onRemove={grove.removeFollower} onBlock={grove.blockPerson} onLeaf={setLeafTo}
                        />
                    ))}
                </ul>
            )}

            <LeafPicker person={leafTo} isOpen={Boolean(leafTo)} onClose={() => setLeafTo(null)} />
            <AddByCode isOpen={adding} onClose={() => setAdding(false)} onGrow={grove.growWith} offline={offline} />
        </Frame>
    );
};

const agoText = (iso) => {
    const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
    if (m < 1) return 'just now';
    if (m < 60) return `${m} min ago`;
    const h = Math.round(m / 60);
    return h < 24 ? `${h} h ago` : `${Math.round(h / 24)} d ago`;
};

const PersonPage = ({ userId }) => {
    const grove = useGrove();
    const navigate = useNavigate();
    const [state, setState] = useState({ loading: true, person: null, error: '', cachedAt: null, stale: false });
    const offline = grove.status.state === 'offline';

    const load = useCallback(async () => {
        const out = await social.person(userId);
        setState(out?.ok
            ? { loading: false, person: out.person, error: '', cachedAt: out.cachedAt, stale: out.stale }
            : { loading: false, person: null, error: out?.error?.message || 'Could not open that person.', cachedAt: null, stale: false });
    }, [userId]);
    useEffect(() => { load(); }, [load, grove.status.lastRefreshedAt]);
    useEffect(() => onSocialChanged((p) => { if ((p?.parts || []).includes('grove')) load(); }), [load]);

    const since = grove.lists.followers.find((p) => p.userId === userId)?.since;
    const act = (fn) => async (person) => { const out = await fn(person); if (out?.ok) { if (fn === grove.blockPerson) navigate('/grove'); else load(); } return out; };

    return (
        <Frame>
            <button type="button" className="tk-btn tk-btn-quiet gv-back" onClick={() => navigate('/grove')}><ArrowLeft size={14} /> Grove</button>
            {state.loading ? null : state.person ? (
                <PersonCard
                    person={state.person} since={since} offline={offline || state.stale} cachedAt={state.cachedAt}
                    onGrow={act(grove.growWith)} onStop={act(grove.stopGrowingWith)} onBlock={act(grove.blockPerson)}
                />
            ) : (
                <div className="gv-card gv-empty" role="status">{state.error}</div>
            )}
        </Frame>
    );
};

const Grove = () => {
    const { userId } = useParams();
    const gate = useGate();
    if (gate) return gate;
    return userId ? <PersonPage userId={userId} /> : <GroveHome />;
};

export default Grove;
