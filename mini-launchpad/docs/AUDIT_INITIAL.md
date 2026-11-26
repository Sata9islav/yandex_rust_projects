# Audit Report: oracle + token minter

## Scope

The following educational programs and test suite were reviewed:

- `programs/sol_usd_oracle`
- `programs/token_minter`
- `tests/*.litesvm.ts`

The purpose of the audit is to review the Accounts, Logic, Economics, and Upgradeability layers and capture key risks in negative test scenarios.

## Findings

### 1. Stale oracle policy is incomplete

Severity: medium.

`sol_usd_oracle` stores `last_updated_slot`, but `token_minter::mint_token` does not limit the age of the price. If the price has not been updated for a long time, minting may succeed using an outdated exchange rate.

Recommended fix:

```rust
let slot = Clock::get()?.slot;
require!(
    slot.saturating_sub(oracle_state.last_updated_slot) <= MAX_STALENESS_SLOTS,
    MinterError::StaleOracle
);
```

Test: the negative `stale oracle` scenario should prepare an old `last_updated_slot` and expect `StaleOracle`.

### 2. No price jump sanity check

Severity: medium.

`update_price` checks `new_price > 0` and admin authorization, but does not restrict sudden price changes. A production oracle should introduce a maximum delta, TWAP, or a manual delay for extreme changes.

Recommended fix: limit the price change per update and introduce the domain error `PriceDeltaTooLarge`.

Test: `update_price` with a change exceeding the limit should be rejected.

### 3. Upgrade authority and admin key procedure is undocumented

Severity: operational risk.

The code defines an on-chain admin, but procedures for storing admin and upgrade authority keys, rotation, and emergency response are not documented.

Recommended fix: document the upgrade authority holder, use multisig/timelock in production, and keep feeder/admin keys outside the repository.

Test: this is not directly unit-testable; verify it through a release checklist.

## Positive Controls Found

- `update_price` requires an admin signer and the `has_one = admin` constraint.
- Oracle state is validated as a PDA using `seeds` and `bump`.
- `token_minter` binds `treasury`, `oracle_program`, and `oracle_state` to its configuration.
- SOL fee calculation uses `u128` and `checked_mul`.
- Mint constraints create the mint and associated token account through Anchor/SPL constraints.
- The `TokenCreated` event supports monitoring mint events.

## Regression Test Plan

Minimum set of negative scenarios:

- `unauthorized`: an oracle update or admin instruction from an unauthorized signer.
- `substitution`: replacement of `treasury` or `oracle_state`.
- `wrong_owner`: the oracle account is not owned by the oracle program.
- `overflow`: extreme fee/price values must not cause fee calculation overflow.
- `stale`: excessively old prices must not be used by consumer code.

The original archive includes LiteSVM tests for positive-path compilation and execution. For a production-grade security suite, the negative scenarios above should be added as mandatory regression tests.
