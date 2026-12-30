import { execFile } from 'node:child_process';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const python = process.env.PLAYGROUND_TOOLS_PYTHON ??
    fileURLToPath(new URL('../../.venv/bin/python', import.meta.url));

export function runPythonTool(args, input) {
    return new Promise((resolve, reject) => {
        const child = execFile(python, args, { timeout: 5000 },
            (error, stdout) => error ? reject(error) : resolve(stdout));
        child.stdin.on('error', reject);
        child.stdin.end(input);
    });
}
