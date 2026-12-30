"""Aggregates only: program/subcommand names, tool names, sizes and token counts. Never prints arguments or content."""
import collections, json, os, pathlib, re, shlex

home = pathlib.Path.home()
root = home / ".claude" / "projects"
# Carpetas de trabajo que se agrupan sin nombre, p. ej. WORK_DIRS="a|b".
WORK = re.compile(r"-workspace-(" + os.environ.get("WORK_DIRS", "(?!)") + r")-")
SAFE = re.compile(r"^[a-z][a-z0-9:_.-]{0,24}$")
KNOWN = {"git", "yarn", "npm", "npx", "pnpm", "devbooster", "rigorkit", "qagate", "docker", "gh", "cargo",
         "node", "python3", "python", "tsc", "jest", "eslint", "make", "aws", "cdk", "uv", "pip", "codex",
         "ls", "cat", "grep", "rg", "find", "sed", "awk", "head", "tail", "wc", "curl", "echo", "for", "cd",
         "cp", "mv", "rm", "mkdir", "chmod", "sleep", "diff", "sort", "jq", "printf", "which", "test"}
NOARG = {"ls", "cat", "grep", "rg", "find", "sed", "awk", "head", "tail", "wc", "curl", "echo", "for", "cp",
         "mv", "rm", "mkdir", "chmod", "sleep", "diff", "sort", "jq", "printf", "which", "test", "node", "python3", "python"}


def key(command):
    first = re.sub(r"^\s*(cd\s+[^;&\n]+(&&|;|\n)\s*)+", "", command)
    try:
        parts = shlex.split(first.split("\n")[0], posix=True)
    except ValueError:
        parts = first.split()
    while parts and re.match(r"^[A-Za-z_][A-Za-z0-9_]*=", parts[0]):
        parts = parts[1:]
    if not parts:
        return "other"
    program = os.path.basename(parts[0])
    if program in ("R", "$R", "$HOME") or parts[0].endswith("/rigorkit"):
        program = "rigorkit"
    if program not in KNOWN:
        return "other"
    if program in NOARG or len(parts) < 2 or not SAFE.match(parts[1]):
        return program
    words = [program, parts[1]]
    if program in ("rigorkit", "devbooster", "yarn") and len(parts) > 2 and parts[1] in ("script", "run", "code", "git", "brain") and SAFE.match(parts[2]):
        words.append(parts[2])
    return " ".join(words)


def size(content):
    if isinstance(content, str):
        return len(content)
    if isinstance(content, list):
        return sum(len(part.get("text", "")) for part in content if isinstance(part, dict))
    return 0


bash = collections.defaultdict(lambda: [0, 0, 0])   # calls, chars, errors
tools = collections.defaultdict(lambda: [0, 0])
projects = collections.defaultdict(collections.Counter)
rereads = collections.Counter()
big = collections.Counter()
done_ids = set()
kinds = collections.defaultdict(lambda: [0, 0])


def kind(path):
    if "/.claude/skills/" in path or "/.agents/skills/" in path or path.endswith("SKILL.md"):
        return "skills"
    if "/specs/" in path or path.startswith("specs/"):
        return "specs/ (spec, plan, tasks, capabilities)"
    if "/vault/" in path or "obsidian" in path:
        return "vault"
    if "/.claude/" in path or "tool-results" in path or "/tmp/" in path:
        return "temporales y salidas guardadas"
    if re.search(r"(test|spec)\.[tj]sx?$", path) or "__tests__" in path:
        return "tests"
    ext = os.path.splitext(path)[1].lower()
    if ext in (".ts", ".tsx", ".js", ".jsx", ".mjs", ".py", ".rs", ".go", ".sh", ".css", ".java"):
        return "codigo"
    if ext in (".json", ".yaml", ".yml", ".toml", ".lock"):
        return "config y lockfiles"
    if ext == ".md":
        return "otros markdown"
    return "otros"

for folder in sorted(root.iterdir()):
    name = folder.name
    if "-workspace-" not in name:
        continue
    if WORK.search(name):
        label = "trabajo"
    else:
        label = name.split("-workspace-personal-")[-1]
    for transcript in folder.glob("**/*.jsonl"):
        pending, seen_reads, seen_usage = {}, collections.Counter(), set()
        projects[label]["subagentes" if "subagents" in transcript.parts else "sesiones"] += 1
        with transcript.open(errors="replace") as handle:
            for line in handle:
                try:
                    entry = json.loads(line)
                except ValueError:
                    continue
                message = entry.get("message")
                if not isinstance(message, dict):
                    continue
                usage = message.get("usage")
                if usage and message.get("id") not in seen_usage:
                    seen_usage.add(message.get("id"))
                    for field in ("input_tokens", "output_tokens", "cache_read_input_tokens", "cache_creation_input_tokens"):
                        projects[label][field] += usage.get(field) or 0
                content = message.get("content")
                if not isinstance(content, list):
                    continue
                for block in content:
                    if not isinstance(block, dict):
                        continue
                    if block.get("type") == "tool_use":
                        if block.get("id") in done_ids:
                            continue
                        done_ids.add(block.get("id"))
                        tool = block.get("name", "?")
                        if tool.startswith("mcp__"):
                            tool = "mcp:" + tool.split("__")[1][:20]
                        data = block.get("input") or {}
                        command = key(data.get("command", "")) if tool == "Bash" else None
                        paths = []
                        if tool == "Read" and data.get("file_path"):
                            paths = [data["file_path"]]
                        elif command in ("cat", "sed"):
                            paths = [w for w in re.findall(r"[\w@~./-]+\.[A-Za-z]{1,5}", data.get("command", "")) if not re.match(r"^\d", w)][:8]
                        pending[block.get("id")] = (tool, command, sorted({kind(x) for x in paths}))
                        if tool == "Read" and data.get("file_path"):
                            mark = (data.get("file_path"), data.get("offset"), data.get("limit"))
                            seen_reads[mark] += 1
                    elif block.get("type") == "tool_result":
                        tool, command, read_kinds = pending.pop(block.get("tool_use_id"), (None, None, []))
                        if not tool:
                            continue
                        chars = size(block.get("content"))
                        for k in read_kinds:
                            kinds[k][0] += 1
                            kinds[k][1] += chars // len(read_kinds)
                        tools[tool][0] += 1
                        tools[tool][1] += chars
                        if command:
                            bash[command][0] += 1
                            bash[command][1] += chars
                            bash[command][2] += bool(block.get("is_error"))
                        if chars > 10000:
                            big[command or tool] += 1
        rereads["lecturas repetidas del mismo rango en una sesion"] += sum(n - 1 for n in seen_reads.values() if n > 1)
        rereads["lecturas totales"] += sum(seen_reads.values())

print("## Por proyecto (tokens en millones)")
for label, c in sorted(projects.items(), key=lambda kv: -kv[1]["cache_read_input_tokens"])[:14]:
    print(f"- {label}: sesiones {c['sesiones']}, subagentes {c['subagentes']}, entrada {c['input_tokens']/1e6:.2f}, salida {c['output_tokens']/1e6:.2f}, "
          f"cache leida {c['cache_read_input_tokens']/1e6:.0f}, cache escrita {c['cache_creation_input_tokens']/1e6:.1f}")
print("\n## Herramientas: llamadas y miles de caracteres devueltos")
for tool, (calls, chars) in sorted(tools.items(), key=lambda kv: -kv[1][1])[:16]:
    print(f"- {tool}: {calls} llamadas, {chars//1000}k")
print("\n## Bash por programa: llamadas, miles de caracteres, errores")
for command, (calls, chars, errors) in sorted(bash.items(), key=lambda kv: -kv[1][1])[:35]:
    print(f"- {command}: {calls}, {chars//1000}k, {errors}")
print("\n## Mas repetidos")
for command, (calls, chars, errors) in sorted(bash.items(), key=lambda kv: -kv[1][0])[:20]:
    print(f"- {command}: {calls}")
print("\n## Salidas de mas de 10k caracteres")
for name, count in big.most_common(12):
    print(f"- {name}: {count}")
print("\n## Relecturas")
for name, count in rereads.items():
    print(f"- {name}: {count}")
print("\n## Que se lee (Read, cat, sed): veces y miles de caracteres")
for name, (calls, chars) in sorted(kinds.items(), key=lambda kv: -kv[1][1]):
    print(f"- {name}: {calls}, {chars//1000}k")
