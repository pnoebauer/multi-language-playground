import ast
import contextlib
import io
import json
import sys
import traceback

outputs = {}


def record(line, value):
    outputs.setdefault(line, []).append(repr(value))


def tracked_print(*args, sep=" ", end="\n", file=None, flush=False):
    if file not in (None, sys.stdout):
        return print(*args, sep=sep, end=end, file=file, flush=flush)
    buf = io.StringIO()
    print(*args, sep=sep, end="", file=buf)
    line = sys._getframe(1).f_lineno
    outputs.setdefault(line, []).extend(buf.getvalue().splitlines() or [""])


class ShowExpressions(ast.NodeTransformer):
    def __init__(self, tree):
        self.docstrings = {
            node.body[0] for node in ast.walk(tree)
            if isinstance(node, (ast.Module, ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef))
            and ast.get_docstring(node) is not None
        }

    def visit_Expr(self, node):
        if node in self.docstrings:
            return self.generic_visit(node)

        if isinstance(node.value, ast.Call):
            func = node.value.func
            if isinstance(func, ast.Name) and func.id == "print":
                return self.generic_visit(node)

        expression = self.visit(node.value)
        call = ast.Call(
            func=ast.Name(id="__record", ctx=ast.Load()),
            args=[ast.Constant(node.lineno), expression],
            keywords=[],
        )
        return ast.copy_location(ast.Expr(value=call), node)


sections = json.load(sys.stdin)
scope = {"__record": record, "print": tracked_print, "__name__": "__main__"}

for section in sections:
    start = section["start"]
    stderr_buffer = io.StringIO()
    try:
        tree = ast.parse(section["code"], filename="<playground>")
        ast.increment_lineno(tree, start - 1)
    except SyntaxError as exc:
        outputs.setdefault(start + (exc.lineno or 1) - 1, []).append(f"SyntaxError: {exc.msg}")
        continue

    try:
        # Let Python keep the module docstring in place for future imports.
        if ast.get_docstring(tree) is not None:
            record(tree.body[0].lineno, ast.get_docstring(tree, clean=False))
        tree = ShowExpressions(tree).visit(tree)
        ast.fix_missing_locations(tree)
        with contextlib.redirect_stderr(stderr_buffer):
            exec(compile(tree, "<playground>", "exec"), scope, scope)
    except SyntaxError as exc:
        outputs.setdefault(exc.lineno or start, []).append(f"SyntaxError: {exc.msg}")
    except BaseException as exc:
        tb = traceback.extract_tb(exc.__traceback__)
        line = next(
            (frame.lineno for frame in reversed(tb) if frame.filename == "<playground>"), start
        )
        outputs.setdefault(line, []).append(f"{type(exc).__name__}: {exc}")

    if stderr_buffer.getvalue():
        outputs.setdefault(start, []).append(stderr_buffer.getvalue().rstrip())

print(json.dumps({"outputs": outputs}, ensure_ascii=False))
