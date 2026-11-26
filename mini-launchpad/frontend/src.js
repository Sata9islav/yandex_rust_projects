import { Buffer } from 'buffer';
import { Transaction, Connection } from '@solana/web3.js';
const api=import.meta.env.VITE_API_URL || 'http://127.0.0.1:3000';
const rpc=import.meta.env.VITE_RPC_URL || 'http://127.0.0.1:8899';
const $=id=>document.getElementById(id), wallet=()=>window.phantom?.solana || window.solana;
async function request(path,options){const r=await fetch(api+path,options);const d=await r.json();if(!r.ok)throw Error(d.error);return d;}
async function refresh(){const s=await request('/state');$('state').textContent=`SOL/USD: ${Number(s.price)/1e6}\nКомиссия USD: ${Number(s.fee)/1e6}\nЦена: ${s.stale?'устарела — обновите oracle':'актуальна'}`;}
function action(id,fn){$(id).onclick=async()=>{try{$(id).disabled=true;await fn();}catch(e){$('result').textContent=e.message;}finally{$(id).disabled=false;}};}
action('connect',async()=>{if(!wallet())throw Error('Установите Phantom');const w=await wallet().connect();$('result').textContent=w.publicKey.toBase58();});
action('refresh',refresh);
action('mint',async()=>{if(!wallet()?.publicKey)throw Error('Подключите кошелёк');const d=await request('/mint',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({user:wallet().publicKey.toBase58(),decimals:Number($('decimals').value),supply:$('supply').value})});const tx=Transaction.from(Buffer.from(d.transaction,'base64'));const signed=await wallet().signTransaction(tx);const c=new Connection(rpc,'confirmed');const sig=await c.sendRawTransaction(signed.serialize());const confirmation=await c.confirmTransaction(sig,'confirmed');if(confirmation.value.err)throw Error(JSON.stringify(confirmation.value.err));$('result').textContent=`Mint: ${d.mint}\nTransaction: ${sig}`;});
refresh().catch(e=>$('state').textContent=e.message);
