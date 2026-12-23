#!/usr/bin/env python3
"""Garante o servidor do painel rodando e abre o painel numa nova aba do Chrome.

Uso: python3 launch.py [nome-do-prd] [--no-open] [--dry-run] [--root <pasta>] [--port <n>]
  nome-do-prd  trecho do nome da pasta do PRD; sem ele abre o PRD em andamento
  --no-open    sobe o servidor e só imprime o endereço
  --dry-run    não sobe nada e não abre nada: só mostra o que faria
"""
import hashlib
import http.client
import json
import os
import shutil
import subprocess
import sys
import time
from pathlib import Path
from urllib.parse import quote

sys.dont_write_bytecode = True  # não deixa __pycache__ dentro da skill

from prd_lib import build_all, find_root, pick_current, summarize

HERE = Path(__file__).resolve().parent
argv = sys.argv[1:]
has = lambda name: name in argv
value = lambda name: argv[argv.index(name) + 1] if name in argv and argv.index(name) + 1 < len(argv) else None
wanted = next((a for i, a in enumerate(argv) if not a.startswith("--") and (i == 0 or argv[i - 1] not in ("--root", "--port"))), None)


def fail(msg):
    print(msg, file=sys.stderr)
    sys.exit(2)


root = Path(value("--root")).resolve() if value("--root") else (
    find_root(os.environ.get("CLAUDE_PROJECT_DIR") or os.getcwd()) or find_root(os.getcwd()))
if not root:
    fail(f"Nenhum docs/**/prd_progress.json encontrado a partir de {os.getcwd()}. Use --root <pasta do projeto>.")

prds = build_all(root)
if not prds:
    fail(f"Nenhum PRD em {root / 'docs'}.")

if wanted:
    prd = next((p for p in prds if wanted.lower() in p["id"].lower()), None)
    if not prd:
        fail(f'Nenhum PRD com "{wanted}". Disponíveis: {", ".join(p["id"] for p in prds)}.')
else:
    prd = pick_current(prds) or prds[0]


def ping(port):
    """'ours' (nosso servidor, mesma raiz) | 'other' (nosso servidor, outra raiz) | 'free' | 'foreign'"""
    try:
        conn = http.client.HTTPConnection("127.0.0.1", port, timeout=0.8)
        conn.request("GET", "/__ping")
        body = json.loads(conn.getresponse().read())
        if body.get("app") != "prd-dashboard":
            return "foreign"
        return "ours" if body.get("root") == str(root) else "other"
    except ConnectionRefusedError:
        return "free"
    except (OSError, ValueError, http.client.HTTPException):
        return "foreign"


base_port = int(value("--port")) if value("--port") else 47000 + int.from_bytes(hashlib.sha1(str(root).encode()).digest()[:2], "big") % 1000


def ensure_server():
    for port in range(base_port, base_port + 20):
        state = ping(port)
        if state == "ours":
            return port, True
        if state != "free":
            continue
        if has("--dry-run"):
            return port, False
        subprocess.Popen([sys.executable, str(HERE / "server.py"), str(root), str(port)],
                         stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                         start_new_session=True)
        for _ in range(50):
            time.sleep(0.1)
            if ping(port) == "ours":
                return port, False
    fail("Não consegui subir o servidor do painel (portas ocupadas?).")


def open_in_chrome(url):
    def detach(cmd):
        subprocess.Popen(cmd, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                         start_new_session=True)

    if sys.platform == "darwin":
        detach(["open", "-a", "Google Chrome", url])
        return "Chrome"
    if sys.platform == "win32":
        detach(["cmd", "/c", "start", "", "chrome", url])
        return "Chrome"
    for binary in ("google-chrome-stable", "google-chrome", "chromium", "chromium-browser"):
        if shutil.which(binary):
            detach([binary, url])
            return binary
    detach(["xdg-open", url])
    return "navegador padrão (Chrome não encontrado)"


port, reused = ensure_server()
url = f"http://127.0.0.1:{port}/" + (f"?prd={quote(prd['id'])}" if wanted else "")
s = summarize(prd)
detalhes = ", ".join(f"{k}: {v}" for k, v in s["counts"].items())
estado = "não iniciado (--dry-run)" if has("--dry-run") else ("já estava rodando" if reused else "iniciado")

print(f"Painel: {url}")
print(f"PRD {'escolhido' if wanted else 'em andamento'}: {prd['id']} ({s['done']}/{s['total']} concluídas; {detalhes})")
print(f"Projeto: {root}")
print(f"Servidor: {estado} na porta {port}; encerra sozinho após 10 min sem nenhuma aba aberta.")
if has("--dry-run") or has("--no-open"):
    print(f"Navegador: não aberto ({'--dry-run' if has('--dry-run') else '--no-open'}).")
else:
    print(f"Navegador: nova aba aberta em {open_in_chrome(url)}.")
