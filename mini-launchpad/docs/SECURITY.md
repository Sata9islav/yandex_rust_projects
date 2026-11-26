# Key Management

Use separate test wallets for Localnet and Devnet. Do not publish `id.json`, `*-keypair.json`, seed phrases, or `.env` files.

Store program keypairs separately and maintain secure backups: they are required to preserve Program IDs. Verify `solana program show <PROGRAM_ID> --url devnet` and the admin recorded in the PDA after initialization.

Only the upgrade authority can upgrade a program. For production, transfer authority to a trusted multisig, use an approval procedure, maintain secure backups, and implement monitoring.

If a key is compromised, stop using the service, transfer upgrade authority to a secure key if still possible, update the contracts, and notify users.

The current version does not include instructions for rotating the oracle/minter admin. This is a residual risk that requires a separate program change or migration.

Do not make a program immutable until the audit and deployment verification are complete.
