#!/usr/bin/env python3
"""Servidor local do painel de PRDs. Somente leitura, só em 127.0.0.1, só biblioteca padrão.

Uso: python3 server.py <raiz-do-projeto> <porta>
Lê sempre <raiz-do-projeto>/docs. Encerra sozinho depois de 10 minutos sem nenhuma requisição
(a página consulta a cada 1 s).

Segurança: só atende Host 127.0.0.1/localhost (contra DNS rebinding) e só entrega arquivos .md e
.json de dentro de <raiz-do-projeto>/docs.
"""
import json
import os
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

sys.dont_write_bytecode = True  # não deixa __pycache__ dentro da skill

from prd_lib import build_all, pick_current

HERE = Path(__file__).resolve().parent
HTML = HERE.parent / "assets" / "index.html"
ROOT = Path(sys.argv[1] if len(sys.argv) > 1 else os.getcwd()).resolve()
PORT = int(sys.argv[2]) if len(sys.argv) > 2 else 0
IDLE_SECONDS = 10 * 60

try:
    DOCS_REAL = (ROOT / "docs").resolve(strict=True)
except OSError:
    DOCS_REAL = None
last_hit = time.time()


def read_doc(rel):
    """Só entrega .md e .json de dentro de <raiz>/docs (resolvendo symlinks)."""
    if DOCS_REAL is None or not rel.endswith((".md", ".json")):
        return None
    try:
        real = (ROOT / rel).resolve(strict=True)
        if DOCS_REAL not in real.parents:
            return None
        return real.read_text(errors="replace")
    except (OSError, ValueError):
        return None


class Handler(BaseHTTPRequestHandler):
    def send(self, code, body, ctype="application/json"):
        data = body.encode() if isinstance(body, str) else body
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        global last_hit
        last_hit = time.time()
        if (self.headers.get("Host") or "").lower() not in (f"127.0.0.1:{PORT}", f"localhost:{PORT}"):
            return self.send(403, json.dumps({"error": "host não permitido"}))
        url = urlparse(self.path)
        try:
            if url.path == "/":
                return self.send(200, HTML.read_bytes(), "text/html; charset=utf-8")
            if url.path == "/__ping":
                return self.send(200, json.dumps({"app": "prd-dashboard", "root": str(ROOT)}))
            if url.path == "/api/prds":
                prds = build_all(ROOT)
                cur = pick_current(prds)
                return self.send(200, json.dumps({"root": str(ROOT), "current": cur["id"] if cur else None, "prds": prds}))
            if url.path == "/api/file":
                text = read_doc(parse_qs(url.query).get("p", [""])[0])
                return self.send(404, "not found", "text/plain") if text is None else self.send(200, text, "text/plain; charset=utf-8")
            if url.path == "/favicon.ico":
                return self.send(204, "", "image/x-icon")
            self.send(404, "not found", "text/plain")
        except Exception as e:  # noqa: BLE001 - qualquer falha vira 500 sem derrubar o servidor
            self.send(500, json.dumps({"error": str(e)}))

    def log_message(self, *args):
        pass


def watch_idle():
    while True:
        time.sleep(30)
        if time.time() - last_hit > IDLE_SECONDS:
            os._exit(0)


if __name__ == "__main__":
    try:
        server = ThreadingHTTPServer(("127.0.0.1", PORT), Handler)
    except OSError:
        sys.exit(3)
    threading.Thread(target=watch_idle, daemon=True).start()
    server.serve_forever()
