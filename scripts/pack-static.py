"""Build one portable handoff archive with QA tools outside of the FTP root."""
from hashlib import sha256
from pathlib import Path
from subprocess import run
from sys import argv
from zipfile import ZipFile, ZIP_DEFLATED

repo = Path(__file__).resolve().parents[1]
src = repo / "out"
preview = repo / "scripts" / "preview"
dest = Path(argv[1] if len(argv) > 1 else "SN36_Live.zip").resolve()
if src == dest or src in dest.parents:
    raise SystemExit("Choose a path outside out/")
if not (src / "index.html").is_file():
    raise SystemExit("Build the static export first.")
run(["node", "scripts/verify-static.mjs", "out"], cwd=repo, check=True)
batch = r"""@echo off
cd /d "%~dp0"
where py >nul 2>nul
if errorlevel 1 goto python
py -3 preview.py ARG
goto finished
:python
python preview.py ARG
:finished
if errorlevel 1 pause
"""
files = sorted(f for f in src.rglob("*") if f.is_file())
with ZipFile(dest, "w", compression=ZIP_DEFLATED, compresslevel=6) as z:
    for f in files:
        z.write(f, "site/" + f.relative_to(src).as_posix())
    for name in ("QA.html", "preview.py", "README.txt"):
        z.write(preview / name, name)
    for name, arg in (("QA.cmd", "--qa"), ("PREVIEW.cmd", "")):
        z.writestr(name, batch.replace("ARG", arg).replace("\n", "\r\n"))
with ZipFile(dest) as z:
    assert z.testzip() is None
    assert all(z.read("site/" + f.relative_to(src).as_posix()) == f.read_bytes() for f in files)
print(len(files), "public files", sha256(dest.read_bytes()).hexdigest(), dest)
