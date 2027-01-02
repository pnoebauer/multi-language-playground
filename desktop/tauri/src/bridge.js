window.playground = {
    postMessage: data => window.__TAURI_INTERNALS__.invoke('workspace', { data }),
};
window.addEventListener('keydown', event => {
    if (event.ctrlKey && event.key === 'Tab') {
        event.preventDefault();
        window.playground.postMessage({ action: event.shiftKey ? 'previous' : 'next' });
    } else if (event.metaKey && event.key === '+') {
        event.preventDefault();
        window.playground.postMessage({ action: 'zoomin' });
    }
}, true);
