use anchor_lang::prelude::*;

pub const PRICE_DECIMALS: u8 = 6;
pub const MAX_PRICE_DELTA_BPS: u128 = 2_000;

pub mod state;
pub use state::OracleState;

declare_id!("8jFnCJsCpWSPQQc1AW919URPn13rMni75MP6qsqrKnH9");

#[program]
pub mod sol_usd_oracle {
    use super::*;

    pub fn initialize_oracle(ctx: Context<InitializeOracle>, admin: Pubkey) -> Result<()> {
        let oracle = &mut ctx.accounts.oracle;
        oracle.admin = admin;
        oracle.price = 0;
        oracle.decimals = PRICE_DECIMALS;
        oracle.last_updated_slot = Clock::get()?.slot;
        oracle.bump = ctx.bumps.oracle;
        Ok(())
    }

    pub fn update_price(ctx: Context<UpdatePrice>, new_price: u64) -> Result<()> {
        require!(new_price > 0, OracleError::InvalidPrice);

        let oracle = &mut ctx.accounts.oracle;
        require_keys_eq!(ctx.accounts.admin.key(), oracle.admin, OracleError::Unauthorized);

        if oracle.price != 0 {
            let delta = oracle.price.abs_diff(new_price) as u128;
            require!(delta * 10_000 <= oracle.price as u128 * MAX_PRICE_DELTA_BPS, OracleError::PriceDeltaTooLarge);
        }
        oracle.price = new_price;
        oracle.last_updated_slot = Clock::get()?.slot;
        emit!(PriceUpdated { price: new_price, slot: oracle.last_updated_slot, updater: ctx.accounts.admin.key() });
        Ok(())
    }
}

#[derive(Accounts)]
pub struct InitializeOracle<'info> {
    #[account(
        init,
        payer = payer,
        seeds = [OracleState::SEED],
        bump,
        space = 8 + OracleState::SIZE
    )]
    pub oracle: Account<'info, OracleState>,
    #[account(mut)]
    pub payer: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct UpdatePrice<'info> {
    #[account(mut, seeds = [OracleState::SEED], bump = oracle.bump, has_one = admin)]
    pub oracle: Account<'info, OracleState>,
    pub admin: Signer<'info>,
}

#[event]
pub struct PriceUpdated {
    pub price: u64,
    pub slot: u64,
    pub updater: Pubkey,
}

#[error_code]
pub enum OracleError {
    #[msg("Only oracle admin may call this instruction")]
    Unauthorized,
    #[msg("Price must be greater than zero")]
    InvalidPrice,
    #[msg("Price change exceeds 20 percent")]
    PriceDeltaTooLarge,
}
