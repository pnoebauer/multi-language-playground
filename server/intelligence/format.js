import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { format } from 'prettier';
import { splitMixedSource } from '../../shared/sections.js';

function formatPython(code) {
    const python = fileURLToPath(new URL('../../.venv/bin/python', import.meta.url));
    return new Promise((resolve, reject) => {
        const child = execFile(python, ['-I', '-m', 'black', '--quiet', '-'], { timeout: 5000 },
            (error, stdout) => error ? reject(error) : resolve(stdout));
        child.stdin.on('error', reject);
        child.stdin.end(code);
    });
}

export async function formatDocument(source, initial, mixed) {
    const sections = splitMixedSource(source, initial, mixed);
    const result = source.split('\n');
    for (const [language, blocks] of Object.entries(sections)) {
        for (const { start, lines } of blocks) {
            if (!lines.some(line => line.trim())) continue;
            const code = lines.join('\n');
            const formatted = language === 'python'
                ? await formatPython(code)
                : await format(code, { parser: 'babel' });
            const first = lines.findIndex(line => line.trim());
            const last = lines.findLastIndex(line => line.trim());
            result[start - 1 + first] = formatted.trimEnd();
            result.fill(null, start + first, start + last);
        }
    }
    return result.filter(line => line !== null).join('\n');
}
