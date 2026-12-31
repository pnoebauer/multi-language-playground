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

function reportError(error, call, stopped = false) {
  const match = String(error?.stack).match(/playground\.js:(\d+)/);
  const line = match ? Number(match[1]) : call;
  const message = error?.name ? error.name + ': ' + error.message : 'Error: ' + String(error);
  const text = stopped ? message + ' (section stopped)' : message;
  events.push({ line, call: stopped ? line : call, text, error: true });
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
    if (node.type.endsWith('Declaration') || (strict && node.directive)) continue;
    const line = node.loc.start.line + offset;
    let statement = code.slice(node.start, node.end);
    const callee = node.expression?.callee;
    const isConsole = callee?.type === 'MemberExpression' && callee.object?.name === 'console';
    if (node.type === 'ExpressionStatement' && !isConsole) {
      const expr = statement.replace(/;\s*$/, '');
      statement = `${recorder}(${line}, (${expr}), ${node.expression.type === 'CallExpression'});`;
    }
    chunks.push(code.slice(cursor, node.start),
      `try { ${statement} } catch (error) { ${recorder}.fail(error, ${line}); }`);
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

context[recorder].fail = reportError;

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
      reportError(new SyntaxError(error.message.replace(/ \(\d+:\d+\)$/, '')), line, true);
    } else {
      reportError(error, start, true);
    }
  }
}

const resultFd = Number(process.argv[2] ?? 1);
fs.writeFileSync(resultFd, JSON.stringify({ events }));
