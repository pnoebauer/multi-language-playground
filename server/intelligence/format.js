import { runPythonTool } from './python.js';
import { format } from 'prettier';
import { splitMixedSource } from '../../shared/sections.js';

export async function formatDocument(source, initial, mixed) {
    const sections = splitMixedSource(source, initial, mixed);
    const result = source.split('\n');
    for (const [language, blocks] of Object.entries(sections)) {
        if (language === 'cpp') continue;
        for (const { start, lines } of blocks) {
            if (!lines.some(line => line.trim())) continue;
            const code = lines.join('\n');
            const formatted = language === 'python'
                ? await runPythonTool(['-I', '-m', 'black', '--quiet', '-'], code)
                : await format(code, { parser: 'babel' });
            const first = lines.findIndex(line => line.trim());
            const last = lines.findLastIndex(line => line.trim());
            result[start - 1 + first] = formatted.trimEnd();
            result.fill(null, start + first, start + last);
        }
    }
    return result.filter(line => line !== null).join('\n');
}
