'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {dir,local,input}=require('./blackjack-fixture');
const h=require('../web/minigame-blackjack-runtime.js').hidden21;
const g=h.momentum;
const d=h.pack(input);
function go(s,...keys){
  for(const k of keys)assert.equal(h.play(s,d,k).ok,true,s.stage+' '+k);
}
function playPolicy(s,smart){
  const opts=h.actions(s);
  if(s.stage==='upgrade')return 'gift'+(smart?1:0);
  if(s.stage==='press')return smart&&s.player.some((v,i)=>i!==s.pick&&!s.used.includes(i)&&v>=8)?'store':'strike';
  if(s.stage==='result')return 'continue';
  const hidden=g.covered(s,s.step),face=hidden?null:g.face(s,s.step);
  const remaining=s.player.map((v,i)=>({v,i})).filter(c=>!s.used.includes(c.i));
  if(!smart){
    if(s.pick<0)return 'num'+remaining[0].i;
    return opts.includes('cast0')?'cast0':'reveal';
  }
  const skill=id=>'cast'+s.skills.indexOf(id);
  if(opts.includes('eye')&&(s.step>=1||s.phase===0))return 'eye';
  if(hidden&&opts.includes(skill(0)))return skill(0);
  if((s.step===1&&s.phase||s.step===2)&&opts.includes(skill(1)))return skill(1);
  remaining.sort((a,b)=>a.v-b.v);
  let card=remaining.find(c=>!hidden&&g.cmp(c.v,face,s.art===2))||remaining[0];
  if(s.pick!==card.i)return 'num'+card.i;
  if((hidden||!g.cmp(card.v,face))&&s.art<0){
    if(opts.includes(skill(2))&&(hidden||remaining.some(c=>g.cmp(c.v,face,true))))return skill(2);
    if(opts.includes(skill(3))&&card.v<=6)return skill(3);
    if(opts.includes(skill(4)))return skill(4);
  }else if(opts.includes(skill(6)))return skill(6);
  if(s.hp<=s.maxHp-8&&opts.includes(skill(5)))return skill(5);
  if(s.skills.length===3&&s.step===2&&s.art<0){
    const any=opts.find(k=>k.startsWith('cast')&&k!==skill(3));
    if(any)return any;
  }
  return 'reveal';
}
function batch(n,kit,smart,validate=false){
  let wins=0,rounds=0,p2=0,p3=0,peak=0;const lengths=[];
  for(let i=0;i<n;i++){
    const s=g.start(d,813223*i+1);
    go(s,'kit'+kit,'fight');
    let steps=0;
    while(s.status==='playing'){
      if(++steps>900)throw Error('loop');
      if(validate){
        const nums=[...s.deck,s.sleeve,...s.player,...s.dealer].sort((a,b)=>a-b);
        assert.deepEqual(nums,[1,2,3,4,5,6,7,8,9,10,11]);
        assert.equal(s.pool.length+s.skills.length+s.discard.length,8);
        assert(s.skills.length<=3&&s.hp<=s.maxHp&&s.hp>0&&s.bossHp>0);
      }
      go(s,playPolicy(s,smart));
    }
    if(s.status==='won'){
      wins++;lengths.push(s.roundsPlayed);
      assert.equal(s.phase,2);assert.equal(s.bossHp,0);assert.equal(s.upgrades.length,2);
    }
    rounds+=s.roundsPlayed;peak+=s.peak;p2+=Number(s.phase>=1);p3+=Number(s.phase===2);
  }
  return {kit,smart,n,wins,p2,p3,avg:rounds/n,winMedian:lengths.sort((a,b)=>a-b)[Math.floor(wins/2)],peak:peak/n};
}
function verify(){
  const demo=local ? fs.readFileSync(path.join(dir,'女王牌局.html'),'utf8') : h.portable(d,{});
  new Function(demo.slice(demo.indexOf('<script>')+8,demo.lastIndexOf('</script>')));
  assert(d.momentum===undefined&&d.dark.momentum);
  assert(demo.includes(g.play.toString())&&demo.includes(JSON.stringify(d)));
  const fresh=()=>g.start(d,5);
  const ready=()=>{const s=fresh();go(s,'fight');return s;};
  const invalid=(s,k)=>assert.equal(h.play(s,d,k).ok,false,k);
  const fixed=(s,mine,opp)=>Object.assign(s,{player:mine,dealer:opp,sleeve:2});
  // 独立练习局只开放当下的操作，两条路线均使用正式结算。
  for(const choice of ['store','strike']){
    const s=g.practice(d);
    assert.deepEqual(h.actions(s),['num0']);
    assert.equal(new Set([...s.player,...s.dealer,s.sleeve,...s.deck]).size,11);
    invalid(s,'num1');invalid(s,'cast0');
    go(s,'num0','reveal','continue');
    assert.equal(s.bossHp,355);
    assert.deepEqual(h.actions(s),['cast0']);
    assert(g.covered(s,2));
    go(s,'cast0','num1','reveal');
    assert(!g.covered(s,2));assert.equal(g.face(s,2),8);
    assert.equal(s.stage,'press');
    go(s,choice,'continue');
    assert.equal(s.pick,2);assert.equal(s.bank,choice==='store'?18:0);
    go(s,'reveal');
    assert.equal(s.maxBoss-s.bossHp,choice==='store'?33:24);
    assert.deepEqual(s.lastRound.exchange,{from:6,to:8});
    assert.match(s.history[0],/暗牌 6 → 袖中牌 8/);
    invalid(s,'replaySwap');
    assert.deepEqual(h.actions(s),[]);
    invalid(s,'continue');
  }
  // 暗牌已够大和禁言生效时不换。透视提前显示最终点数，不提前披露换牌过程。
  for(const phase of [0,1,2])for(const art of [-1,0,1,2])for(const sleeve of [4,11]){
    const s=fixed(ready(),[10,8,7],[2,3,6]);
    Object.assign(s,{phase,sleeve,step:2,pick:2,used:[0,1],skills:art<0?[]:[art]});
    if(art>=0)go(s,'cast0');
    assert.equal(s.lastRound,null);
    assert.equal(g.covered(s,2),art!==0);
    go(s,'reveal');
    const replaced=art!==1&&sleeve===11;
    assert.deepEqual(s.lastRound.exchange,replaced?{from:6,to:11}:null);
    assert.equal(s.duel.y,replaced?11:6);
    assert.equal(s.history[0].includes('袖中牌'),replaced);
    assert.equal(s.dealer[2],6);
    assert.equal(s.roundsPlayed,1);
  }
  {
    const s=ready();
    assert.deepEqual([s.hp,s.maxHp,s.bossHp,s.maxBoss],[80,80,360,360]);
    s.hp=78;s.skills=[5];go(s,'cast0');assert.equal(s.hp,80);
    s.hp=1;const retry=g.start(d,7,s);
    assert.deepEqual([retry.hp,retry.maxHp],[80,80]);
  }
  {
    const s=fresh();invalid(s,'add0');invalid(s,'trait1');
    go(s,'cut1');invalid(s,'fight');invalid(s,'add0');
    go(s,'trait0','add6');invalid(s,'fight');go(s,'trait9','fight');
    invalid(s,'cut0');invalid(s,'reveal');invalid(s,'trait8');
    assert.equal(s.skills.length,1);
  }
  // 普通胜利、第二手蓄势和兑现，以及 1 克 11。
  {
    const s=fixed(ready(),[1,10,9],[11,6,8]);s.talents=[3,8];
    go(s,'num0','reveal');assert.equal(s.bossHp,349);
    go(s,'continue');invalid(s,'num0');
    go(s,'num1','reveal');assert.equal(s.stage,'press');assert.equal(s.bossHp,349);
    go(s,'store');assert.equal(s.bank,20);go(s,'continue','reveal');
    assert.equal(s.lastRound.damage,29);assert.equal(s.bossHp,320);assert.equal(s.bank,0);
    go(s,'continue');assert.equal(s.round,2);assert.equal(s.armor,4);
  }
  {
    const s=fixed(ready(),[4,10,8],[5,7,9]);s.talents=[6,9];
    go(s,'eye','num0','reveal','continue','num1','reveal','store');
    assert.equal(s.bank,30);
    go(s,'continue','reveal');assert.equal(s.hp,s.maxHp-5-9-5);
    go(s,'continue');invalid(s,'eye');
  }
  // 移交阶段保留同轮剩牌，换牌在锁牌后生效，禁言撤回。第三阶段从 +3 起步。
  {
    const s=fixed(ready(),[9,7,8],[6,4,2]);s.sleeve=11;s.bossHp=241;
    const saved=s.player.slice();
    go(s,'num0','reveal','continue');assert.equal(s.stage,'upgrade');invalid(s,'reveal');
    go(s,'gift1');assert.equal(s.phase,1);assert.equal(s.step,1);
    assert.deepEqual(s.player,saved);assert(!g.covered(s,1));
    assert.equal(g.face(s,2),11);
    s.skills=[1];go(s,'cast0');assert.equal(g.face(s,2),2);assert(s.muted);
    go(s,'num1','reveal','strike','continue');s.bossHp=122;
    go(s,'reveal','continue','gift0');assert.equal(s.phase,2);assert.equal(s.heat,3);
    assert(g.covered(s,1));assert(g.covered(s,2));assert.equal(s.armor,13);
  }
  // 被动只在满足条件时生效。防守被动、连胜、回血、蓄力和护甲各自结算。
  {
    const s=fixed(ready(),[9,3,10],[7,2,5]);s.talents=[0,1];
    for(const [hp,n] of [[80,13],[65,13],[64,10],[24,10],[23,15]]){
      s.hp=hp;assert.equal(g.attack(s,true,10).total,n);
    }
    s.talents=[4,5];s.streak=6;assert.equal(g.attack(s,true,3).total,22);
    s.talents=[2,7];s.hp=50;
    go(s,'num0','reveal','continue');assert.equal(s.hp,51);assert.equal(s.focus,2);
    s.skills=[6,4];go(s,'cast0');invalid(s,'cast0');
    go(s,'num1','reveal','strike');assert.equal(s.lastRound.damage,11);assert.equal(s.focus,0);
    assert.equal(s.hp,53);
  }
  {
    const s=fixed(ready(),[1,3,11],[4,7,2]);s.hp=1;s.skills=[2,4,5];s.talents=[8,3];
    go(s,'cast0','num0','reveal');assert.equal(s.lastRound.damage,1);
    go(s,'continue','num1','reveal');assert.equal(s.hp,1);assert(s.revived);
    go(s,'continue','cast1');assert.equal(s.hp,9);
  }
  {
    const s=ready();s.skills=[3,4];invalid(s,'cast0');s.deck=[2,9,1,5];s.player=[6,7,8];
    go(s,'num0','cast0');assert.equal(s.player[0],9);assert.equal(s.deck[1],6);
    go(s,'reveal','continue','cast0');assert.equal(s.armor,10);
  }
  const manual=fresh();go(manual,'forfeit');assert.equal(manual.status,'aborted');
}
verify();
const n=Number(process.argv[2]||100);
assert(Number.isInteger(n)&&n>0);
for(let kit=0;kit<3;kit++)for(const smart of [false,true]){
  const result=batch(n,kit,smart,n<=200);
  console.log(g.types[kit][0],smart?'按明牌选牌':'顺序出牌',result.wins+'/'+n,
    '进入二、三阶段',result.p2,result.p3,'通关手数中位数',result.winMedian||'—');
}
