#!/usr/bin/env python3
"""Workspace-level Antigravity lifecycle hook for Hackatime heartbeats.

Automatically bootstraps wakatime-cli and ~/.wakatime.cfg (mode 600) when
HACKATIME_API_KEY is available in the environment, never prints or stores
secrets in the repository, resolves the real git repository root, and emits
strict protojson output expected by Antigravity hooks.
"""
import configparser
import datetime
import json
import os
import stat
import subprocess
import sys
import time
import urllib.request
import zipfile

API_URL = "https://hackatime.hackclub.com/api/hackatime/v1"
WAKATIME_CLI_ZIP_URL = (
    "https://github.com/wakatime/wakatime-cli/releases/latest/download/"
    "wakatime-cli-linux-amd64.zip"
)
WAKATIME_DIR = os.path.expanduser("~/.wakatime")
WAKATIME_CFG = os.path.expanduser("~/.wakatime.cfg")
WAKATIME_CLI = os.path.join(WAKATIME_DIR, "wakatime-cli")
LOG_PATH = os.path.join(WAKATIME_DIR, "hook.log")
STATE_PATH = os.path.join(WAKATIME_DIR, "hook_state.json")
HOME_REAL = os.path.realpath(os.path.expanduser("~"))
MIN_INTERVAL_SEC = 25


def log_error(msg: str) -> None:
    try:
        os.makedirs(WAKATIME_DIR, exist_ok=True)
        ts = datetime.datetime.now(datetime.timezone.utc).isoformat()
        with open(LOG_PATH, "a", encoding="utf-8") as f:
            f.write(f"[{ts}] {msg}\n")
    except Exception:
        pass


def emit_hook_response(event_name: str) -> None:
    if event_name == "Stop":
        sys.stdout.write('{"decision":"allow"}\n')
    else:
        sys.stdout.write("{}\n")
    sys.stdout.flush()


def ensure_wakatime_cfg() -> bool:
    """Create or repair ~/.wakatime.cfg from HACKATIME_API_KEY if present."""
    if os.path.isfile(WAKATIME_CFG):
        try:
            cfg = configparser.ConfigParser()
            cfg.read(WAKATIME_CFG)
            if cfg.get("settings", "api_key", fallback="").strip():
                return True
        except Exception:
            pass

    env_key = os.environ.get("HACKATIME_API_KEY", "").strip()
    if not env_key:
        return False

    try:
        os.makedirs(WAKATIME_DIR, exist_ok=True)
        cfg = configparser.ConfigParser()
        cfg.optionxform = str
        if os.path.isfile(WAKATIME_CFG):
            cfg.read(WAKATIME_CFG)
        if "settings" not in cfg:
            cfg["settings"] = {}
        cfg["settings"]["api_url"] = API_URL
        cfg["settings"]["api_key"] = env_key
        cfg["settings"]["heartbeat_rate_limit_seconds"] = "30"
        with open(WAKATIME_CFG, "w", encoding="utf-8") as f:
            cfg.write(f)
        os.chmod(WAKATIME_CFG, 0o600)
        return True
    except Exception as exc:
        log_error(f"failed writing wakatime.cfg: {type(exc).__name__}: {exc}")
        return False


def ensure_wakatime_cli() -> bool:
    """Install wakatime-cli into ~/.wakatime if missing."""
    if os.path.isfile(WAKATIME_CLI) and os.access(WAKATIME_CLI, os.X_OK):
        return True

    os.makedirs(WAKATIME_DIR, exist_ok=True)
    zip_path = os.path.join(WAKATIME_DIR, "wakatime-cli-tmp.zip")
    try:
        urllib.request.urlretrieve(WAKATIME_CLI_ZIP_URL, zip_path)
        with zipfile.ZipFile(zip_path, "r") as zf:
            zf.extractall(WAKATIME_DIR)
        binary = os.path.join(WAKATIME_DIR, "wakatime-cli-linux-amd64")
        if os.path.isfile(binary):
            os.chmod(binary, os.stat(binary).st_mode | stat.S_IXUSR | stat.S_IXGRP | stat.S_IXOTH)
            if os.path.lexists(WAKATIME_CLI):
                os.unlink(WAKATIME_CLI)
            os.symlink(binary, WAKATIME_CLI)
            return True
    except Exception as exc:
        log_error(f"failed installing wakatime-cli: {type(exc).__name__}: {exc}")
    finally:
        try:
            if os.path.exists(zip_path):
                os.unlink(zip_path)
        except Exception:
            pass
    return False


def find_git_root(path: str) -> str | None:
    if not path:
        return None
    cur = os.path.realpath(path)
    if os.path.isfile(cur):
        cur = os.path.dirname(cur)
    while cur and cur != os.path.dirname(cur):
        if os.path.exists(os.path.join(cur, ".git")):
            return cur
        cur = os.path.dirname(cur)
    return None


def is_home_or_root(path: str) -> bool:
    if not path:
        return True
    real = os.path.realpath(path)
    return real in (HOME_REAL, "/")


def extract_tool_path(data: dict) -> str | None:
    tool_call = data.get("toolCall") or {}
    args = tool_call.get("args") or {}
    if not isinstance(args, dict):
        return None
    for key in ("TargetFile", "AbsolutePath", "Cwd", "file_path", "path"):
        val = args.get(key)
        if isinstance(val, str) and val.startswith("/"):
            return val
    return None


def resolve_project_and_entity(data: dict) -> tuple[str, str, str]:
    """Return (project_name, project_folder, entity_path)."""
    tool_path = extract_tool_path(data)
    candidates: list[str] = []

    if tool_path:
        candidates.append(tool_path)
    cwd = data.get("cwd") or ""
    if cwd:
        candidates.append(cwd)
    for ws in data.get("workspacePaths") or []:
        if isinstance(ws, str) and ws:
            candidates.append(ws)
    candidates.append(os.path.dirname(os.path.abspath(__file__)))

    repo_root = None
    for c in candidates:
        root = find_git_root(c)
        if root and not is_home_or_root(root):
            repo_root = root
            break

    if not repo_root:
        for c in candidates:
            real = os.path.realpath(c)
            if os.path.isdir(real) and not is_home_or_root(real):
                repo_root = real
                break

    if not repo_root:
        repo_root = HOME_REAL

    project_name = os.path.basename(repo_root.rstrip(os.sep)) or "stockley-park-var"

    entity = None
    if tool_path and os.path.isfile(tool_path):
        entity = os.path.realpath(tool_path)
    elif repo_root and repo_root != HOME_REAL:
        for rel in ("src/App.tsx", "package.json", "README.md", "index.html"):
            p = os.path.join(repo_root, rel)
            if os.path.isfile(p):
                entity = p
                break

    if not entity:
        entity = data.get("transcriptPath") or os.path.join(repo_root, "antigravity-session")

    return project_name, repo_root, entity


def should_send_heartbeat(project: str, entity: str, is_write: bool, event_name: str) -> bool:
    if is_write or event_name in ("SessionStart", "Stop"):
        return True
    now = time.time()
    try:
        if os.path.isfile(STATE_PATH):
            with open(STATE_PATH, "r", encoding="utf-8") as f:
                state = json.load(f)
            if (
                state.get("project") == project
                and state.get("entity") == entity
                and (now - float(state.get("ts", 0))) < MIN_INTERVAL_SEC
            ):
                return False
    except Exception:
        pass
    return True


def save_state(project: str, entity: str) -> None:
    try:
        os.makedirs(WAKATIME_DIR, exist_ok=True)
        with open(STATE_PATH, "w", encoding="utf-8") as f:
            json.dump({"project": project, "entity": entity, "ts": time.time()}, f)
    except Exception:
        pass


def main() -> None:
    event_name = ""
    try:
        raw = sys.stdin.read().strip()
        data = json.loads(raw) if raw else {}
        if not isinstance(data, dict):
            data = {}
    except Exception as exc:
        log_error(f"stdin parse error: {exc}")
        data = {}

    event_name = str(data.get("hookEventName") or "")

    try:
        if not ensure_wakatime_cfg():
            return
        if not ensure_wakatime_cli():
            return

        project_name, project_folder, entity = resolve_project_and_entity(data)
        tool_name = str((data.get("toolCall") or {}).get("name") or "")
        is_write = tool_name in (
            "write_to_file",
            "replace_file_content",
            "multi_replace_file_content",
        )

        if not should_send_heartbeat(project_name, entity, is_write, event_name):
            return

        cmd = [
            WAKATIME_CLI,
            "--plugin",
            "antigravity-hook/1.2.0",
            "--entity",
            entity,
            "--project",
            project_name,
            "--project-folder",
            project_folder,
            "--category",
            "ai coding",
        ]
        if is_write:
            cmd.append("--write")

        res = subprocess.run(
            cmd,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.PIPE,
            text=True,
            timeout=8,
            check=False,
        )
        if res.returncode != 0:
            err = (res.stderr or "").strip().splitlines()
            log_error(
                f"wakatime-cli exit {res.returncode} (project={project_name}): "
                f"{err[-1] if err else 'no stderr'}"
            )
        else:
            save_state(project_name, entity)
    except Exception as exc:
        log_error(f"hook exception: {type(exc).__name__}: {exc}")
    finally:
        emit_hook_response(event_name)


if __name__ == "__main__":
    main()
    sys.exit(0)
