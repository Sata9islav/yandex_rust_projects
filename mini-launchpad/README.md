# Mini-Launchpad — Solana / Anchor

A Web3 project for creating SPL tokens on the Solana network. Based on the `lesson_7_3_6_audit_solution` codebase.

## Architecture

- **sol_usd_oracle** — stores and updates the SOL/USD price with 6 decimal places of precision.
- **token_minter** — handles the creation of SPL Mints and Associated Token Accounts (ATAs) via CPI, issues tokens, and collects a dynamic fee in SOL.
- **Backend** — retrieves contract state and constructs partially signed transactions.
- **Frontend** — a user interface for token creation, integrated with the Phantom wallet.

The user's private key is never transmitted to the backend; the user signs the transaction directly within their browser.

## Project Structure

```text
mini-launchpad/
├── program/
│   ├── programs/
│   │   ├── sol_usd_oracle/
│   │   └── token_minter/
│   ├── tests/
│   ├── scripts/
│   ├── Anchor.toml
│   └── Cargo.toml
├── backend/
├── frontend/
├── docs/
│   ├── AUDIT_INITIAL.md
│   ├── AUDIT_REPORT.md
│   ├── audit_checklist.csv
│   └── SECURITY.md
├── Makefile
├── justfile
└── README.md
```

## Requirements

| Tool | Version |
|---|---|
| Anchor CLI | 0.32.1 |
| Solana / Agave CLI | 3.1.5 (verified locally) |
| Project Rust toolchain | 1.89.0 |
| Node.js | 22.23.5 |
| npm | 10.9.9 |
| Yarn | 1.22.22 |
| GNU Make | 4.4.1 |
| LiteSVM | 0.4.0 |

You will also need a Solana CLI wallet and, for the browser-based interface, a Phantom wallet configured for the selected network. `just` is optional.

## Running on Localnet

Environment setup:

```bash
make install
make keys
make build
```

`make keys` generates any missing program keypair files and synchronizes the Program IDs. Existing keys must be preserved for future program updates.

Start the validator in a separate terminal:

```bash
make validator
```

In another terminal:

```bash
solana config set --url localhost
solana airdrop 10 --url localhost
make deploy
make init
make update && make mint
```

`make init` outputs the Program ID and PDA addresses, sets a demo SOL price of $120, and a fee of $5. During the initial setup, you can specify `TREASURY=<address>`.

The parameters `PRICE_USD_MICRO` and `FEE_USD_MICRO` are expressed in millionths of a USD, while `SUPPLY` is defined in the smallest units of the token. For example, if `decimals=6`, a `SUPPLY` value of `1000000` corresponds to one whole token.

The price remains valid for up to 150 slots (inclusive). Run `make update` before creating a token. Any changes to the set price are limited to a maximum of 20% per invocation.

## Backend and Frontend

```bash
cp -n backend/.env.example backend/.env
cp -n frontend/.env.example frontend/.env
```

From the project root, run the following in separate terminals:

```bash
make backend
```

```bash
make frontend
```

Frontend: http://localhost:5173. Backend: http://127.0.0.1:3000. The backend retrieves the Program ID from the IDL and automatically calculates the PDA addresses. There is no need to manually copy the `ORACLE_STATE_PUBKEY`.

API:

- `GET /state` — returns the SOL price, fee, treasury address, current slot, and price freshness status.
- `POST /mint` — generates a token creation transaction (requires `user`, `decimals`, and `supply`, where `supply` is passed as a string).

API Verification:

```bash
curl -s http://127.0.0.1:3000/state | python3 -m json.tool
```

To create a token via the UI, connect a test wallet to the appropriate network, fund it with test SOL, and update the price using the CLI immediately before signing the transaction. If your wallet does not support Localnet, use the CLI instead.

## Testing

```bash
make build
make test
```

Tests are executed without connecting to the live Solana network.

| Suite | Command | Result |
|---|---|---|
| Rust unit tests | `make test-unit` | 4/4 |
| Basic LiteSVM tests | `make test-integration` | 3/3 |
| Security regression tests | `make test-security` | 13/13 |
| **Total** | **`make test`** | **20/20** |

All 20 tests passed successfully in a local Ubuntu environment. The test suite covers positive scenarios, authorization, treasury/oracle substitution attempts, incorrect owner, integer overflow, stale prices, boundary conditions, zero supply, and fee rounding.

Security tests are executed via the `program/scripts/test-security.sh` script, running in separate Node.js processes. This is a workaround for an `std::bad_alloc` crash observed during batch execution in LiteSVM 0.4.0. The exact cause of the failure has not been determined. Security checks remain enabled; the absence of a matching test case is treated as an error (`--fail-zero`).

## Security Audit

Following the audit, the following measures have been implemented:

- A price freshness check in the Token Minter (`MAX_STALENESS_SLOTS = 150`).
- A limit on oracle price fluctuations, capping changes at 20% per update.
- Secure fee calculation using verified arithmetic, with rounding up to the nearest whole lamport.
- Validation of the trusted oracle program and the canonical PDA during Minter initialization.
- A `PriceUpdated` event to ensure observability of price updates.

Documentation: [initial audit](docs/AUDIT_INITIAL.md), [audit report](docs/AUDIT_REPORT.md), [19-point checklist](docs/audit_checklist.csv), [key management and residual risks](docs/SECURITY.md).

## Devnet

Deployment:

```bash
solana config set --url devnet
solana balance --url devnet
solana airdrop 2 --url devnet
make deploy RPC_URL=https://api.devnet.solana.com
make init RPC_URL=https://api.devnet.solana.com
```

Creating demo tokens:

```bash
for n in 1 2 3; do
make update RPC_URL=https://api.devnet.solana.com && \
make mint RPC_URL=https://api.devnet.solana.com || break
done
```

To use the UI on Devnet, set `RPC_URL=https://api.devnet.solana.com` in `backend/.env` and `VITE_RPC_URL=https://api.devnet.solana.com` in `frontend/.env`, restart the services, and switch your wallet to Devnet.

### Program and PDA Addresses

| Artifact | Address |
|---|---|
| Oracle Program ID | [8jFnCJsCpWSPQQc1AW919URPn13rMni75MP6qsqrKnH9](https://explorer.solana.com/address/8jFnCJsCpWSPQQc1AW919URPn13rMni75MP6qsqrKnH9?cluster=devnet) |
| Minter Program ID | [3UP5Rms44qabKZhadBxU5gf2N7gqRFVp7r1akMBStJcr](https://explorer.solana.com/address/3UP5Rms44qabKZhadBxU5gf2N7gqRFVp7r1akMBStJcr?cluster=devnet) |
| Oracle State PDA | [DVxn5Wo9e8pFo2eohNhf9QpDudDbk3wX6E3bg3VttniS](https://explorer.solana.com/address/DVxn5Wo9e8pFo2eohNhf9QpDudDbk3wX6E3bg3VttniS?cluster=devnet) |
| Minter Config PDA | [Ax6HWb4cmdYQPavh4jJzxA79wbAnNEytTaResc6ihJ45](https://explorer.solana.com/address/Ax6HWb4cmdYQPavh4jJzxA79wbAnNEytTaResc6ihJ45?cluster=devnet) |

### Successful Token Creation Transactions

| # | Mint Address | Transaction | Status |
|---|---|---|---|
| 1 | `HenfqpFPph16gjBLY2hnTS76p7YuWqbpYJcmwHw58XNZ` | [Solana Explorer](https://explorer.solana.com/tx/3QTkSvDS8Jy78pAiXXZXqbuhar6gZhW4R1J6aqE4Y3ZLgu4cj2S4X5BxNbe9xtp49D1yCV7cZJUNDrGXDH5ysh3f?cluster=devnet) | Finalized |
| 2 | `5mkLTXH1nsHSyjuRWgAnYKjBwWyu3VnYkZdRsXitRW4F` | [Solana Explorer](https://explorer.solana.com/tx/3SxzeFhzv1UD7dhjm4oinRLKsEF28R4FtZnzcieLyPFS8vSLWeqdwhroKLUaVz84FoppqDgwwNg2xLiQC8ZUTt98?cluster=devnet) | Finalized |
| 3 | `Dsv92fu1GbxC1QdjrjaograZWungxtG8HKyacg2VXWEa` | [Solana Explorer](https://explorer.solana.com/tx/43wSpxckmZ6HMKx9bBho7GYsRptcViRXQu2rBtVWBMrSTY6XstBuTSjt2V8De9ykWRouEUCQLd4k3B23rwHosxtA?cluster=devnet) | Finalized |

The status of all three transactions has been confirmed using the `solana confirm <signature> --url devnet` command.

## Results

- Both contracts have been successfully built and deployed to Localnet and Devnet.
- All 20 automated tests have passed successfully.
- The full token creation cycle via the CLI has been verified on Localnet.
- The backend and frontend have been verified on Localnet.
- Three tokens have been successfully created on Devnet; all three transactions have been finalized.