import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { PublicKey, Keypair, Connection, Transaction, TransactionInstruction, SystemProgram, SYSVAR_RENT_PUBKEY } from '@solana/web3.js';
import anchor from '@coral-xyz/anchor';
import { TOKEN_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID, getAssociatedTokenAddressSync } from '@solana/spl-token';
const load = name => JSON.parse(readFileSync(new URL(`../target/idl/${name}.json`, import.meta.url)));
export const oracleIdl = load('sol_usd_oracle'), minterIdl = load('token_minter');
export const oracle = new PublicKey(oracleIdl.address), minter = new PublicKey(minterIdl.address);
export const [oraclePda] = PublicKey.findProgramAddressSync([Buffer.from('oracle_state')], oracle);
export const [config] = PublicKey.findProgramAddressSync([Buffer.from('minter_config')], minter);
export const connection = new Connection(process.env.RPC_URL || 'http://127.0.0.1:8899', 'confirmed');
export const bn = x => new anchor.BN(String(x));
export const wallet = () => Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync((process.env.SOLANA_WALLET || '~/.config/solana/id.json').replace(/^~/, homedir())))));
export function ix(idl, name, args, keys) {
  return new TransactionInstruction({programId: new PublicKey(idl.address), data: new anchor.BorshInstructionCoder(idl).encode(name,args), keys: keys.map(([pubkey,isSigner=false,isWritable=false])=>({pubkey,isSigner,isWritable}))});
}
export function mintIx(user, mint, treasury, decimals, supply) {
 return ix(minterIdl,'mint_token',{decimals,initial_supply:bn(supply)},[[config,false,true],[user,true,true],[treasury,false,true],[oracle],[oraclePda],[mint,true,true],[getAssociatedTokenAddressSync(mint,user),false,true],[TOKEN_PROGRAM_ID],[ASSOCIATED_TOKEN_PROGRAM_ID],[SystemProgram.programId],[SYSVAR_RENT_PUBKEY]]);
}
export async function getState(idl, name, key) {
 const a = await connection.getAccountInfo(key); if (!a) throw Error(`Missing account ${key}`);
 return new anchor.BorshAccountsCoder(idl).decode(name,a.data);
}
export async function send(payer, instruction, extra=[]) {
 return anchor.web3.sendAndConfirmTransaction(connection,new Transaction().add(instruction),[payer,...extra]);
}
