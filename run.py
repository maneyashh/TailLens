"""One-command launcher for TailLens (opens local web app at http://127.0.0.1:8000)."""

from __future__ import annotations

import os
import sys
import webbrowser
from pathlib import Path
from threading import Timer

import uvicorn

ROOT = Path(__file__).resolve().parent
SRC = ROOT / "src"
if str(SRC) not in sys.path:
    sys.path.insert(0, str(SRC))


def main() -> None:
    host = os.environ.get("HOST", "127.0.0.1")
    port = int(os.environ.get("PORT", "8000"))
    no_browser = os.environ.get("TAILLENS_NO_BROWSER", "").lower() in ("1", "true", "yes")
    url = f"http://{host}:{port}"
    print("\n  TailLens — Portfolio Risk & Crash-Test Lab")
    print(f"  Running locally at {url}  (Press Ctrl+C to stop)\n")
    if not no_browser:
        Timer(1.2, lambda: webbrowser.open(url)).start()
    uvicorn.run("taillens.api:app", host=host, port=port, reload=False, log_level="info")


if __name__ == "__main__":
    main()
