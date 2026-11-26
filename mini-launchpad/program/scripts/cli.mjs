import { oracleIdl,minterIdl,oracle,minter,oraclePda,config,connection,wallet,bn,ix,mintIx,getState,send } from './common.mjs';
import { Keypair, PublicKey, SystemProgram } from '@solana/web3.js';
const w = wallet(), user=w.publicKey;
const command=process.argv[2], price=process.env.PRICE_USD_MICRO || '120000000';
const update = () => send(w,ix(oracleIdl,'update_price',{new_price:bn(price)},[[oraclePda,false,true],[user,true]]));
if(command==='init') {
 if(!await connection.getAccountInfo(oraclePda)) await send(w,ix(oracleIdl,'initialize_oracle',{admin:user},[[oraclePda,false,true],[user,true,true],[SystemProgram.programId]]));
 await update();
 if(!await connection.getAccountInfo(config)) {
 const treasury=new PublicKey(process.env.TREASURY || user.toBase58());
 await send(w,ix(minterIdl,'initialize_minter',{treasury,mint_fee_usd:bn(process.env.FEE_USD_MICRO || '5000000'),oracle_state:oraclePda,oracle_program:oracle},[[config,false,true],[user,true,true],[SystemProgram.programId]]));
 }
 console.log({ORACLE_PROGRAM_ID:oracle.toBase58(),MINTER_PROGRAM_ID:minter.toBase58(),ORACLE_STATE_PUBKEY:oraclePda.toBase58(),MINTER_CONFIG:config.toBase58()});
} else if(command==='update') console.log(await update());
else if(command==='mint') {
 const cfg=await getState(minterIdl,'MinterConfig',config), mint=Keypair.generate();
 const signature=await send(w,mintIx(user,mint.publicKey,cfg.treasury,6,process.env.SUPPLY || '1000000'),[mint]);
 console.log({mint:mint.publicKey.toBase58(),signature,explorer:`https://explorer.solana.com/tx/${signature}?cluster=devnet`});
} else throw Error('Use init, update or mint');
