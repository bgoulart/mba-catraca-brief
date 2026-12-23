"""Funções compartilhadas pelo servidor e pelo abridor do painel. Somente leitura, só biblioteca padrão."""
import json
import re
from datetime import datetime
from pathlib import Path

SKIP = {"node_modules", ".git", "vendor", "storage", "dist", "build"}
ACTIVE = {"implementing", "implemented", "fail", "pr-blocked"}


def is_dir(p):
    """Path.is_dir() que não explode em pasta sem permissão."""
    try:
        return Path(p).is_dir()
    except OSError:
        return False


def is_file(p):
    try:
        return Path(p).is_file()
    except OSError:
        return False


def find_progress_files(directory, depth=4, out=None):
    """Procura prd_progress.json até `depth` níveis. Não desce dentro de uma pasta que já tem o arquivo."""
    out = [] if out is None else out
    directory = Path(directory)
    try:
        entries = sorted(directory.iterdir())
    except OSError:
        return out
    if any(e.name == "prd_progress.json" and is_file(e) for e in entries):
        out.append(directory / "prd_progress.json")
        return out
    if depth <= 0:
        return out
    for e in entries:
        if is_dir(e) and e.name not in SKIP and not e.name.startswith("."):
            find_progress_files(e, depth - 1, out)
    return out


def find_root(start):
    """Sobe a árvore a partir de `start` até achar uma pasta com docs/**/prd_progress.json."""
    d = Path(start).resolve()
    for _ in range(7):
        docs = d / "docs"
        if is_dir(docs) and find_progress_files(docs):
            return d
        if d.parent == d:
            break
        d = d.parent
    return None


def parse_journal(name, text):
    def grab(label):
        m = re.search(r"\*\*" + label + r":\*\*\s*`([^`]*)`", text)
        return m.group(1) if m else None

    cycles = []
    for line in text.splitlines():
        m = re.match(r"^\|\s*(\d+)\s*\|\s*([\w-]+)\s*\|\s*`?([^|`]+?)`?\s*\|(.*)\|\s*(.*?)\s*\|$", line)
        if m:
            cycles.append({
                "n": int(m[1]), "kind": m[2], "status": m[3].strip(),
                "notes": m[4].replace("`", "").strip(), "artifact": m[5].replace("`", "").strip(),
            })
    return {"name": name, "run": grab("Run"), "status": grab("Status"),
            "started": grab("Started at"), "branch": grab("Branch"), "cycles": cycles}


def _read(path):
    try:
        return Path(path).read_text(errors="replace")
    except OSError:
        return ""


def _file_names(folder):
    try:
        return sorted(p.name for p in Path(folder).iterdir() if is_file(p))
    except OSError:
        return []


def build_all(root):
    """Lista de PRDs de <root>/docs com features, diários, relatórios e documentos.

    Caminhos relativos à raiz do projeto, com "/"."""
    root = Path(root)
    out = []
    for file in sorted(find_progress_files(root / "docs")):
        prd_dir = file.parent
        prd_id = prd_dir.name
        try:
            data = json.loads(file.read_text())
        except (OSError, ValueError) as e:
            out.append({"id": prd_id, "error": str(e), "features": []})
            continue
        rel = lambda p: Path(p).relative_to(root).as_posix()
        subdirs = sorted(p.name for p in prd_dir.iterdir() if is_dir(p))
        features = []
        for fid, f in (data.get("features") or {}).items():
            folder_name = next((n for n in subdirs if n.startswith(fid + "-")), None)
            folder = prd_dir / folder_name if folder_name else None
            names = _file_names(folder) if folder else []
            docs = {n: rel(folder / (n + ".md")) for n in ("spec", "plan", "contract") if (n + ".md") in names}
            features.append({
                **f, "id": fid, "folder": rel(folder) if folder else None,
                "journals": [parse_journal(n, _read(folder / n)) for n in names if re.match(r"^orchestration-.*\.md$", n)],
                "reports": [rel(folder / n) for n in names if re.match(r"^eval-report-.*\.md$", n)],
                "docs": docs,
            })
        prd_md = next((n for n in _file_names(prd_dir) if re.search(r"prd.*\.md$", n, re.I)), None)
        out.append({
            "id": prd_id, "path": rel(file), "prd_md": rel(prd_dir / prd_md) if prd_md else None,
            "generated_at": data.get("generated_at"), "features": features, "mtime": file.stat().st_mtime,
        })
    return out


def _ts(value):
    try:
        return datetime.fromisoformat(value.replace("Z", "+00:00")).timestamp()
    except (AttributeError, ValueError):
        return 0


def _last_activity(prd):
    stamps = [prd.get("mtime", 0)]
    for f in prd["features"]:
        stamps += [_ts(f.get(k)) for k in ("updated_at", "started_at", "completed_at")]
    return max(stamps)


def pick_current(prds):
    """O PRD "em andamento": 0 tem feature rodando/aguardando avaliação/falha; 1 já tem feature
    concluída mas sobra trabalho; 2 ainda não começou; 3 está todo concluído.
    Dentro do mesmo grupo vence o de atividade mais recente."""
    valid = [p for p in prds if not p.get("error") and p["features"]]

    def tier(p):
        st = [f["status"] for f in p["features"]]
        if any(s in ACTIVE for s in st):
            return 0
        if all(s == "done" for s in st):
            return 3
        return 1 if any(s == "done" for s in st) else 2

    return sorted(valid, key=lambda p: (tier(p), -_last_activity(p)))[0] if valid else None


def summarize(prd):
    counts = {}
    for f in prd["features"]:
        counts[f["status"]] = counts.get(f["status"], 0) + 1
    return {"total": len(prd["features"]), "done": counts.get("done", 0), "counts": counts}
