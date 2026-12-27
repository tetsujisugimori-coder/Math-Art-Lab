#!/usr/bin/env bash
set -euo pipefail

if [[ $# -ne 1 ]]; then
  printf '%s\n' 'Pass a fresh evidence directory.' >&2
  exit 2
fi
out=$1
mkdir -- "$out"
nvidia-smi --query-gpu=name,driver_version,memory.total,pci.bus_id --format=csv > "$out/gpu-identity.csv"
uname -srvmo > "$out/kernel.txt"
node --version > "$out/node-version.txt"
nvidia-smi --query-gpu=timestamp,name,utilization.gpu,utilization.memory,memory.used,temperature.gpu,power.draw \
  --format=csv -l 1 > "$out/gpu-telemetry.csv" 2> "$out/gpu-telemetry.stderr" &
telemetry=$!
stop_telemetry() {
  kill "$telemetry" 2>/dev/null || true
  wait "$telemetry" 2>/dev/null || true
}
trap stop_telemetry EXIT
export FORMULA_GPU_EXPECT=${FORMULA_GPU_EXPECT:-RTX 5060}
export FORMULA_GPU_POWER=${FORMULA_GPU_POWER:-high-performance}
export FORMULA_HEADFUL=${FORMULA_HEADFUL:-1}
node "$(dirname -- "${BASH_SOURCE[0]}")/bench-gpu.mjs" "$out/browser"
