import { parser } from '@lezer/cpp';
import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { promisify } from 'node:util';

const execute = promisify(execFile);
const compileTimeout = 15000;

function program(code, start, marker) {
    const root = parser.parse(code).topNode;
    const original = '#line ' + start + '\n' + code;
    const statements = [];
    let offset = 0;
    let line = start;
    for (let node = root.firstChild; node; node = node.nextSibling) {
        const name = node.getChild('FunctionDeclarator')?.getChild('Identifier');
        if (name && code.slice(name.from, name.to) === 'main') return original;
        if (!node.name.endsWith('Statement')) continue;
        line += code.slice(offset, node.from).split('\n').length - 1;
        offset = node.from;
        statements.push({ node, line });
    }
    if (!statements.length) return original + '\nint main() {}';

    const first = statements[0].node.from;
    const parts = ['#include <iostream>', '#line ' + start, code.slice(0, first), 'int main() {'];
    offset = first;
    for (const { node, line } of statements) {
        parts.push(code.slice(offset, node.from));
        parts.push('std::cout << "' + marker + line + ':" << std::flush;');
        parts.push('#line ' + line);
        const text = code.slice(node.from, node.to);
        if (node.name === 'ExpressionStatement' && node.firstChild) {
            const expression = text.replace(/;\s*$/, '');
            // A generic lambda evaluates the expression once, including void calls.
            parts.push('[](auto evaluate) {',
                '  if constexpr (requires { std::cout << evaluate(); }) std::cout << evaluate();',
                '  else evaluate();',
                '}([&]() -> decltype(auto) {',
                '#line ' + line,
                '  return (' + expression + ');',
                '});');
        } else {
            parts.push(text);
        }
        const endLine = line + text.split('\n').length - 1;
        parts.push('#line ' + endLine);
        offset = node.to;
    }
    parts.push(code.slice(offset), '}');
    return parts.join('\n');
}

function output(stdout, marker, line) {
    const [plain, ...calls] = stdout.split(marker);
    const events = [];
    function add(line, text) {
        if (text) events.push({ line, text: text.replace(/\r?\n$/, '') });
    }
    add(line, plain);
    for (const call of calls) {
        const colon = call.indexOf(':');
        add(Number(call.slice(0, colon)), call.slice(colon + 1));
    }
    return events;
}

async function runProgram(directory, code, line, signal, timeout) {
    const binary = join(directory, 'program');
    const marker = randomUUID();
    await writeFile(join(directory, 'main.cpp'), program(code, line, marker));
    const options = { cwd: directory, signal, killSignal: 'SIGKILL' };
    try {
        await execute('c++', ['-std=c++20', 'main.cpp', '-o', binary], { ...options, timeout: compileTimeout });
    } catch (error) {
        const diagnostic = error.stderr?.match(/main\.cpp:(\d+):\d+: (?:fatal )?error: (.+)/);
        if (diagnostic) {
            const lastLine = line + code.split('\n').length - 1;
            const sourceLine = Math.min(lastLine, Math.max(line, Number(diagnostic[1])));
            return [{ line: sourceLine, error: true, text: diagnostic[2] }];
        }
        const text = error.code === 'ENOENT' ? 'Install a C++20 compiler (Xcode Command Line Tools on Mac).'
            : error.killed ? 'Compilation timed out.' : error.stderr?.trim() || error.message;
        return [{ line, error: true, text }];
    }
    signal.throwIfAborted();
    try {
        const run = execute(binary, [], { ...options, timeout });
        run.child.stdin.end();
        const { stdout, stderr } = await run;
        const events = output(stdout, marker, line);
        if (stderr) events.push({ line, text: stderr.trimEnd() });
        return events;
    } catch (error) {
        const events = output(error.stdout ?? '', marker, line);
        const text = error.code === 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER' ? 'Output limit exceeded.'
            : error.killed ? 'Execution timed out.' : error.stderr?.trim() || 'Program exited with ' + (error.signal ?? error.code);
        events.push({ line, text, error: true });
        return events;
    }
}

export async function runCpp(sections, signal, timeout) {
    if (!sections.some(section => section.lines.some(line => line.trim()))) return;
    // Avoid spawning a compiler for every keystroke.
    await pause(300, undefined, { signal });
    const events = [];
    for (const { start, lines } of sections) {
        const first = lines.findIndex(line => line.trim());
        if (first < 0) continue;
        signal.throwIfAborted();
        const directory = await mkdtemp(join(tmpdir(), 'playground-'));
        try {
            events.push(...await runProgram(directory, lines.slice(first).join('\n'), start + first, signal, timeout));
        } finally {
            await rm(directory, { recursive: true, force: true });
        }
    }
    return { stdout: JSON.stringify({ events }) };
}
