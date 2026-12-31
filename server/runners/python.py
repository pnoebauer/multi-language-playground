import ast
import contextlib
import io
import json
import sys
import traceback

result_fd = int(sys.argv.pop(1)) if len(sys.argv) > 1 else 1
events = []
RECORDER = "<playground.record>"


def add(line, text, *, error=False):
    frame = sys._getframe(1)
    while frame and frame.f_code.co_filename != "<playground>":
        frame = frame.f_back
    if line is None:
        if not frame:
            return False
        line = frame.f_lineno
    while frame and frame.f_back and frame.f_back.f_code.co_filename == "<playground>":
        frame = frame.f_back
    events.append(dict(line=line, call=frame.f_lineno if frame else line, text=text, error=error))
    return True


def record(line, value, call=False):
    if not call or value is not None:
        add(line, repr(value))


def tracked_print(*args, sep=" ", end="\n", file=None, flush=False):
    if file not in (None, sys.stdout):
        return print(*args, sep=sep, end=end, file=file, flush=flush)
    buf = io.StringIO()
    print(*args, sep=sep, end="", file=buf)
    line = sys._getframe(1).f_lineno
    add(line, buf.getvalue())


class Output:
    def __init__(self, stream):
        self.stream = stream

    def __getattr__(self, name):
        return getattr(self.stream, name)

    def write(self, text):
        if not isinstance(text, str):
            raise TypeError("write() argument must be str")
        if text and not add(None, text):
            return self.stream.write(text)
        return len(text)


class ShowExpressions(ast.NodeTransformer):
    def __init__(self, tree):
        self.docstrings = {
            node.body[0]
            for node in ast.walk(tree)
            if isinstance(
                node, (ast.Module, ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)
            )
            and ast.get_docstring(node) is not None
        }

    def visit_Expr(self, node):
        if node in self.docstrings or isinstance(node.value, (ast.Yield, ast.YieldFrom)):
            return self.generic_visit(node)

        if isinstance(node.value, ast.Call):
            func = node.value.func
            if isinstance(func, ast.Name) and func.id == "print":
                return self.generic_visit(node)

        expression = self.visit(node.value)
        call = ast.Call(
            func=ast.Name(id=RECORDER, ctx=ast.Load()),
            args=[
                ast.Constant(node.lineno),
                expression,
                ast.Constant(isinstance(node.value, ast.Call)),
            ],
            keywords=[],
        )
        return ast.copy_location(ast.Expr(value=call), node)


def report_error():
    exc = sys.exc_info()[1]
    frames = [f for f in traceback.extract_tb(exc.__traceback__) if f.filename == "<playground>"]
    message = str(exc) or ("iterator exhausted" if isinstance(exc, StopIteration) else "")
    events.append(dict(line=frames[-1].lineno, call=frames[0].lineno,
                       text=f"{type(exc).__name__}: {message}".rstrip(), error=True))


def allow_recovery(tree):
    for index, stmt in enumerate(tree.body):
        if index == 0 and ast.get_docstring(tree) is not None:
            continue
        if isinstance(stmt, ast.ImportFrom) and stmt.module == "__future__":
            continue
        report = ast.Call(ast.Name("<playground.error>", ast.Load()), [], [])
        handler = ast.ExceptHandler(ast.Name("<playground.exception>", ast.Load()), None, [ast.Expr(report)])
        tree.body[index] = ast.copy_location(ast.Try([stmt], [handler], [], []), stmt)


sections = json.load(sys.stdin)
scope = {"<playground.error>": report_error, "<playground.exception>": Exception, RECORDER: record, "print": tracked_print, "__name__": "__main__"}

for section in sections:
    start = section["start"]
    stderr_buffer = io.StringIO()
    try:
        tree = ast.parse(section["code"], filename="<playground>")
        ast.increment_lineno(tree, start - 1)
    except SyntaxError as exc:
        add(start + (exc.lineno or 1) - 1, f"SyntaxError: {exc.msg} (section stopped)", error=True)
        continue

    try:
        # Let Python keep the module docstring in place for future imports.
        if ast.get_docstring(tree) is not None:
            record(tree.body[0].lineno, ast.get_docstring(tree, clean=False))
        tree = ShowExpressions(tree).visit(tree)
        allow_recovery(tree)
        ast.fix_missing_locations(tree)
        with contextlib.redirect_stdout(Output(sys.stdout)), contextlib.redirect_stderr(stderr_buffer):
            exec(compile(tree, "<playground>", "exec"), scope, scope)
    except SyntaxError as exc:
        add(exc.lineno or start, f"SyntaxError: {exc.msg} (section stopped)", error=True)
    except BaseException as exc:
        tb = traceback.extract_tb(exc.__traceback__)
        line = next(
            (
                frame.lineno
                for frame in reversed(tb)
                if frame.filename == "<playground>"
            ),
            start,
        )
        add(line, f"{type(exc).__name__}: {exc}", error=True)

    if stderr_buffer.getvalue():
        add(start, stderr_buffer.getvalue().rstrip())

with open(result_fd, "w", encoding="utf-8", closefd=False) as result:
    json.dump({"events": events}, result, ensure_ascii=False)
