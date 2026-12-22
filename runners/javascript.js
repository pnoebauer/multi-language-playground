import process from 'node:process';
import { randomUUID } from 'node:crypto';
import vm from 'node:vm';
import fs from 'node:fs';
import { format, inspect, getCallSites } from 'node:util';
import * as acorn from 'acorn';

const sections = JSON.parse(fs.readFileSync(0, 'utf8'));
const events = [];
const recorder = '_record_' + randomUUID().replaceAll('-', '');

function add(line, text, call = line) {
  events.push({ line, call, text });
}

function reportError(line, text) {
  events.push({ line, call: line, text, error: true });
}

function log(...args) {
  const frames = getCallSites(100).filter(frame => frame.scriptName === 'playground.js');
  add(frames[0]?.lineNumber ?? 1, format(...args), frames.at(-1)?.lineNumber);
}

const capturedConsole = Object.fromEntries(
  ['log', 'info', 'warn', 'error'].map((level) => [
    level,
    log,
  ])
);

function showExpressions(code, offset) {
  const ast = acorn.parse(code, { ecmaVersion: 'latest', locations: true });
  const strict = ast.body.some(node => node.directive === 'use strict');
  const chunks = [];
  let cursor = 0;

  for (const node of ast.body) {
    if (node.type !== 'ExpressionStatement') continue;
    if (strict && node.directive) continue;
    const callee = node.expression?.callee;
    if (callee?.type === 'MemberExpression' && callee.object?.name === 'console') continue;

    const line = node.loc.start.line + offset;
    const expr = code.slice(node.start, node.end).replace(/;\s*$/, '');
    chunks.push(code.slice(cursor, node.start),
      `${recorder}(${line}, (${expr}), ${node.expression.type === 'CallExpression'});`);
    cursor = node.end;
  }
  chunks.push(code.slice(cursor));
  return chunks.join('');
}

const context = vm.createContext({
  [recorder](line, value, call) {
    if (!call || value !== undefined) add(line, inspect(value));
  },
  console: capturedConsole,
  setTimeout,
  clearTimeout,
  setInterval,
  clearInterval,
});

for (const { code, start } of sections) {
  const offset = start - 1;
  try {
    const script = new vm.Script(showExpressions(code, offset), {
      filename: 'playground.js',
      lineOffset: offset,
    });
    script.runInContext(context, { timeout: 1800 });
  } catch (error) {
    if (error?.loc) {
      const line = offset + error.loc.line;
      reportError(line, 'SyntaxError: ' + error.message.replace(/ \(\d+:\d+\)$/, ''));
    } else {
      const line = String(error?.stack).match(/playground\.js:(\d+)/);
      reportError(line ? Number(line[1]) : start, error?.name ? error.name + ': ' + error.message : String(error));
    }
  }
}

process.stdout.write(JSON.stringify({ events }));
