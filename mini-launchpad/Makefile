.PHONY: install validator keys build deploy init update mint backend frontend test test-unit test-integration test-security

RPC_URL ?= http://127.0.0.1:8899
export RPC_URL

install:
	cd program && yarn install --frozen-lockfile
	cd frontend && npm install

validator:
	solana-test-validator

keys:
	cd program && mkdir -p target/deploy && for p in sol_usd_oracle token_minter; do test -f target/deploy/$$p-keypair.json || solana-keygen new --no-bip39-passphrase --silent -o target/deploy/$$p-keypair.json; done
	cd program && anchor keys sync

build:
	cd program && anchor build

deploy:
	cd program && anchor deploy --provider.cluster "$(RPC_URL)"

init:
	cd program && node scripts/cli.mjs init

update:
	cd program && node scripts/cli.mjs update

mint:
	cd program && node scripts/cli.mjs mint

backend:
	cd program && env -u RPC_URL node --env-file=../backend/.env scripts/backend.mjs

frontend:
	cd frontend && npm run dev

test: test-unit test-integration test-security

test-unit:
	cd program && cargo test --workspace --lib

test-integration:
	cd program && yarn run ts-mocha -p ./tsconfig.json -t 1000000 tests/oracle.litesvm.ts
	cd program && yarn run ts-mocha -p ./tsconfig.json -t 1000000 tests/minter.litesvm.ts

test-security:
	bash program/scripts/test-security.sh