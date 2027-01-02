export const markerPattern = /^[ \t]*#[ \t]*(?:%%[ \t]*(python|py|javascript|js|cpp|c\+\+)|\[(python|javascript|cpp|c\+\+)\](?:[ \t]+.*)?)[ \t]*$/gim;

export function languageOf(marker) {
    const name = (marker[1] ?? marker[2]).toLowerCase();
    if (name === 'cpp' || name === 'c++') return 'cpp';
    return name.startsWith('py') ? 'python' : 'javascript';
}

const singleMarker = new RegExp(markerPattern.source, 'i');

export function sectionLanguage(text) {
    const marker = singleMarker.exec(text);
    return marker && languageOf(marker);
}

export function splitMixedSource(source, initial, mixed = true) {
    const sections = { python: [], javascript: [], cpp: [] };
    let current;
    if (Object.hasOwn(sections, initial)) {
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
