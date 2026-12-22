import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import process from 'node:process';
import sirv from 'sirv';

export function startDesktop(handleRequest) {
    const prefix = '/' + randomUUID() + '/';
    const assets = sirv(fileURLToPath(new URL('../dist/', import.meta.url)));
    const host = createServer((req, res) => {
        const address = '127.0.0.1:' + host.address().port;
        if (req.headers.host !== address || !req.url.startsWith(prefix)) {
            return res.writeHead(404).end();
        }
        req.url = req.url.slice(prefix.length - 1);
        if (req.method === 'POST' && req.headers.origin === 'http://' + address) {
            return handleRequest(req, res);
        }
        res.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'");
        res.setHeader('Referrer-Policy', 'no-referrer');
        assets(req, res);
    });
    host.listen(0, '127.0.0.1', () => {
        console.log('http://127.0.0.1:' + host.address().port + prefix);
    });
    process.stdin.resume();
    process.stdin.on('end', () => process.exit(0));
}
