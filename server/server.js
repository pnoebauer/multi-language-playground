import { runCpp } from './runners/cpp.js';
import { formatDocument } from './intelligence/format.js';
import { analyze } from './intelligence/index.js';
import { splitMixedSource } from '../shared/sections.js';
import process from 'node:process';
import http from 'node:http';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const MAX_BODY = 1_000_000;
const RUN_TIMEOUT_MS = 2000;

function runProcess(command, args, sections) {
    const first = sections.find(section => section.lines.some(line => line.trim()));
    if (!first) return null;
    const startLine = first.start + first.lines.findIndex(line => line.trim());
    return new Promise((resolve) => {
        // Keep the result protocol on fd 3, separate from stdout writes by user code.
        const env = process.versions.electron && command === process.execPath
            ? { ...process.env, ELECTRON_RUN_AS_NODE: '1' } : process.env;
        const child = spawn(command, [...args, '3'], { env, stdio: ['pipe', 'pipe', 'pipe', 'pipe'] });
        let response = '';
        let stdout = '';
        let stderr = '';
        let settled = false;

        const finish = (result) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            resolve({ ...result, startLine });
        };

        child.stdio[3].setEncoding('utf8');
        child.stdio[3].on('data', chunk => response += chunk);
        child.stdio[3].on('error', error => finish({ error: error.message }));
        child.stdout.setEncoding('utf8');
        child.stderr.setEncoding('utf8');
        child.stdout.on('data', (chunk) => (stdout += chunk));
        child.stderr.on('data', (chunk) => (stderr += chunk));
        child.on('error', (error) => finish({ error: error.message }));
        child.on('close', (code) => {
            if (code !== 0) return finish({ error: stderr || 'Runner stopped unexpectedly.' });
            if (!response) return finish({ error: 'Runner returned invalid results.' });
            if (!stdout) return finish({ stdout: response });
            try {
                const { events } = JSON.parse(response);
                events.push({ line: startLine, text: stdout });
                finish({ stdout: JSON.stringify({ events }) });
            } catch {
                finish({ error: 'Runner returned invalid results.' });
            }
        });

        const timer = setTimeout(() => {
            child.kill('SIGKILL');
            finish({ error: `execution exceeded ${RUN_TIMEOUT_MS} ms.` });
        }, RUN_TIMEOUT_MS);

        child.stdin.on('error', error => finish({ error: error.message }));
        child.stdin.end(JSON.stringify(sections.map(({ start, lines }) => ({
            start, code: lines.join('\n'),
        }))));
    });
}

function sendJson(res, status, data) {
    res.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
    });
    res.end(JSON.stringify(data));
}

export function handleRequest(req, res) {
    if (req.method === 'POST' && ['/run', '/run/assist', '/run/format'].includes(req.url)) {
        if (req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') {
            return sendJson(res, 415, { error: 'Expected application/json.' });
        }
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

            if (typeof payload?.source !== 'string') {
                return sendJson(res, 400, { error: 'Expected a source string.' });
            }
            const source = payload.source;
            if (req.url === '/run/format') {
                try {
                    return sendJson(res, 200, { text: await formatDocument(source, payload.language, payload.mixed) });
                } catch (error) {
                    return sendJson(res, 422, { error: error.message });
                }
            }
            if (req.url === '/run/assist') {
                try {
                    return sendJson(res, 200, await analyze(source, payload.signature === true, payload.language, payload.mixed));
                } catch (error) {
                    console.error(error.message);
                    return sendJson(res, 503, []);
                }
            }
            const split = splitMixedSource(source, payload.language, payload.mixed);

            const controller = new AbortController();
            res.once('close', () => controller.abort());
            const [py, js, cpp] = await Promise.all([
                runProcess('python3', [path.join(ROOT, 'runners/python.py')], split.python),
                runProcess(process.execPath, [path.join(ROOT, 'runners/javascript.js')], split.javascript),
                runCpp(split.cpp, controller.signal, RUN_TIMEOUT_MS).catch(error =>
                    ({ error: error.message, startLine: split.cpp[0]?.start })),
            ]);

            if (!res.destroyed) sendJson(res, 200, { python: py, javascript: js, cpp });
        });
        return;
    }

    res.writeHead(404);
    res.end('Not found');
}

export function localApi(req, res, next) {
    if (next && !req.url.startsWith('/run')) return next();
    const { host, origin } = req.headers;
    if (!['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress) ||
        !/^(localhost|127[.]0[.]0[.]1)(:[0-9]+)?$/.test(host) ||
        (origin && origin !== 'http://' + host)) {
        return sendJson(res, 403, { error: 'Expected a local, same-origin request.' });
    }
    handleRequest(req, res);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    const server = http.createServer(localApi);
    server.listen(Number(process.env.RUNNER_PORT ?? 4173), '127.0.0.1', () => {
        console.log('Playground runner listening at http://127.0.0.1:' + server.address().port);
    });
}
