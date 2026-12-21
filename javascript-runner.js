// import vm from 'node:vm';
// import fs from 'node:fs';
// import { format } from 'node:util';

// const source = fs.readFileSync(0, 'utf8');

// const outputs = {};

// function add(line, value) {
//   (outputs[line] ||= []).push(String(value));
// }

// function lineFromStack() {
//   const stack = new Error().stack || "";
//   const match = stack.match(/playground\.js:(\d+):\d+/);
//   return match ? Number(match[1]) : 1;
// }


// const capturedConsole = Object.fromEntries(
//     ["log", "info", "warn", "error"].map((level) => [
//         level,
//         (...args) => add(lineFromStack(), format(...args)),
//     ])
// );

// // const capturedConsole = new Proxy({}, {
// //   get: () => (...args) => add(lineFromStack(), format(...args)),
// // });

// // const capturedConsole = {
// //   log: (...args) => add(lineFromStack(), format(...args)),
// //   info: (...args) => add(lineFromStack(), format(...args)),
// //   warn: (...args) => add(lineFromStack(), "Warning: " + format(...args)),
// //   error: (...args) => add(lineFromStack(), "Error: " + format(...args)),
// // };

// // import { Console } from 'node:console';
// // import { Writable } from 'node:stream';

// // const stream = new Writable({
// //   write(chunk, _encoding, callback) {
// //     add(lineFromStack(), chunk.toString().replace(/\n$/, ""));
// //     callback();
// //   },
// // });

// // const capturedConsole = new Console({ stdout: stream, stderr: stream });

// try {
//   const context = vm.createContext({
//     console: capturedConsole,
//     setTimeout,
//     clearTimeout,
//     setInterval,
//     clearInterval,
//   });
//   new vm.Script(source, { filename: "playground.js" }).runInContext(context, {
//     timeout: 1800,
//   });
// } catch (error) {
//   const match = String(error.stack || "").match(/playground\.js:(\d+):\d+/);
//   const line = match ? Number(match[1]) : 1;
//   add(line, `${error.name}: ${error.message}`);
// }

// process.stdout.write(JSON.stringify({ outputs }));


import vm from 'node:vm';
import fs from 'node:fs';
import { format, inspect } from 'node:util';
import * as acorn from 'acorn';

const source = fs.readFileSync(0, 'utf8');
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

function showExpressions(code) {
  const ast = acorn.parse(code, { ecmaVersion: 'latest', locations: true });
  let out = code;

  for (const node of [...ast.body].reverse()) {
    if (node.type !== 'ExpressionStatement') continue;
    const callee = node.expression?.callee;
    if (callee?.type === 'MemberExpression' && callee.object?.name === 'console') continue;

    const line = node.loc.start.line;
    const expr = code.slice(node.start, node.end).replace(/;\s*$/, '');
    out = `${out.slice(0, node.start)}__record(${line}, (${expr}));${out.slice(node.end)}`;
  }
  return out;
}

try {
  const context = vm.createContext({
    __record: (line, value) => add(line, inspect(value)),
    console: capturedConsole,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
  });

  new vm.Script(showExpressions(source), { filename: 'playground.js' }).runInContext(context, {
    timeout: 1800,
  });
} catch (error) {
  add(lineFromStack(error.stack), `${error.name}: ${error.message}`);
}

process.stdout.write(JSON.stringify({ outputs }));
