import { CompletionContext, ifNotIn } from '@codemirror/autocomplete';
import { syntaxTree } from '@codemirror/language';
import { localCompletionSource as pythonLocals } from '@codemirror/lang-python';
import { javascriptLanguage, localCompletionSource as javascriptLocals } from '@codemirror/lang-javascript';
import { sectionLanguage } from '../sections.js';

const builtins = new Map([
    ['console', ['log', 'info', 'warn', 'error'].map(label => ({ label, type: 'method' }))],
    ...[Math, JSON].map(object => [object[Symbol.toStringTag],
        Object.getOwnPropertyNames(object).map(label => ({
            label, type: typeof object[label] === 'function' ? 'method' : 'property',
        })),
    ]),
]);

function describe(state, node, id, type) {
    const label = state.sliceDoc(id.from, id.to);
    const params = node.getChild('ParamList');
    let signature = params ? state.sliceDoc(params.from, params.to) : '';
    if (type === 'method' && node.name === 'FunctionDefinition') {
        signature = signature.replace(/^\(self\b,?\s*/, '(');
    }
    const line = state.doc.lineAt(id.from).number;
    return { label, type, detail: type + signature + ' · line ' + line, boost: 20, node };
}

function definitions({ state, pos }) {
    const tree = syntaxTree(state);
    const active = tree.topNode.childBefore(pos);
    if (!active) return new Map();
    const language = sectionLanguage(state.doc.lineAt(active.from).text);
    const locals = language === 'python' ? pythonLocals : javascriptLocals;
    const names = new Map();

    for (let script = active; script; script = script.prevSibling) {
        const header = state.doc.lineAt(script.from);
        if (sectionLanguage(header.text) !== language) continue;
        for (let item = script.lastChild; item; item = item.prevSibling) {
            const node = item.name === 'DecoratedStatement' ? item.lastChild : item;
            if (node.from >= pos) continue;
            const id = node.getChild('VariableDefinition') ?? node.getChild('VariableName');
            if (!id || id.to >= pos) continue;
            const label = state.sliceDoc(id.from, id.to);
            if (names.has(label)) continue;

            if (node.name === 'FunctionDefinition' || node.name === 'FunctionDeclaration') {
                names.set(label, describe(state, node, id, 'function'));
            } else if (node.name === 'ClassDefinition' || node.name === 'ClassDeclaration') {
                names.set(label, describe(state, node, id, 'class'));
            } else if (node.name === 'AssignStatement' || node.name === 'VariableDeclaration') {
                const arrow = node.getChild('ArrowFunction') ?? node.getChild('LambdaExpression');
                names.set(label, describe(state, arrow ?? node, id, arrow ? 'function' : 'variable'));
            }
        }
        if (script === active) continue;
        const scope = new CompletionContext(state, header.to + 1, true);
        const options = locals(scope)?.options ?? [];
        for (const option of options) {
            if (!names.has(option.label)) names.set(option.label, option);
        }
    }
    return names;
}

function memberOptions({ state, pos }, names) {
    const member = syntaxTree(state).resolveInner(pos, -1).parent;
    if (member?.name !== 'MemberExpression') return [];
    const receiver = member.firstChild;
    const name = state.sliceDoc(receiver.from, receiver.to);
    const binding = names.get(name);
    if (!binding && builtins.has(name) && javascriptLanguage.isActiveAt(state, pos)) {
        return builtins.get(name) ?? [];
    }

    const expression = binding?.node ?? receiver;
    const call = expression.getChild('NewExpression') ?? expression.getChild('CallExpression') ?? expression;
    const id = call.getChild('VariableName');
    if (!id) return [];
    const definition = names.get(state.sliceDoc(id.from, id.to));
    if (definition?.type !== 'class') return [];
    const body = definition.node.getChild('ClassBody') ?? definition.node.getChild('Body');
    const options = new Map();
    for (let method = body?.firstChild; method; method = method.nextSibling) {
        if (!['MethodDeclaration', 'FunctionDefinition'].includes(method.name)) continue;
        const key = method.getChild('PropertyDefinition') ?? method.getChild('VariableName');
        if (!key) continue;
        const option = describe(state, method, key, 'method');
        if (!['constructor', '__init__'].includes(option.label)) {
            options.set(option.label, option);
            continue;
        }
        method.cursor().iterate(cursor => {
            if (!['AssignStatement', 'AssignmentExpression'].includes(cursor.name)) return;
            const target = cursor.node.firstChild;
            if (target?.name !== 'MemberExpression') return;
            const owner = target.firstChild;
            if (!['this', 'self'].includes(state.sliceDoc(owner.from, owner.to))) return;
            const field = target.getChild('PropertyName');
            if (!field) return;
            const property = describe(state, target, field, 'property');
            options.set(property.label, property);
        });
    }
    return [...options.values()];
}

export const suggest = ifNotIn(['String', 'FormatString', 'Comment', 'LineComment', 'BlockComment'], context => {
    const { state, pos } = context;
    const word = context.matchBefore(/[\w$]+/);
    const from = word?.from ?? pos;
    if (from && state.sliceDoc(from - 1, from) === '.') {
        return { from, options: memberOptions(context, definitions(context)), validFor: /^[\w$]*$/ };
    }
    if (!word && !context.explicit) return null;

    const names = definitions(context);
    for (const source of state.languageDataAt('autocomplete', pos)) {
        for (const option of source(context)?.options ?? []) {
            if (!names.has(option.label)) names.set(option.label, option);
        }
    }
    return { from, options: [...names.values()], validFor: /^[\w$]*$/ };
});
