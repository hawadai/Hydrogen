"""Starts the whole CyberSaathi demo on this computer: python start_demo.py

The first run installs what it needs and takes several minutes. Close the window to stop.
"""
import os
import shutil
import socket
import subprocess
import sys
import time
import urllib.request
import webbrowser
from pathlib import Path

ROOT = Path(__file__).resolve().parent
BACKEND, FRONTEND = ROOT / "backend", ROOT / "frontend"
VITE = FRONTEND / "node_modules" / "vite" / "bin" / "vite.js"
SITE = "http://localhost:5173"
PAGE = SITE


def say(text):
    print(f"\n== {text}", flush=True)


def run(args, cwd):
    if subprocess.call([str(a) for a in args], cwd=cwd):
        raise SystemExit("That step failed. Read the message above, then start again.")


def environment(folder):
    """A private Python environment for one part, rebuilt if the folder was moved."""
    python = folder / ".venv" / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
    if not python.exists() or subprocess.run([python, "-c", "import pip"], capture_output=True).returncode:
        run([sys.executable, "-m", "venv", "--clear", folder / ".venv"], folder)
    run([python, "-m", "pip", "install", "--quiet", "--disable-pip-version-check", "-r", "requirements.txt"], folder)
    return python


def busy(port):
    try:
        with socket.create_connection(("localhost", port), timeout=1):
            return True
    except OSError:
        return False


def answers(url):
    try:
        with urllib.request.urlopen(url, timeout=120) as response:
            return response.status == 200
    except OSError:
        return False


def ready():
    # Ports first, so the website does not print connection errors while the other parts start.
    return all(busy(port) for port in (8000, 5173)) and answers(f"{SITE}/api/health")


def main():
    show = "--no-browser" not in sys.argv
    taken = [port for port in (8000, 5173) if busy(port)]
    if taken:
        if len(taken) == 2 and ready():
            say(f"The demo is already running: {PAGE}")
            if show:
                webbrowser.open(PAGE)
            return
        raise SystemExit(f"Another program is using port(s) {taken}. Close it (or restart the computer), then try again.")

    say("Preparing the main app (the first time takes a few minutes)")
    backend = environment(BACKEND)
    if not (BACKEND / ".env").exists():
        shutil.copyfile(BACKEND / ".env.example", BACKEND / ".env")
    if not (BACKEND / "app" / "data" / "lists" / "domains.index").exists():
        say("Downloading the free scam lists (about a minute)")
        try:
            subprocess.call([backend, "prepare.py"], cwd=BACKEND, timeout=90)
        except subprocess.TimeoutExpired:
            print("A list is slow to download. The demo starts now and fetches it by itself in the background.")

    say("Preparing the website")
    node, npm = shutil.which("node"), shutil.which("npm")
    if not VITE.exists():
        run([npm, "ci", "--no-audit", "--no-fund", "--loglevel=error"], FRONTEND)

    say("Starting")
    servers = []
    try:
        for args, cwd in (
            ([backend, "-m", "uvicorn", "app.main:app", "--port", "8000"], BACKEND),
            ([node, VITE, "--port", "5173", "--strictPort"], FRONTEND),
        ):
            servers.append(subprocess.Popen([str(a) for a in args], cwd=cwd))
        deadline = time.time() + 300
        while not ready():
            if any(s.poll() is not None for s in servers) or time.time() > deadline:
                raise SystemExit("The demo did not start. Read the messages above.")
            time.sleep(2)
        say(f"Ready: {PAGE}\n   Keep this window open. Close it to stop the demo.")
        if show:
            webbrowser.open(PAGE)
        while all(s.poll() is None for s in servers):
            time.sleep(1)
        raise SystemExit("One part of the demo stopped. Read the messages above.")
    except KeyboardInterrupt:
        pass
    finally:
        for server in servers:
            server.terminate()


if __name__ == "__main__":
    main()
