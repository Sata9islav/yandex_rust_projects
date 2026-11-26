import { createServer } from 'node:http';
import { Keypair, PublicKey, Transaction } from '@solana/web3.js';
import { connection, minterIdl, oracleIdl, config, oraclePda, getState, mintIx } from './common.mjs';
const origin=process.env.FRONTEND_ORIGIN || 'http://localhost:5173';
createServer(async(req,res)=>{
 res.setHeader('Access-Control-Allow-Origin',origin); res.setHeader('Access-Control-Allow-Headers','Content-Type'); res.setHeader('Access-Control-Allow-Methods','GET, POST, OPTIONS'); res.setHeader('Content-Type','application/json');
 const reply=(status,data)=>{res.writeHead(status);res.end(JSON.stringify(data));};
 try {
 if(req.method==='OPTIONS') return reply(200,{});
 if(req.method==='GET' && req.url==='/state') {
 const c=await getState(minterIdl,'MinterConfig',config), o=await getState(oracleIdl,'OracleState',oraclePda);
 const slot=await connection.getSlot(); const last=Number((o.last_updated_slot ?? o.lastUpdatedSlot).toString());
 return reply(200,{price:o.price.toString(),fee:(c.mint_fee_usd ?? c.mintFeeUsd).toString(),treasury:c.treasury.toBase58(),slot,last,stale:slot<last||slot-last>150});
 }
 if(req.method==='POST' && req.url==='/mint') {
 let raw=''; for await(const chunk of req){raw+=chunk;if(raw.length>4096) return reply(413,{error:'Body too large'});}
 const {user,decimals,supply}=JSON.parse(raw); const key=new PublicKey(user);
 if(!Number.isInteger(decimals)||decimals<0||decimals>9||typeof supply!=='string'||!/^\d{1,20}$/.test(supply)||BigInt(supply)<1n||BigInt(supply)>18446744073709551615n) return reply(400,{error:'Invalid supply or decimals'});
 const cfg=await getState(minterIdl,'MinterConfig',config), mint=Keypair.generate();
 const {blockhash,lastValidBlockHeight}=await connection.getLatestBlockhash();
 const tx=new Transaction({feePayer:key,blockhash,lastValidBlockHeight}).add(mintIx(key,mint.publicKey,cfg.treasury,decimals,supply)); tx.partialSign(mint);
 return reply(200,{transaction:tx.serialize({requireAllSignatures:false}).toString('base64'),mint:mint.publicKey.toBase58()});
 }
 return reply(404,{error:'Not found'});
 } catch(e){return reply(400,{error:e.message});}
}).listen(Number(process.env.PORT||3000),'127.0.0.1',()=>console.log('API http://127.0.0.1:3000'));
