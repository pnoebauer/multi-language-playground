# import ast
# import contextlib
# import io
# import json
# import sys
# import traceback

# outputs = {}


# def record(line, value):
#     outputs.setdefault(line, []).append(repr(value))


# class ShowExpressions(ast.NodeTransformer):
#     def visit_Expr(self, node):
#         # Preserve module/function/class docstrings.
#         if isinstance(node.value, ast.Constant) and isinstance(node.value.value, str):
#             return self.generic_visit(node)

#         # print() is captured by the redirected stdout, not shown twice.
#         if isinstance(node.value, ast.Call):
#             func = node.value.func
#             if isinstance(func, ast.Name) and func.id == "print":
#                 return self.generic_visit(node)

#         expression = self.visit(node.value)
#         call = ast.Call(
#             func=ast.Name(id="__record", ctx=ast.Load()),
#             args=[ast.Constant(node.lineno), expression],
#             keywords=[],
#         )
#         return ast.copy_location(ast.Expr(value=call), node)


# source = sys.stdin.read()
# stdout_buffer = io.StringIO()
# stderr_buffer = io.StringIO()

# try:
#     tree = ast.parse(source, filename="<playground>")
#     tree = ShowExpressions().visit(tree)
#     ast.fix_missing_locations(tree)

#     scope = {"__record": record, "__name__": "__main__"}
#     with contextlib.redirect_stdout(stdout_buffer), contextlib.redirect_stderr(
#         stderr_buffer
#     ):
#         exec(compile(tree, "<playground>", "exec"), scope, scope)

# except SyntaxError as exc:
#     outputs.setdefault(exc.lineno or 1, []).append(f"SyntaxError: {exc.msg}")
# except BaseException as exc:
#     tb = traceback.extract_tb(exc.__traceback__)
#     line = next(
#         (frame.lineno for frame in reversed(tb) if frame.filename == "<playground>"), 1
#     )
#     outputs.setdefault(line, []).append(f"{type(exc).__name__}: {exc}")

# captured = stdout_buffer.getvalue()
# if captured:
#     for output_line in captured.rstrip("\n").splitlines():
#         outputs.setdefault(1, []).append(output_line)

# captured_errors = stderr_buffer.getvalue()
# if captured_errors:
#     outputs.setdefault(1, []).append(captured_errors.rstrip())

# print(json.dumps({"outputs": outputs}, ensure_ascii=False))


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
    def visit_Expr(self, node):
        # Preserve module/function/class docstrings.
        if isinstance(node.value, ast.Constant) and isinstance(node.value.value, str):
            return self.generic_visit(node)

        # print() is captured by tracked_print, not shown twice.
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


source = sys.stdin.read()
stderr_buffer = io.StringIO()

try:
    tree = ast.parse(source, filename="<playground>")
    tree = ShowExpressions().visit(tree)
    ast.fix_missing_locations(tree)

    scope = {"__record": record, "print": tracked_print, "__name__": "__main__"}
    with contextlib.redirect_stderr(stderr_buffer):
        exec(compile(tree, "<playground>", "exec"), scope, scope)

except SyntaxError as exc:
    outputs.setdefault(exc.lineno or 1, []).append(f"SyntaxError: {exc.msg}")
except BaseException as exc:
    tb = traceback.extract_tb(exc.__traceback__)
    line = next(
        (frame.lineno for frame in reversed(tb) if frame.filename == "<playground>"), 1
    )
    outputs.setdefault(line, []).append(f"{type(exc).__name__}: {exc}")

captured_errors = stderr_buffer.getvalue()
if captured_errors:
    outputs.setdefault(1, []).append(captured_errors.rstrip())

print(json.dumps({"outputs": outputs}, ensure_ascii=False))
