"""Downloads the original recordings listed in sources.json: python fetch.py <folder>"""

import json
import sys
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path


def fetch(job):
    repo, commit, path, target = job
    if target.exists():
        return
    target.parent.mkdir(parents=True, exist_ok=True)
    url = f"https://raw.githubusercontent.com/{repo}/{commit}/{urllib.parse.quote(path)}"
    for attempt in range(4):
        try:
            data = urllib.request.urlopen(url, timeout=120).read()
            break
        except OSError:
            if attempt == 3:
                raise
    # Written in one go, so an interrupted download is never mistaken for a finished one.
    part = target.with_name(target.name + ".part")
    part.write_bytes(data)
    part.replace(target)


folder = Path(sys.argv[1])
sources = json.loads(Path(__file__).with_name("sources.json").read_text("utf8"))
jobs = [(repo, s["commit"], path, folder / repo.split("/")[1] / path)
        for repo, s in sources.items() for path in s["files"]]
with ThreadPoolExecutor(12) as pool:
    for i, _ in enumerate(pool.map(fetch, jobs), 1):
        if i % 50 == 0 or i == len(jobs):
            print(f"{i} of {len(jobs)}", flush=True)
