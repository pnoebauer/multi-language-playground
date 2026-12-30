export const markerPattern = /^[ \t]*#[ \t]*(?:%%[ \t]*(python|py|javascript|js)|\[(python|javascript)\](?:[ \t]+.*)?)[ \t]*$/gim;

export function languageOf(marker) {
    return (marker[1] ?? marker[2]).toLowerCase().startsWith('py') ? 'python' : 'javascript';
}

const singleMarker = new RegExp(markerPattern.source, 'i');

export function sectionLanguage(text) {
    const marker = singleMarker.exec(text);
    return marker && languageOf(marker);
}

export function splitMixedSource(source, initial, mixed = true) {
    const sections = { python: [], javascript: [] };
    let current;
    if (initial === 'python' || initial === 'javascript') {
        current = { start: 1, lines: [] };
        sections[initial].push(current);
    }
    for (const [index, line] of source.split(/\r?\n/).entries()) {
        const language = mixed && sectionLanguage(line);
        if (language) {
            current = { start: index + 2, lines: [] };
            sections[language].push(current);
        } else if (current) {
            current.lines.push(line);
        }
    }
    return sections;
}
