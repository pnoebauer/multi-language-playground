import './Toolbar.css';

export function Toolbar({ position, onPosition, canExpand, allExpanded, onExpand, synced, onSync }) {
    return (
        <header>
            <h1>Multi-language Playground</h1>
            <span className="hint">Runs automatically as you type.</span>
            <label className="output-title">
                Output by
                <select title="Source line shows where a value was printed. Call site shows where the function was called. Direct expressions stay in place."
                    value={position} onChange={event => onPosition(event.target.value)}>
                    <option value="line">Source line</option>
                    <option value="call">Call site</option>
                </select>
            </label>
            <button className="group-action"
                title={canExpand ? undefined : 'Expansion requires multiple results on one line.'}
                disabled={!canExpand}
                onClick={() => onExpand()}>
                <span aria-hidden={allExpanded}>Expand all results</span>
                <span aria-hidden={!allExpanded}>Collapse all results</span>
            </button>
            <label className="sync">
                <input type="checkbox" checked={synced} onChange={event => onSync(event.target.checked)} />
                Sync scrolling
            </label>
        </header>
    );
}
