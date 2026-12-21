import json
import sys

import jedi


def signatures(script):
    for sig in script.get_signatures()[:1]:
        yield dict(prefix=sig.name + '(', params=[p.to_string() for p in sig.params],
                   suffix=')' + sig.to_string().rsplit(')', 1)[-1],
                   active=sig.index)


def complete(script):
    for index, item in enumerate(script.complete()):
        kind = {'statement': 'variable', 'instance': 'variable'}.get(item.type, item.type)
        if kind == 'function' and item.parent().type == 'class':
            kind = 'method'
        option = dict(label=item.name, type=kind, detail='' if kind == 'keyword' else kind)
        if kind in ('method', 'function', 'class') and index < 12 and item.get_completion_prefix_length():
            calls = item.get_signatures()
            if calls:
                option['detail'] = '(' + ', '.join(p.name for p in calls[0].params) + ')'
        if item.line and item.module_path is None:
            option['detail'] += f' · line {item.line}'
        yield option


request = json.load(sys.stdin)
script = jedi.Script(request['source'])
print(json.dumps(list(signatures(script) if request['signature'] else complete(script))))
