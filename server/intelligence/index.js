import { runPythonTool } from './python.js';
import { fileURLToPath } from 'node:url';
import { sectionLanguage } from '../../shared/sections.js';
import { javascript } from './javascript.js';

const script = fileURLToPath(new URL('./python.py', import.meta.url));

export function analyze(text, signature, language, mixed = true) {
    const lines = text.split('\n').map(line => {
        const header = mixed && sectionLanguage(line);
        if (header) language = header;
        return { language, code: header ? '' : line };
    });
    if (!language || language === 'cpp') return [];
    const source = lines.map(line => line.language === language ? line.code : '').join('\n');
    if (language !== 'python') return javascript(source, signature);
    return runPythonTool([script], JSON.stringify({ source, signature })).then(JSON.parse);
}
