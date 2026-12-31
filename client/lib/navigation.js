export function createNavigation() {
    const back = [];
    const forward = [];
    let current;

    function visit(id, cursor) {
        if (current) back.push(current);
        if (back.length > 100) back.shift();
        forward.length = 0;
        current = { id, cursor };
    }

    function enterTab(id, cursor) {
        if (current?.id !== id) visit(id, cursor);
    }

    function trackCursor(id, { state, changes, docChanged }) {
        if (current?.id !== id) return;
        const cursor = state.selection.main.head;
        if (docChanged) {
            for (const entry of [...back, ...forward]) {
                if (entry.id === id) entry.cursor = changes.mapPos(entry.cursor);
            }
            forward.length = 0;
        } else if (state.doc.lineAt(current.cursor).number !== state.doc.lineAt(cursor).number) {
            visit(id, cursor);
        }
        current.cursor = cursor;
    }

    function navigate(reverse, tabs, view, native) {
        const [from, to] = reverse ? [back, forward] : [forward, back];
        while (from.length) {
            const target = from.pop();
            if (!tabs.some(tab => tab.id === target.id)) continue;
            const same = target.id === current.id;
            if (same && target.cursor === current.cursor) continue;
            to.push(current);
            current = target;
            if (same) {
                view.dispatch({ selection: { anchor: target.cursor }, scrollIntoView: true });
                view.focus();
            } else {
                native.postMessage({ action: 'navigate', ...target });
            }
            return;
        }
    }

    return { enterTab, trackCursor, navigate };
}
