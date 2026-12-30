import './SplitPane.css';
import { useState } from 'react';

const minWidth = 15;
const maxWidth = 100 - minWidth;

export function SplitPane({ left, right, onScrollCapture, initialWidth = 62, onResize }) {
    const [width, setWidth] = useState(initialWidth);

    function resize(percent) {
        const next = Math.max(minWidth, Math.min(maxWidth, Math.round(percent)));
        setWidth(next);
        onResize?.(next);
    }

    return (
        <main style={{ '--split': width + '%' }} onScrollCapture={onScrollCapture}>
            {left}
            <div
                className="divider"
                role="separator"
                aria-label="Resize editor"
                aria-orientation="vertical"
                aria-valuemin={minWidth}
                aria-valuemax={maxWidth}
                aria-valuenow={width}
                tabIndex={0}
                onPointerDown={e => e.currentTarget.setPointerCapture(e.pointerId)}
                onPointerMove={e => {
                    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
                    const bounds = e.currentTarget.parentElement.getBoundingClientRect();
                    resize(100 * (e.clientX - bounds.left) / bounds.width);
                }}
                onKeyDown={e => {
                    if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
                    e.preventDefault();
                    resize(width + (e.key === 'ArrowLeft' ? -1 : 1));
                }}
            />
            {right}
        </main>
    );
}
