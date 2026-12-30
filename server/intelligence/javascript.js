import { javascriptLanguage } from '@codemirror/lang-javascript';

const keywords = 'async await break case catch class const continue default delete do else export extends false finally for function if import in instanceof let new null of return static super switch this throw true try typeof undefined var while yield';
const constructors = { Date, DataView, Array, Map, Set, String, Number, Boolean, Object, Promise, RegExp, Error };
const libraries = { Math, JSON, console: { log: true, info: true, warn: true, error: true } };
const dateParams = ['year', 'monthIndex', 'day?', 'hours?', 'minutes?', 'seconds?', 'ms?'];

function properties(object) {
    return Object.entries(Object.getOwnPropertyDescriptors(object))
        .filter(([name]) => name !== 'constructor')
        .map(([label, descriptor]) => ({
            label, type: typeof descriptor.value === 'function' || object === libraries.console ? 'method' : 'property',
        }));
}

export function javascript(source, signature) {
    const tree = javascriptLanguage.parser.parse(source);
    const text = node => node ? source.slice(node.from, node.to) : '';
    const names = new Map();
    const classes = new Map();
    const instances = new Map();

    function describe(node, label, type) {
        const params = node.getChild('ParamList');
        const line = source.slice(0, node.from).split('\n').length;
        const args = params?.getChildren('VariableDefinition').map(text) ?? [];
        return { label, type, params: args, detail: (text(params) || type) + ' · line ' + line };
    }

    for (let node = tree.topNode.firstChild; node; node = node.nextSibling) {
        const label = text(node.getChild('VariableDefinition'));
        if (!label) continue;
        const arrow = node.getChild('ArrowFunction');
        if (node.name === 'FunctionDeclaration' || arrow) {
            names.set(label, describe(arrow ?? node, label, 'function'));
        } else if (node.name === 'ClassDeclaration') {
            const members = new Map();
            classes.set(label, members);
            names.set(label, describe(node, label, 'class'));
            for (const method of node.getChild('ClassBody')?.getChildren('MethodDeclaration') ?? []) {
                const key = text(method.getChild('PropertyDefinition'));
                if (key === 'constructor') names.set(label, describe(method, label, 'class'));
                else members.set(key, describe(method, key, 'method'));
                method.cursor().iterate(({ node }) => {
                    if (node.name !== 'AssignmentExpression') return;
                    const target = node.firstChild;
                    if (target?.firstChild?.name !== 'this') return;
                    const field = text(target.getChild('PropertyName'));
                    if (field) members.set(field, { label: field, type: 'property' });
                });
            }
        } else {
            names.set(label, describe(node, label, 'variable'));
            const creation = node.getChild('NewExpression');
            if (creation) instances.set(label, text(creation.getChild('VariableName')));
        }
    }

    function members(receiver) {
        const name = text(receiver);
        const type = instances.get(name) ?? text(receiver?.getChild('VariableName'));
        if (classes.has(type)) return [...classes.get(type).values()];
        if (Object.hasOwn(constructors, type)) return properties(constructors[type].prototype);
        if (Object.hasOwn(libraries, name)) return properties(libraries[name]);
        if (Object.hasOwn(constructors, name)) return properties(constructors[name]);
        return [];
    }

    let node = tree.resolveInner(source.length, -1);
    if (signature) {
        while (node && node.name !== 'ArgList') node = node.parent;
        if (!node) return [];
        const callee = node.prevSibling;
        const active = node.getChildren(',').length;
        const name = text(callee);
        if (name === 'Date' && !names.has(name) && node.parent.name === 'NewExpression') {
            return [{ prefix: 'new Date(', params: active ? dateParams : ['value?'], suffix: ')', active }];
        }
        const entry = callee?.name === 'MemberExpression'
            ? members(callee.firstChild).find(item => item.label === text(callee.lastChild))
            : names.get(name);
        return entry?.params ? [{ prefix: entry.label + '(', params: entry.params, suffix: ')', active }] : [];
    }

    if (node.parent?.name === 'MemberExpression') return members(node.parent.firstChild);
    const construct = /\bnew\s+[\w$]*$/.test(source);
    for (const label of Object.keys(constructors)) {
        if (!names.has(label)) names.set(label, { label, type: 'class', boost: -label.length });
    }
    if (construct) return [...names.values()].filter(item => item.type === 'class');
    for (const label of Object.keys(libraries)) {
        if (!names.has(label)) names.set(label, { label, type: 'namespace', boost: 1 });
    }
    for (const label of keywords.split(' ')) names.set(label, { label, type: 'keyword' });
    return [...names.values()];
}
