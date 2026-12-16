import datetime
import hashlib
import json
import pathlib
import re
import sys
import urllib.request


def fetch(url):
    request = urllib.request.Request(url, headers={"User-Agent": "Math-Art-Lab-independent-review"})
    with urllib.request.urlopen(request, timeout=20) as response:
        return response.read()


def write_json(path, value):
    with path.open("x", encoding="utf-8") as stream:
        json.dump(value, stream, ensure_ascii=False, indent=2)
        stream.write("\n")


def independently_fetch(repo, head, tree, out):
    if not re.fullmatch(r"[\w-]+/[\w.-]+", repo) or not all(re.fullmatch(r"[0-9a-f]{40}", v) for v in (head, tree)):
        raise ValueError("Expected owner/repository and exact HEAD/tree SHAs")
    target = pathlib.Path(out)
    target.mkdir(parents=True)
    api = "https://api.github.com/repos/" + repo + "/git/"
    commit = json.loads(fetch(api + "commits/" + head))
    if commit["sha"] != head or commit["tree"]["sha"] != tree:
        raise ValueError("Unexpected commit or tree")
    objects = json.loads(fetch(api + "trees/" + tree + "?recursive=1"))
    if objects["sha"] != tree or objects["truncated"]:
        raise ValueError("Unexpected or truncated tree")
    modules = "research/formula-analysis/"
    files = {entry["path"]: entry["sha"] for entry in objects["tree"] if entry["type"] == "blob"
             and entry["path"].startswith(modules) and "/" not in entry["path"][len(modules):]}
    if not {modules + "build.mjs", modules + "studio.js", modules + "phase5-works.js"}.issubset(files):
        raise ValueError("Required studio files absent")
    results = []
    for path, expected in sorted(files.items()):
        name = path[len(modules):]
        if not re.fullmatch(r"[\w.-]+", name) or name in {".", ".."}:
            raise ValueError("Unexpected module path: " + name)
        body = fetch("https://raw.githubusercontent.com/" + repo + "/" + head + "/" + path)
        git_blob = hashlib.sha1(f"blob {len(body)}\0".encode() + body).hexdigest()
        if git_blob != expected:
            raise ValueError("Git blob disagreement: " + path)
        with (target / name).open("xb") as stream:
            stream.write(body)
        results.append({"path": path, "gitBlob": git_blob, "sha256": hashlib.sha256(body).hexdigest(), "bytes": len(body)})
    write_json(target / "FETCH.json", {"at": datetime.datetime.now(datetime.timezone.utc).isoformat(),
               "head": head, "tree": tree, "parents": [entry["sha"] for entry in commit["parents"]], "files": results})
    print(f"GitHub {head} tree {tree}: {len(results)} module-directory blobs independently verified")


if __name__ == "__main__":
    if len(sys.argv) != 5:
        raise SystemExit("Pass owner/repository, fixed HEAD, fixed tree, and a new output directory.")
    independently_fetch(*sys.argv[1:])
