import { LiteSVM } from 'litesvm';
import { Keypair, PublicKey, SystemProgram, Transaction, TransactionInstruction } from '@solana/web3.js';
import { expect } from 'chai';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
// @ts-ignore JS helper shares the actual transaction construction with the CLI.
import { oracleIdl, minterIdl, oracle, minter, oraclePda, config, ix, bn, mintIx } from '../scripts/common.mjs';
const require = createRequire(import.meta.url);
const max = '18446744073709551615';
function fixture(price='120000000', fee='5000000') {
 const svm=new LiteSVM().withSysvars().withBuiltins().withDefaultPrograms().withBlockhashCheck(false).withSigverify(true);
 for(const [id,name] of [[oracle,'sol_usd_oracle'],[minter,'token_minter']] as const) svm.addProgramFromFile(id,fileURLToPath(new URL(`../target/deploy/${name}.so`,import.meta.url)));
 const admin=Keypair.generate(), attacker=Keypair.generate(), treasury=Keypair.generate();
 for(const k of [admin,attacker,treasury]) svm.airdrop(k.publicKey,10_000_000_000n);
 function run(instruction:TransactionInstruction,payer=admin,extra:Keypair[]=[]):any {
  const tx=new Transaction({feePayer:payer.publicKey,recentBlockhash:svm.latestBlockhash()}).add(instruction);tx.sign(payer,...extra);return svm.sendTransaction(tx);
 }
function ok(result: any) {
    expect(
        typeof result.err,
        'Expected successful transaction'
    ).not.to.eq('function');
}

function fail(result: any, code: string) {
    expect(
        typeof result.err,
        'Expected failed transaction'
    ).to.eq('function');

    const logs = result.meta().logs().join('\n');

    expect(logs).to.include(code);
}
function update(value:string, signer=admin, account=oraclePda){return run(ix(oracleIdl,'update_price',{new_price:bn(value)},[[account,false,true],[signer.publicKey,true]]),signer);}
 ok(run(ix(oracleIdl,'initialize_oracle',{admin:admin.publicKey},[[oraclePda,false,true],[admin.publicKey,true,true],[SystemProgram.programId]])));
 ok(update(price));
 ok(run(ix(minterIdl,'initialize_minter',{treasury:treasury.publicKey,mint_fee_usd:bn(fee),oracle_state:oraclePda,oracle_program:oracle},[[config,false,true],[admin.publicKey,true,true],[SystemProgram.programId]])));
 function mint(change?:(instruction:TransactionInstruction)=>void,decimals=6,supply='1000000'){
  const k=Keypair.generate();const instruction=mintIx(admin.publicKey,k.publicKey,treasury.publicKey,decimals,supply);change?.(instruction);return run(instruction,admin,[k]);
 }
 return {svm,admin,attacker,treasury,run,ok,fail,update,mint};
}
describe('security regressions',()=>{
 it('unauthorized update',()=>{const f=fixture();f.fail(f.update('121000000',f.attacker),'ConstraintHasOne');});
 it('unauthorized set fee',()=>{const f=fixture();f.fail(f.run(ix(minterIdl,'set_fee_usd',{new_fee_usd:bn(1)},[[config,false,true],[f.attacker.publicKey,true]]),f.attacker),'ConstraintHasOne');});
 it('substitution treasury',()=>{const f=fixture();f.fail(f.mint(i=>{i.keys[2].pubkey=f.attacker.publicKey;}),'ConstraintHasOne');});
 it('substitution oracle',()=>{const f=fixture();const fake=Keypair.generate().publicKey;f.svm.setAccount(fake,f.svm.getAccount(oraclePda)!);f.fail(f.mint(i=>{i.keys[4].pubkey=fake;}),'InvalidOracleState');});
 it('wrong_owner oracle account',()=>{const f=fixture();const a=f.svm.getAccount(oraclePda)!;f.svm.setAccount(oraclePda,{...a,owner:SystemProgram.programId});f.fail(f.mint(),'AccountOwnedByWrongProgram');});
 it('overflow fee',()=>{const f=fixture('1',max);f.fail(f.mint(),'MathOverflow');});
 it('stale oracle',()=>{const f=fixture();const clock=f.svm.getClock();f.svm.warpToSlot(clock.slot+151n);f.fail(f.mint(),'StaleOracle');});
 it('freshness boundary',()=>{const f=fixture();f.svm.warpToSlot(f.svm.getClock().slot+150n);f.ok(f.mint());});
 it('invalid zero price',()=>{const f=fixture();f.fail(f.update('0'),'InvalidPrice');});
 it('price spike',()=>{const f=fixture();f.fail(f.update('150000000'),'PriceDeltaTooLarge');});
 it('price delta boundary',()=>{const f=fixture();f.ok(f.update('144000000'));});
 it('zero supply',()=>{const f=fixture();f.fail(f.mint(undefined,6,'0'),'InvalidSupply');});
 it('fee rounds up to one lamport',()=>{const f=fixture(max,'1');const before=f.svm.getBalance(f.treasury.publicKey)!;f.ok(f.mint());expect(f.svm.getBalance(f.treasury.publicKey)!-before).to.eq(1n);});
});
