#!/usr/bin/env bash

set -euo pipefail

cd "$(dirname "$0")/.."

tests=(
    "unauthorized update"
    "unauthorized set fee"
    "substitution treasury"
    "substitution oracle"
    "wrong_owner oracle account"
    "overflow fee"
    "stale oracle"
    "freshness boundary"
    "invalid zero price"
    "price spike"
    "price delta boundary"
    "zero supply"
    "fee rounds up to one lamport"
)

for test in "${tests[@]}"; do
    echo "========================================"
    echo "Security test: $test"
    echo "========================================"

    yarn run ts-mocha \
        -p ./tsconfig.json \
        -t 1000000 \
        tests/security.litesvm.ts \
        --grep "^security regressions ${test}$" \
        --fail-zero
done

echo "All ${#tests[@]} security scenarios passed."