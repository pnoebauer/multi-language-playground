import { syntaxTree } from '@codemirror/language';
import { EditorView } from '@codemirror/view';

export function definition(state, pos) {
    const tree = syntaxTree(state);
    const name = tree.resolveInner(pos, 1);
    if (name.name !== 'VariableName' || name.parent.name !== 'CallExpression') return;
    const statement = name.parent.parent;
    if (statement.name !== 'ExpressionStatement') return;
    const script = statement.parent;
    if (script.name !== 'Script') return;

    const text = state.sliceDoc(name.from, name.to);
    let target;
    for (let section = tree.topNode.firstChild; section; section = section.nextSibling) {
        if (section.type !== script.type) continue;
        for (let node = section.firstChild; node && node.from < statement.from; node = node.nextSibling) {
            const declaration = node.getChild('FunctionDefinition') ?? node;
            const id = declaration.name === 'FunctionDefinition'
                ? declaration.getChild('VariableName') : declaration.getChild('VariableDefinition');
            if (id && state.sliceDoc(id.from, id.to) === text) target = id;
        }
    }
    return target;
}

export const goToDefinition = EditorView.domEventHandlers({
    mousedown(event, view) {
        if (event.button !== 0 || !event.metaKey) return false;
        const pos = view.posAtCoords(event);
        if (pos == null) return false;
        const target = definition(view.state, pos);
        if (!target) return false;
        view.dispatch({ selection: { anchor: target.from, head: target.to }, scrollIntoView: true });
        view.focus();
        return true;
    },
});
