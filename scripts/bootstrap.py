#!/usr/bin/env python3
"""Install node_modules, sharing disk with other checkouts on this Mac.

`npm ci` writes about 600 MB into every worktree. The first worktree to use a
lock file still runs it; this script then keeps an APFS clone of the untouched
result, and the next worktree gets a clone of that. A clone shares its disk
blocks with the original until either side changes a file, so checkouts stay
independent. Where a directory cannot be cloned this is plain `npm ci`.
"""

import ctypes
import hashlib
import os
import platform
import shutil
import subprocess
import sys
import time
from pathlib import Path

CACHE = Path.home() / "Library/Caches/statsplus-frontend/node_modules"
KEEP_DAYS = 14
# Everything npm ci's result depends on; ci.yml keys its cache on the same files.
INPUTS = ("package-lock.json", "package.json", ".npmrc")


def cache_key(root: Path) -> str:
    node = subprocess.run(["node", "--version"], capture_output=True, text=True, check=True).stdout
    digest = hashlib.sha256(f"{node.strip()} {platform.machine()}".encode())
    for name in INPUTS:
        path = root / name
        digest.update(name.encode() + (path.read_bytes() if path.exists() else b""))
    return digest.hexdigest()[:16]


def clone(source: Path, target: Path) -> None:
    """Clone a directory with one clonefile(2) call; cp -c clones 50,000 files one by one."""
    libc = ctypes.CDLL(None, use_errno=True)
    if libc.clonefile(os.fsencode(source), os.fsencode(target), 0) != 0:
        error = ctypes.get_errno()
        raise OSError(error, os.strerror(error), str(target))


def remove(path: Path) -> None:
    """Rename first, so an interrupted delete never leaves a partial tree at ``path``."""
    if path.exists():
        doomed = path.with_name(f"{path.name}.deleting-{os.getpid()}")
        path.rename(doomed)
        shutil.rmtree(doomed)


def npm_ci(root: Path) -> None:
    # NODE_ENV=production would leave out the development tools this repository needs.
    subprocess.run(["npm", "ci", "--include=dev"], cwd=root, check=True)


def install(root: Path, cache: Path) -> str:
    """Fill root/node_modules and say how: "cloned" or "installed"."""
    entry = cache / cache_key(root)
    modules = root / "node_modules"
    if entry.exists():
        fresh = root / f"node_modules.{os.getpid()}"
        try:
            os.utime(entry)  # recently used, so a concurrent run does not evict it
            clone(entry, fresh)
        except OSError as error:  # another volume, or evicted in between
            print(f"cannot clone {entry}: {error}")
        else:
            remove(modules)
            fresh.rename(modules)
            return "cloned"

    npm_ci(root)
    cache.mkdir(parents=True, exist_ok=True)
    fresh = cache / f"{entry.name}.{os.getpid()}"
    try:
        clone(modules, fresh)
        os.utime(fresh)
        fresh.rename(entry)
    except OSError as error:  # another volume, or another worktree stored it first
        print(f"cannot store {entry}: {error}")
        shutil.rmtree(fresh, ignore_errors=True)
    for old in cache.iterdir():
        if time.time() - old.stat().st_mtime > KEEP_DAYS * 86400:
            remove(old)
    return "installed"


def main() -> int:
    root = Path(__file__).resolve().parent.parent
    if sys.platform != "darwin":
        npm_ci(root)
        return 0
    started = time.monotonic()
    print(f"node_modules {install(root, CACHE)} in {time.monotonic() - started:.0f} s")
    return 0


if __name__ == "__main__":
    sys.exit(main())
