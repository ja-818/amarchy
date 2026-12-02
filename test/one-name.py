# Each name amarchy's Python defines at its top level (a constant, a
# function, a class) is defined once. A second one replaces the first
# everywhere, silently: two MISSION_TOLD once put the streak's reminder in
# the folder where agents' missions keep what they were told, and from then
# on no agent heard its mission was done, an error logged every second.
# Without a browser.
#
#   python3 test/one-name.py        exits 0 when every check passed

import ast, collections, sys
from pathlib import Path

root = Path(__file__).resolve().parent.parent
failed = []
def check(ok, what):
    print(f"  {'ok  ' if ok else 'FAIL'} {what}")
    if not ok:
        failed.append(what)


def top_names(tree):
    """name -> the lines that define it, at the top level (one in an if or a
    try is an alternative, not a second one)."""
    def bound(t):       # (X = ..., X, Y = ...; not X["k"] = ..., which changes X)
        if isinstance(t, ast.Name):
            return [t.id]
        if isinstance(t, (ast.Tuple, ast.List)):
            return [n for e in t.elts for n in bound(e)]
        return bound(t.value) if isinstance(t, ast.Starred) else []
    seen = collections.defaultdict(list)
    for node in tree.body:
        names = []
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)):
            names = [node.name]
        elif isinstance(node, ast.Assign):
            names = [n for t in node.targets for n in bound(t)]
        elif isinstance(node, ast.AnnAssign):
            names = bound(node.target)
        for n in names:
            seen[n].append(node.lineno)
    return seen


# This test sees one when there is one.
twice = top_names(ast.parse("A = 1\ndef f(): pass\nB = {}\nB['k'] = 1\nA, C = 2, 3\ntry:\n    import x\nexcept ImportError:\n    x = None\n"))
check([n for n, ls in twice.items() if len(ls) > 1] == ["A"],
      f"a name defined twice is seen; one changed in place, or an import's fallback, isn't ({dict(twice)})")

for f in sorted(p for p in (root / "bin").iterdir() if p.is_file()):
    try:
        text = f.read_text()
    except UnicodeDecodeError:
        continue
    if not (f.suffix == ".py" or text.startswith("#!") and "python" in text.splitlines()[0]):
        continue
    dup = {n: ls for n, ls in top_names(ast.parse(text, str(f))).items() if len(ls) > 1}
    check(not dup, f"{f.relative_to(root)}: each name defined once" + (f" (twice: {', '.join(f'{n} at lines {ls}' for n, ls in sorted(dup.items()))})" if dup else ""))

if failed:
    print(f"\n{len(failed)} failed:\n  " + "\n  ".join(failed))
    sys.exit(1)
print("\nall passed")
