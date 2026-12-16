#!/usr/bin/env bash
set -euo pipefail

if [[ $# -ne 3 ]]; then
  printf '%s\n' 'Pass fixed HEAD, tree, and a new evidence directory.' >&2
  exit 2
fi
head=$1
tree=$2
output=$3
[[ "$head" =~ ^[0-9a-f]{40}$ && "$tree" =~ ^[0-9a-f]{40}$ ]]
[[ "$(uname -s)" == 'Linux' ]]
[[ "$(git rev-parse HEAD)" == "$head" ]]
[[ "$(git rev-parse 'HEAD^{tree}')" == "$tree" ]]
[[ -z "$(git status --porcelain --untracked-files=no)" ]]

mkdir -- "$output"
printf '%s\n%s\n' "$head" "$tree" > "$output/revision.txt"
nvidia-smi --query-gpu=name,driver_version,memory.total,pci.bus_id --format=csv,noheader > "$output/gpu-check.csv"
if ! grep -Eq '^NVIDIA GeForce RTX 5060,' "$output/gpu-check.csv"; then
  printf '%s\n' 'SKIP: desktop NVIDIA GeForce RTX 5060 did not appear in nvidia-smi.' | tee "$output/status.txt"
  exit 3
fi

kit=$(dirname -- "${BASH_SOURCE[0]}")
FORMULA_GPU_EXPECT='GeForce RTX 5060' FORMULA_GPU_POWER='high-performance' \
  bash "$kit/../formula-analysis-phase5/bench-linux.sh" "$output/measurement"

node --input-type=module - "$output/measurement/browser/bench-gpu.json" <<'NODE'
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const result = JSON.parse(await readFile(process.argv[2],'utf8'));
const exactDevice = /NVIDIA GeForce RTX 5060(?![\d\w ]*(?:Ti|Laptop))\b/i;
assert.ok(result.capabilities.length && result.capabilities.every(({status,capabilities}) =>
  status === 'PASS' && exactDevice.test(capabilities.renderer ?? '')));
for (const trial of result.cases) {
  if (trial.status === 'PASS' && trial.workerDriver) assert.match(trial.workerDriver.renderer,exactDevice);
}
NODE
printf '%s\n' 'PASS: physical GPU identity read back in browser and worker routes.' > "$output/status.txt"
