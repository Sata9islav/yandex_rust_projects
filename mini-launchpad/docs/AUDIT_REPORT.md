# Mini-Launchpad Follow-up Security Audit

## 1. Audit Scope

The audit covers `sol_usd_oracle` and `token_minter`, their interactions with the SPL Token Program and Associated Token Program, and the Rust and TypeScript LiteSVM test suites.

The initial findings are preserved in [AUDIT_INITIAL.md](AUDIT_INITIAL.md) and [audit_checklist.csv](audit_checklist.csv). The checklist contains 19 items, six of which were marked as not implemented before remediation. These statuses are intentionally preserved to demonstrate the initial state.

## 2. Findings and Remediation

### 2.1. Stale oracle price (Logic)

**Concept.** Creating a token using an outdated SOL/USD exchange rate results in an incorrect fee calculation.

**Snippet.** The following check was added to `token_minter::mint_token`:

```rust
require!(
    slot >= oracle_state.last_updated_slot
        && slot - oracle_state.last_updated_slot <= MAX_STALENESS_SLOTS,
    MinterError::StaleOracle
);
```

`MAX_STALENESS_SLOTS = 150`.

**Analysis.** The `stale oracle` test confirms rejection at an age of 151 slots with the `StaleOracle` error. The `freshness boundary` test confirms successful token creation at the boundary of 150 slots. Both tests passed.

### 2.2. Sudden price changes (Economics)

**Concept.** An erroneous or malicious price update by an authorized administrator can drastically change the fee.

**Snippet.** `sol_usd_oracle::update_price` now limits changes to a previously established nonzero price:

```rust
let delta = oracle.price.abs_diff(new_price) as u128;
require!(
    delta * 10_000 <= oracle.price as u128 * MAX_PRICE_DELTA_BPS,
    OracleError::PriceDeltaTooLarge
);
```

`MAX_PRICE_DELTA_BPS = 2_000` (20%).

**Analysis.** `price spike` rejects an increase from $120 to $150; `price delta boundary` allows an increase to $144. Both tests passed. The limit does not prevent a sequence of small changes and does not validate the initial price against the market.

### 2.3. Fee rounding to zero (Economics)

**Concept.** Integer division with downward rounding can reduce a positive fee to zero.

**Snippet.** The calculation uses `u128`, `checked_mul`, `checked_add`, and `checked_div`, and verifies that the result fits into `u64`. The fee is rounded up:

```text
fee_lamports = ceil(fee_usd_micro * 1_000_000_000 / price_usd_micro)
```

A zero price is rejected before the calculation.

**Analysis.** `fee rounds up to one lamport` verifies that the treasury balance increases by exactly one lamport when the minimum rounded fee applies. `overflow fee` checks for the `MathOverflow` error. The Rust tests `fee_rounds_up` and `fee_overflow` also passed.

### 2.4. Invalid oracle addresses during initialization (Accounts)

**Concept.** Configuring the minter with incorrect oracle program or state addresses can make token creation impossible.

**Snippet.** `initialize_minter` validates the program ID and canonical PDA:

```rust
require_keys_eq!(oracle_program, sol_usd_oracle::ID, MinterError::InvalidOracleProgram);
let (expected_oracle, _) = Pubkey::find_program_address(&[OracleState::SEED], &oracle_program);
require_keys_eq!(oracle_state, expected_oracle, MinterError::InvalidOracleState);
```

**Analysis.** Positive initialization passed in LiteSVM and Localnet. The `substitution oracle` and `wrong_owner oracle account` tests verify protections during minting. Dedicated negative tests for invalid addresses specifically during `initialize_minter` are still missing; their coverage should not be considered confirmed.

### 2.5. Insufficient observability of price updates (Observability)

**Concept.** The absence of a dedicated price update event makes anomaly monitoring more difficult.

**Snippet.** The following event emission was added:

```rust
emit!(PriceUpdated {
    price: new_price,
    slot: oracle.last_updated_slot,
    updater: ctx.accounts.admin.key(),
});
```

**Analysis.** Positive price update tests passed. A dedicated automated assertion of event contents has not been implemented. Operational use requires external event monitoring.

## 3. Existing Security Controls

- `Signer` and `has_one = admin` for administrative instructions.
- Seeds and bump validation for PDAs.
- `has_one = treasury` to bind the fee recipient.
- Oracle account address and owner validation using `Account<OracleState>`.
- Positive price, fee, and supply validation; decimals limits.
- CPI calls to the SPL Token Program and Associated Token Program.
- `TokenCreated` event on token creation.

Tests confirm rejection of unauthorized price and fee updates, treasury and oracle substitution, and incorrect oracle account ownership.

## 4. Actual Test Results

The `make test` command completed successfully on the developer's machine. All 20 tests passed: four Rust unit tests, three basic LiteSVM tests, and 13 security and boundary scenarios.

| Suite | Passed | Failed |
|---|---:|---:|
| Rust: Oracle | 1 | 0 |
| Rust: Token Minter | 3 | 0 |
| LiteSVM: Oracle | 2 | 0 |
| LiteSVM: Token Minter | 1 | 0 |
| LiteSVM: Security regressions | 13 | 0 |
| **Total** | **20** | **0** |

### Security Test Matrix

| Scenario | Expected result | Actual result |
|---|---|---|
| `unauthorized update` | `ConstraintHasOne` | PASS |
| `unauthorized set fee` | `ConstraintHasOne` | PASS |
| `substitution treasury` | `ConstraintHasOne` | PASS |
| `substitution oracle` | `InvalidOracleState` | PASS |
| `wrong_owner oracle account` | `AccountOwnedByWrongProgram` | PASS |
| `overflow fee` | `MathOverflow` | PASS |
| `stale oracle` | `StaleOracle` | PASS |
| `freshness boundary` | Success at 150 slots | PASS |
| `invalid zero price` | `InvalidPrice` | PASS |
| `price spike` | `PriceDeltaTooLarge` | PASS |
| `price delta boundary` | Success at a 20% change | PASS |
| `zero supply` | `InvalidSupply` | PASS |
| `fee rounds up to one lamport` | Treasury receives one lamport | PASS |

Of the 13 scenarios, ten are negative and three are positive or boundary tests. Negative tests assert the specific error using failed transaction logs.

### Before and After Remediation

| Control | Before remediation (source code analysis) | After remediation |
|---|---|---|
| Stale oracle | Check was missing | PASS: `StaleOracle` |
| Price spike | Limit was missing | PASS: `PriceDeltaTooLarge` |
| Fee rounding | Could round down to zero | PASS: one lamport |
| Oracle addresses during initialization | Insufficient validation | Checks added; dedicated negative test not performed |
| Price update event | Missing | Added; dedicated event test not performed |

The original version was not separately executed against the new test suite before remediation. The before-remediation results are based on static analysis, not an experimental test run.

### Reproduction

From the repository root:

```bash
make build
make test-unit
make test-integration
make test-security
# Or run the entire suite:
make test
```

When security tests were executed together in a single Node.js process, a `std::bad_alloc` crash occurred. As a workaround, each security scenario runs in a separate process through `program/scripts/test-security.sh`. The `--fail-zero` option prevents a successful exit when no selected test is found. All 13 scenarios are preserved. The root cause of the native memory crash has not been established.

Verified environment: Anchor 0.32.1, Agave CLI 3.1.5, Node.js 22.23.5, Yarn 1.22.22, LiteSVM 0.4.0; Rust 1.89.0 is installed for the project.

## 5. Deployment Verification

Localnet: both programs were deployed, PDAs were initialized, a token was created through the CLI, and the transaction reached `Finalized` status. The backend returns oracle state and correctly identifies stale prices. The frontend was tested by the developer.

In the verified local transaction, the minter instruction consumed 50,235 out of 200,000 Compute Units. This is a measurement of one specific scenario, not a universal benchmark.

Devnet:

| Component | Address |
|---|---|
| Oracle Program ID | `8jFnCJsCpWSPQQc1AW919URPn13rMni75MP6qsqrKnH9` |
| Minter Program ID | `3UP5Rms44qabKZhadBxU5gf2N7gqRFVp7r1akMBStJcr` |
| Oracle PDA | `DVxn5Wo9e8pFo2eohNhf9QpDudDbk3wX6E3bg3VttniS` |
| Minter config PDA | `Ax6HWb4cmdYQPavh4jJzxA79wbAnNEytTaResc6ihJ45` |
| Upgrade Authority (public address) | `Fp8u2YEFcjZYjYM3RLLzTnT1SuDs5jniidYwgiTU5NM1` |

Three token creation transactions reached `Finalized` status according to the output of `solana confirm --url devnet`:

1. [Mint 1](https://explorer.solana.com/tx/3QTkSvDS8Jy78pAiXXZXqbuhar6gZhW4R1J6aqE4Y3ZLgu4cj2S4X5BxNbe9xtp49D1yCV7cZJUNDrGXDH5ysh3f?cluster=devnet)
2. [Mint 2](https://explorer.solana.com/tx/3SxzeFhzv1UD7dhjm4oinRLKsEF28R4FtZnzcieLyPFS8vSLWeqdwhroKLUaVz84FoppqDgwwNg2xLiQC8ZUTt98?cluster=devnet)
3. [Mint 3](https://explorer.solana.com/tx/43wSpxckmZ6HMKx9bBho7GYsRptcViRXQu2rBtVWBMrSTY6XstBuTSjt2V8De9ykWRouEUCQLd4k3B23rwHosxtA?cluster=devnet)

Binary equivalence between the Devnet programs and the current local build has not been separately verified. Security tests were executed in LiteSVM, not on Devnet.

## 6. Upgradeability and Keys

Operational key management risks are described in [SECURITY.md](SECURITY.md). The upgrade authority was confirmed by the output of `solana program show`. Private administrator and program keys must be stored outside the public repository. Role separation, multisig/timelock, and rotation and recovery procedures are recommended for production. Their actual implementation has not been confirmed.

## 7. Residual Risks

- Initial PDA initialization is open: a controlled bootstrap process, authority verification, and immediate initialization after deployment are required.
- The educational oracle is updated manually and does not use an independent market price source. The 20% limit does not prevent a sequence of small changes or an incorrect initial price.
- The user retains mint/freeze authority under the original model; a fixed supply is not guaranteed. Creating a new Mint through repeated calls is intended behavior.
- The treasury may be the same as the creator; a separate address should be used in operation.
- Admin and upgrade authority remain trusted keys; multisig and timelock have not been implemented.
- The API constructs a transaction that users must inspect before signing. Public operation requires additional API protections.
- Dedicated tests for invalid initialization addresses and `PriceUpdated` event contents are missing.

## 8. Conclusion

Key security scenarios are covered by negative tests. All 20 implemented tests passed, positive token creation scenarios were preserved, Localnet was verified, and three transactions were confirmed on Devnet. These results are sufficient to demonstrate the completed educational scenarios, but do not constitute formal verification or a guarantee of production security.
