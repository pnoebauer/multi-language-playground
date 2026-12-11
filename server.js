import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PORT = 4173;
const MAX_BODY = 1_000_000;
const RUN_TIMEOUT_MS = 2000;

function splitMixedSource(source) {
    const lines = source.split(/\r?\n/);
    const python = lines.map(() => '');
    const javascript = lines.map(() => '');
    let language = null;

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const marker = line.match(/^\s*#\s*%%\s*(python|javascript|js)\s*$/i);

        if (marker) {
            language = marker[1].toLowerCase() === 'python' ? 'python' : 'javascript';
            continue;
        }

        if (language === 'python') python[i] = line;
        if (language === 'javascript') javascript[i] = line;
    }

    return {
        python: python.join('\n'),
        javascript: javascript.join('\n'),
    };
}

function runProcess(command, args, source) {
    return new Promise((resolve) => {
        const child = spawn(command, args, { stdio: ['pipe', 'pipe', 'pipe'] });
        let stdout = '';
        let stderr = '';
        let settled = false;

        const finish = (result) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            resolve(result);
        };

        child.stdout.setEncoding('utf8');
        child.stderr.setEncoding('utf8');
        child.stdout.on('data', (chunk) => (stdout += chunk));
        child.stderr.on('data', (chunk) => (stderr += chunk));
        child.on('error', (error) => finish({ error: error.message }));
        child.on('close', (code) => {
            finish({ stdout, stderr, exitCode: code });
        });

        const timer = setTimeout(() => {
            child.kill('SIGKILL');
            finish({ error: `Stopped: execution exceeded ${RUN_TIMEOUT_MS} ms.` });
        }, RUN_TIMEOUT_MS);

        child.stdin.end(source);
    });
}

function sendJson(res, status, data) {
    res.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
    });
    res.end(JSON.stringify(data));
}

const server = http.createServer(async (req, res) => {
    if (req.method === 'POST' && req.url === '/run') {
        let body = '';
        req.setEncoding('utf8');

        req.on('data', (chunk) => {
            body += chunk;
            if (body.length > MAX_BODY) {
                sendJson(res, 413, { error: 'Source is too large.' });
                req.destroy();
            }
        });

        req.on('end', async () => {
            let payload;
            try {
                payload = JSON.parse(body);
            } catch {
                return sendJson(res, 400, { error: 'Invalid request.' });
            }

            const source = String(payload.source || '');
            const split = splitMixedSource(source);

            const [py, js] = await Promise.all([
                runProcess('python3', [path.join(ROOT, 'python-runner.py')], split.python),
                runProcess('node', [path.join(ROOT, 'javascript-runner.js')], split.javascript),
            ]);

            sendJson(res, 200, { python: py, javascript: js });
        });
        return;
    }

    if (req.method === 'GET' && (req.url === '/' || req.url === '/index.html')) {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        fs.createReadStream(path.join(ROOT, 'index.html')).pipe(res);
        return;
    }

    res.writeHead(404);
    res.end('Not found');
});

server.listen(PORT, '127.0.0.1', () => {
    console.log(`Polyglot Playground running at http://localhost:${PORT}`);
});
