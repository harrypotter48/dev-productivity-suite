# Línea base, 2026-12-29 (sin nombres de proyecto)

Caracteres devueltos, no tokens.

## Herramientas: llamadas y miles de caracteres devueltos
- Bash: 9058 llamadas, 23400k
- Read: 3431 llamadas, 17166k
- Grep: 1635 llamadas, 3243k
- mcp:Claude_Browser: 1277 llamadas, 1755k
- WebFetch: 354 llamadas, 1670k
- WebSearch: 152 llamadas, 580k
- mcp:visualize: 23 llamadas, 523k
- Glob: 278 llamadas, 440k
- mcp:ccd_turn: 2653 llamadas, 285k
- Agent: 255 llamadas, 272k
- Write: 620 llamadas, 120k
- AskUserQuestion: 173 llamadas, 50k
- Edit: 195 llamadas, 49k
- SearchPlugins: 1 llamadas, 23k
- SubagentHandback: 264 llamadas, 16k
- mcp:terminal: 17 llamadas, 14k

## Bash por programa: llamadas, miles de caracteres, errores
- cat: 1519, 8110k, 78
- sed: 1344, 4541k, 75
- grep: 1157, 2288k, 70
- ls: 625, 1745k, 69
- python3: 1418, 1296k, 63
- other: 750, 1075k, 47
- for: 170, 777k, 9
- git grep: 170, 489k, 3
- find: 185, 397k, 11
- wc: 81, 335k, 1
- git ls-files: 70, 313k, 6
- node: 163, 240k, 11
- rigorkit script git-compact: 107, 216k, 12
- head: 41, 161k, 4
- mkdir: 162, 141k, 8
- cd: 49, 100k, 0
- git add: 155, 95k, 11
- git status: 62, 82k, 13
- git diff: 30, 60k, 3
- git switch: 22, 60k, 4
- rigorkit script test-summary: 44, 57k, 5
- cp: 44, 54k, 1
- echo: 41, 53k, 3
- rigorkit script code-context: 41, 53k, 7
- git branch: 31, 46k, 3
- rigorkit script spec-status: 14, 39k, 1
- tail: 26, 39k, 0
- curl: 44, 38k, 1
- docker exec: 35, 33k, 0
- git checkout: 13, 29k, 0
- rigorkit script deferred: 11, 27k, 0
- rm: 33, 22k, 1
- awk: 9, 21k, 0
- which: 14, 20k, 1
- git fetch: 14, 18k, 1

## Mas repetidos
- cat: 1519
- python3: 1418
- sed: 1344
- grep: 1157
- other: 750
- ls: 625
- find: 185
- for: 170
- git grep: 170
- node: 163
- mkdir: 162
- git add: 155
- rigorkit script git-compact: 107
- wc: 81
- git ls-files: 70
- git status: 62
- cd: 49
- curl: 44
- rigorkit script test-summary: 44
- cp: 44

## Salidas de mas de 10k caracteres
- Read: 455
- cat: 324
- sed: 92
- Grep: 49
- WebFetch: 46
- ls: 33
- for: 26
- grep: 24
- python3: 22
- other: 21
- mcp:Claude_Browser: 18
- mcp:visualize: 10

## Relecturas
- lecturas repetidas del mismo rango en una sesion: 143
- lecturas totales: 3431

## Que se lee (Read, cat, sed): veces y miles de caracteres
- codigo: 3622, 13943k
- otros: 1501, 3359k
- specs/ (spec, plan, tasks, capabilities): 607, 3199k
- otros markdown: 599, 3163k
- temporales y salidas guardadas: 654, 2743k
- tests: 629, 2200k
- config y lockfiles: 389, 749k
- vault: 34, 168k
- skills: 70, 164k
