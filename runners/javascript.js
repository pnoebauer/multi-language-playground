import process from 'node:process';
import vm from 'node:vm';
import fs from 'node:fs';
import { format, inspect } from 'node:util';
import * as acorn from 'acorn';

const sections = JSON.parse(fs.readFileSync(0, 'utf8'));
const outputs = {};

function add(line, text) {
  (outputs[line] ||= []).push(text);
}

function lineFromStack(stack = new Error().stack) {
  const match = String(stack || '').match(/playground\.js:(\d+):\d+/);
  return match ? Number(match[1]) : 1;
}

const capturedConsole = Object.fromEntries(
  ['log', 'info', 'warn', 'error'].map((level) => [
    level,
    (...args) => add(lineFromStack(), format(...args)),
  ])
);

function showExpressions(code, offset) {
  const ast = acorn.parse(code, { ecmaVersion: 'latest', locations: true });
  let out = code;

  for (const node of [...ast.body].reverse()) {
    if (node.type !== 'ExpressionStatement') continue;
    const callee = node.expression?.callee;
    if (callee?.type === 'MemberExpression' && callee.object?.name === 'console') continue;

    const line = node.loc.start.line + offset;
    const expr = code.slice(node.start, node.end).replace(/;\s*$/, '');
    out = `${out.slice(0, node.start)}__record(${line}, (${expr}));${out.slice(node.end)}`;
  }
  return out;
}

const context = vm.createContext({
  __record: (line, value) => add(line, inspect(value)),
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
      add(line, 'SyntaxError: ' + error.message.replace(/ \(\d+:\d+\)$/, ''));
    } else {
      const line = String(error?.stack).match(/playground\.js:(\d+)/);
      add(line ? Number(line[1]) : start, error?.name ? error.name + ': ' + error.message : String(error));
    }
  }
}

process.stdout.write(JSON.stringify({ outputs }));
