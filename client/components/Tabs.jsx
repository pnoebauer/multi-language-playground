import './Tabs.css';
export function Tabs({ session, native, dirty }) {
    return <nav className="tabs" aria-label="Open files">
        {session.tabs.map((tab, index) => {
            const selected = session.active === index;
            return <div key={tab.id} className={selected ? 'current' : ''}>
                <button aria-pressed={selected} title={tab.path || tab.name}
                    ref={element => { if (selected) element?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }}
                    onClick={() => native.postMessage({ action: 'select', id: tab.id })}>
                    {tab.name}{(selected ? dirty : tab.dirty) && ' ●'}
                </button>
                <button aria-label={'Close ' + tab.name}
                    onClick={() => native.postMessage({ action: 'close', id: tab.id })}>×</button>
            </div>;
        })}
        <button aria-label="New tab" onClick={() => native.postMessage({ action: 'new' })}>+</button>
    </nav>;
}
