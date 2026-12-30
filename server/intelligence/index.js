import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { sectionLanguage } from '../../shared/sections.js';
import { javascript } from './javascript.js';

function python(source, signature) {
    const interpreter = fileURLToPath(new URL('../../.venv/bin/python', import.meta.url));
    const script = fileURLToPath(new URL('./python.py', import.meta.url));
    return new Promise((resolve, reject) => {
        const job = execFile(interpreter, [script], { timeout: 5000 }, (error, result) => {
            if (error) return reject(error);
            try { resolve(JSON.parse(result)); } catch (err) { reject(err); }
        });
        job.stdin.on('error', reject);
        job.stdin.end(JSON.stringify({ source, signature }));
    });
}

export function analyze(text, signature, language, mixed = true) {
    const lines = text.split('\n').map(line => {
        const header = mixed && sectionLanguage(line);
        if (header) language = header;
        return { language, code: header ? '' : line };
    });
    if (!language) return [];
    const source = lines.map(line => line.language === language ? line.code : '').join('\n');
    return language === 'python' ? python(source, signature) : javascript(source, signature);
}
