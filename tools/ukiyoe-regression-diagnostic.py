"""Run the previous failure selections on two isolated checkouts under matched conditions."""

import argparse
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import subprocess

parser = argparse.ArgumentParser()
parser.add_argument("out", type=Path)
parser.add_argument("baseline", type=Path)
parser.add_argument("candidate", type=Path)
args = parser.parse_args()
output = args.out.resolve()
output.mkdir()

controls = [
    ("development-chromium",
     ("e2e/apollonian-bloom.spec.ts", "e2e/bezier-loom.spec.ts", "e2e/partial-mount-cleanup.spec.ts"),
     "020 bloom reduced-motion controls|022 adjusts control points|002 partial WebGL resize failure releases", False, "chromium"),
    ("development-webkit",
     ("e2e/apollonian-bloom.spec.ts", "e2e/prime-constellation.spec.ts", "e2e/segregation.spec.ts"),
     "020 bloom controlled clock|021 controlled clock: phases|layout 375px light", False, "webkit"),
    ("production-chromium", ("e2e-production/partial-mount-cleanup.spec.ts",),
     "Pages 002 partial WebGL resize failure", True, "chromium"),
    ("production-webkit",
     ("e2e-production/fourier.spec.ts", "e2e-production/sand-review.spec.ts", "e2e-production/segregation.spec.ts"),
     "lessons navigate both ways|tap term and symbol retains phase|sand P2-01: a overlay|play, pause, exact step", True, "webkit"),
]


def run(path, label, command, extra, limit):
    identity = subprocess.check_output(["git", "-c", f"safe.directory={path.as_posix()}", "log", "-1",
                                        "--format=%H %T"], cwd=path, encoding="utf-8").split()
    started = datetime.now(timezone.utc).isoformat()
    exitcode = None
    with (output / (label + ".stdout")).open("xb") as stdout, (output / (label + ".stderr")).open("xb") as stderr:
        try:
            exitcode = subprocess.run(command, cwd=path, env={**os.environ, **extra}, stdout=stdout, stderr=stderr,
                                      timeout=limit, check=False).returncode
            status = "PASS" if exitcode == 0 else "FAIL"
        except subprocess.TimeoutExpired:
            status = "TIMEOUT"
    record = {"start": started, "end": datetime.now(timezone.utc).isoformat(), "head": identity[0],
              "tree": identity[1], "exit": exitcode, "status": status, "command": command}
    with (output / (label + ".execution.json")).open("x", encoding="utf-8") as stream:
        json.dump(record, stream, indent=2)
    print(label, status, record["end"], flush=True)
    return status


checkouts = {"main": args.baseline.resolve(), "pr75": args.candidate.resolve()}
builds = {label: run(path, label + "-build", ["node", "node_modules/vite/bin/vite.js", "build"], {}, 90)
          for label, path in checkouts.items()}
for name, files, grep, production, engine in controls:
    for label, path in checkouts.items():
        identifier = f"{label}-{name}"
        if production and builds[label] != "PASS":
            with (output / (identifier + ".execution.json")).open("x", encoding="utf-8") as stream:
                json.dump({"status": "NOT_TESTED", "reason": "build unavailable"}, stream)
            continue
        command = ["node", "node_modules/playwright/cli.js", "test"]
        if production:
            command += ["--config=playwright.production.config.ts"]
        command += [*files, f"--project={engine}", "--workers=1", f"--grep={grep}",
                    f"--output={output / identifier}", "--reporter=line,json"]
        run(path, identifier, command,
            {"MATH_ART_E2E_DEV_PORT": "49883", "MATH_ART_E2E_PRODUCTION_PORT": "49884",
             "PLAYWRIGHT_JSON_OUTPUT_FILE": str(output / (identifier + ".json"))}, 225)
