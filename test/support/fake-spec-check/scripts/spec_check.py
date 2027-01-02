"""Stands in for spec-check's script where it is not installed: the same commands, exit codes and output,
with far simpler rules. A change is due a read unless a commit of this branch records a read of it with
exactly its present files. A line `ERROR` in a file under openspec/ is an error, and a record the branch edits is due a read of its
own when no open change touches its capability."""
import argparse, json, re, subprocess, sys

p = argparse.ArgumentParser()
p.add_argument("command")
p.add_argument("targets", nargs="*")
p.add_argument("--repo")
p.add_argument("--base")
p.add_argument("--ref")
p.add_argument("--read")
p.add_argument("--json", action="store_true")
p.add_argument("--report", action="append", default=[])
p.add_argument("--amended", default="0")
p.add_argument("--open", default="0")
a = p.parse_args()


def git(*args):
    return subprocess.run(["git", "-C", a.repo, *args], check=True, capture_output=True, text=True).stdout


def files(tree, under="openspec/"):
    return dict(reversed(line.split(" ", 2)[2].split("\t")) for line in git("ls-tree", "-r", tree, "--", under).splitlines())


def changes(held):
    return sorted({q.split("/")[2] for q in held if q.startswith("openspec/changes/") and q.split("/")[2] != "archive"})


def part(held, unit):
    return {q: b for q, b in held.items() if q == unit or q.startswith(f"openspec/changes/{unit}/")}


def read_already(unit, held):
    for commit in git("rev-list", "HEAD").split():
        value = git("log", "-1", "--format=%(trailers:key=Spec-check,valueonly)", commit)
        m = re.search(r"; read by a fresh subagent: ([^;]*);", value)
        if m and unit in m.group(1).split(", ") and part(files(commit), unit) == part(held, unit):
            return True
    return False


if a.command == "records":
    touched = [q.split("/")[4] for q in files(a.ref) if q.startswith(f"openspec/changes/{a.targets[0]}/specs/")]
    found = [q for q in files(a.ref) if q.endswith("/decisions.md") and q.split("/")[2] in touched]
    print("\n".join(f"{q}  (a capability it touches)" for q in found) or "none")
    sys.exit(0)

if a.command == "check":
    found = []
    for path in files(a.ref):
        lines = git("show", f"{a.ref}:{path}").splitlines()
        name = path.split("/")[2] if path.startswith("openspec/changes/") else "specs"
        if name in a.targets:
            found += [{"severity": "error", "kind": "fake", "path": path, "line": n, "message": "says ERROR"}
                      for n, line in enumerate(lines, 1) if line == "ERROR"]
            found += [{"severity": "check", "kind": "fake", "path": path, "line": n, "message": "says CHECK"}
                      for n, line in enumerate(lines, 1) if line == "CHECK"]
    print(json.dumps({"findings": found}))
    sys.exit(1 if any(f["severity"] == "error" for f in found) else 0)

tree = git("write-tree").strip()
now = files(tree)
start = files(git("merge-base", "HEAD", a.base).strip())
open_ = changes(now)
touched = {q.split("/")[4] for q in now if re.match(r"openspec/changes/(?!archive/)[^/]+/specs/", q)}
units = [c for c in open_ if part(now, c) != part(start, c)]
units += [q for q in {**start, **now} if q.startswith("openspec/specs/") and q.endswith("/decisions.md")
          and q.split("/")[2] not in touched and now.get(q) != start.get(q)]
due = [u for u in units if not read_already(u, now)]
if not git("diff", "--cached", "--name-only", "HEAD", "--", "openspec") and not due:
    sys.exit("nothing staged, so this commit needs no Spec-check trailer")
reports = dict(r.split("=", 1) for r in a.report)
missing = [u for u in due if "/" not in u and u not in reports]
if missing:
    print("not signed. No --report gives the read of:\n" + "".join(f"  {u}\n" for u in missing), file=sys.stderr)
    sys.exit(3)
if any("ERROR" in git("show", f"{tree}:{q}").splitlines() for u in due for q in part(now, u)):
    print("an error")
    sys.exit("not signed. Fix the errors and sign again")
for name, path in reports.items():
    refused = [line for line in open(path, encoding="utf-8").read().splitlines() if "REFUSED" in line]
    if refused:
        sys.exit(f"not signed: a line strays from the layout: {refused[0]}")
read = f"read by a fresh subagent: {', '.join(due)}; {a.amended} amended, {a.open} open" if due else "no read due"
print(f"\nSpec-check: \u2713 {tree[:12]} 0 errors, 0 checks; validate passed; {read}")
