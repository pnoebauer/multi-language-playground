export const markerPattern = /^[ \t]*#[ \t]*%%[ \t]*(python|py|javascript|js)[ \t]*$/gim;

export function languageOf(marker) {
    return marker[1].toLowerCase().startsWith('py') ? 'python' : 'javascript';
}

const singleMarker = new RegExp(markerPattern.source, "i");

export function splitMixedSource(source) {
    const sections = { python: [], javascript: [] };
    let current;
    for (const [index, line] of source.split(/\r?\n/).entries()) {
        const marker = singleMarker.exec(line);
        if (marker) {
            current = { start: index + 2, lines: [] };
            sections[languageOf(marker)].push(current);
        } else if (current) {
            current.lines.push(line);
        }
    }
    return sections;
}
