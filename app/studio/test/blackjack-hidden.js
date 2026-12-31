'use strict';
// node app/studio/test/blackjack-hidden.js
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Mini = require('../core/minigame-blackjack.js');
const rt = Mini.rules, game = rt.hidden21;
const deck = Array.from({length:11}, (_,i)=>i+1);
const raw = {...Mini.Library.template(), dark:game.defaults()};
Object.assign(raw.dark,{battle:false,hp:3});
Object.assign(raw.rules, {startChips:6,bet:3});
const d = rt.makeScheme(raw);
function doAct(s, action, scheme = d) {
  assert.ok(rt.actionAvailable(s,scheme,action), action);
  const result=rt.act(s,scheme,action);
  assert.ok(result.ok, result.error);
  return result;
}
function atPlan(hand, enemy) {
  const s = rt.createState(d, 123);
  Object.assign(s,{stage:'plan',first:0,hands:[hand,enemy],locked:[[],enemy.slice()]});
  return s;
}
assert.deepEqual(rt.createState(d, 7), rt.createState(d,7));
assert.equal(rt.makeScheme(Mini.Library.template()).dark, undefined);
const bad = structuredClone(raw);
bad.dark.rivals[0].phases[0].portrait = 'none';
assert.throws(()=>rt.makeScheme(bad,{images:new Set()}),/立绘/);
bad.dark.rivals[0].phases[2].stand = 22;
assert.throws(()=>rt.makeScheme(bad),/停牌线/);
assert.throws(()=>game.check({hp:3,rivals:[]}),/对手/);
assert.ok(!game.portable({...raw,title:'</script><b>test'},{}).includes('</script><b>test'));

// 不论玩家暗牌与哪张未见牌交换，AI 得到的信息都相同。
{
  const a=rt.createState(d,8), b=structuredClone(a);
  [b.player[0], b.deck[1]] = [b.deck[1], b.player[0]];
  assert.deepEqual(game.view(a,d),game.view(b,d));
  doAct(a,'first');doAct(b,'first');
  assert.deepEqual(a.locked[1],b.locked[1]);
  assert.equal(a.choices.length,2);
  doAct(a,'pick0');assert.equal(a.hands[0].length,2);
  assert.equal(rt.act(a,d,'pick0').ok,false);
}
// 被禁言不退过载。双禁言互消后继续处理两方第二张技能。
{
  const s=atPlan([2,3],[0]);
  for(const k of ['slot0','slot1','commit'])doAct(s,k);
  assert.deepEqual(s.force,[false,false]);
  Object.assign(s,{player:[5,6],dealer:[9,10],enemyStood:true});
  doAct(s,'stand');
  assert.equal(s.chips,0);
  assert.equal(s.hp,3);
  const c=atPlan([0,3],[0,3]);
  for(const k of ['slot0','slot1','commit'])doAct(c,k);
  assert.deepEqual(c.force,[true,true]);
  assert.equal(rt.act(c,d,'stand').ok,false);
  const first=c.deck[0];
  doAct(c,'hit'); assert.equal(c.player.at(-1),first);
  doAct(c,'respond');assert.equal(c.deck.length,5);
}
// 透视先重排，铅块只动前两张。两方操作同一个公共牌堆。
{
  const s=atPlan([1,2],[]);
  s.deck=[2,5,11,3,4,6,7];
  for(const key of ['slot0','slot1','commit','move2','move2','confirm']) doAct(s,key);
  assert.deepEqual(s.deck.slice(0,3),[11,5,2]);
  assert.deepEqual(s.known[0],[11,5,2]);
  const heavy=atPlan([2],[]);
  heavy.deck=[2,5,11,3,4,6,7];
  doAct(heavy,'slot0');doAct(heavy,'commit');
  assert.deepEqual(heavy.deck.slice(0,3),[5,2,11]);
}
// 暗爆不提前结算，双爆平局，平局保持破防状态。
{
  const s=atPlan([],[]);
  Object.assign(s,{player:[10,6],dealer:[11,9],deck:[7,8,1,2,3,4,5],bonus:true});
  doAct(s,'commit');s.force[1]=true;
  doAct(s,'hit');assert.equal(s.dealerHidden,true);assert.equal(s.roundsPlayed,0);
  doAct(s,'respond');assert.equal(s.dealerHidden,true);
  doAct(s,'stand');doAct(s,'respond');
  assert.equal(s.lastRound.kind,'push');assert.equal(s.chips,6);
  assert.equal(s.bonus,true);assert.equal(s.dealerHidden,false);
}
// 先清筹码，再破 1、2、2 三防，最后扣血。破防双倍不能跨层。
{
  const s=rt.createState(d,42);
  for (const breaks of [0,1,2,3,3]) {
    Object.assign(s,{stage:'turn',turn:0,player:[10,11],dealer:[8,9],enemyStood:true});
    doAct(s,'stand');assert.equal(s.weakBreakCount,breaks);
    if(s.status==='playing') doAct(s,'next');
  }
  assert.equal(s.status,'won');assert.equal(s.roundsPlayed,5);
  assert.equal(rt.computeQueries(s,d).victory,true);
  assert.equal(doAct(s,'leave').exit,true);
}
{
  const s=rt.createState(d,72);
  for(let n=0;n<5;n++) {
    Object.assign(s,{stage:'turn',turn:0,player:[7,8],dealer:[10,11],enemyStood:true});
    doAct(s,'stand');if(s.status==='playing')doAct(s,'next');
  }
  assert.equal(s.status,'lost');
  const a=rt.createState(d,3);assert.equal(doAct(a,'forfeit').exit,true);
  assert.equal(rt.computeQueries(a,d).aborted,true);
}
// 示例数据和素材都能从本工程读取，运行时与宿主交付路径一致。
const {dir,local,input} = require('./blackjack-fixture');
const project = local ? require('../core/project').createProject({gameDir:dir}) : null;
const profile = project && Mini.profileOf(project.sys());
const images = new Set(project ? project.listImages('pictures') :
  [input.background,...input.dark.rivals.flatMap(r=>r.phases.map(p=>p.portrait))]);
const demo = project ? Mini.sanitizeSchemes(profile.schemes,project.sys(),project,profile.library)[0] :
  rt.makeScheme({...Mini.Library.template(),...input},{images});
const pack=JSON.parse(JSON.stringify(game.pack(demo)));
const restored=game.unpack(pack,images);
assert.deepEqual(restored.missing,[]);
assert.deepEqual(restored.data,pack);
const plain=game.unpack({...pack,scripts:{opening:'bad'}},new Set());
assert.ok(plain.missing.length>=4);
assert.equal(plain.data.dark.rivals[0].phases[0].portrait,'');
assert.equal(plain.data.scripts,undefined);
assert.equal(game.start(plain.data,42).stage,'brief');
assert.equal(demo.dark.rivals.length,4);
assert.equal(demo.dark.rivals[1].chips,18);
assert.equal(demo.dark.rivals[1].buy,true);
if(local)assert.equal(fs.readFileSync(path.join(dir,Mini.PLUGIN_FILE),'utf8'),fs.readFileSync(Mini.SOURCE,'utf8'));
const {auto}=require('./blackjack-boss-balance');
assert.deepEqual(input,pack);
function battle(id=0,n=36){
  const s=game.start(demo,n,id);
  doAct(s,'begin',demo);
  return s;
}
function go(s,...keys){for(const key of keys)doAct(s,key,demo);}
function finish(s,player,dealer){
  Object.assign(s,{stage:'turn',turn:0,player,dealer,enemyStood:true});
  go(s,'stand');
}
// 配满八张才能开场。旧暗选方案仍走原流程，新方案同一人贯穿三个阶段。
{
  const s=game.start(demo,17);
  go(s,'minus1');
  assert.equal(game.play(s,demo,'begin').ok,false);
  assert.equal(game.play(s,demo,'plus0').ok,false);
  go(s,'plus2','begin');
  assert.deepEqual([...s.piles[0],...s.hands[0]].sort(),[0,0,1,2,2,2,3,3]);
  assert.deepEqual(game.start({...pack,dark:{...pack.dark,battle:false}},17).stage,'order');
  const edit=structuredClone(pack);
  edit.dark.rivals[0].phases[0].name='测试';
  assert.deepEqual(game.pack(edit).dark.rivals[0].phases.map(x=>x.name),['测试','测试','测试']);
  edit.dark.rivals[0].phases[2].charges=0;
  assert.throws(()=>game.pack(edit),/出千次数/);
}
// 让局不交已选技能，消耗一次出千。下一手补到三张，满手可让但不送牌。
{
  const s=battle(), old=s.hands[0][0];
  go(s,'slot0','yield','back');
  assert.equal(s.chips,8);assert.equal(s.charges,1);
  go(s,'yield','reserve1');
  assert.deepEqual(s.hands[0],[old,1]);assert.equal(s.chips,6);
  assert.equal(s.charges,0);assert.equal(s.losses,1);
  go(s,'next');assert.equal(s.intent,'rest');assert.equal(s.hands[0].length,3);
  go(s,'yield','pay','next');assert.equal(s.intent,'rest');
  assert.equal(s.hands[0].length,3);
  s.chips=1;assert.ok(!game.actions(s).includes('yield'));
}
// 破甲后同一人换阶段，只补相应的护甲和出千，不补筹码、生命或技能。
{
  const s=battle();
  for (const [phase,broken,charges] of [[0,0,1],[0,1,0],[1,2,2],[2,3,3],[2,3,2]]) {
    assert.equal(s.phase,phase);assert.equal(s.rival,0);assert.equal(s.charges,charges);
    go(s,'commit');finish(s,[10,11],[7,8]);
    assert.equal(s.weakBreakCount,broken);assert.equal(s.bossChips,0);
    if(s.status==='playing')go(s,'next');
  }
  assert.equal(s.status,'won');assert.equal(s.hands[0].length,3);
  assert.equal(s.roundsPlayed,5);
}
// 过载胜负都翻倍，伤害不穿甲。甲破的下一手才扣生命。
{
  for(const win of [true,false]){
    const s=battle();
    s.chips=s.bossChips=0;s.hands[0]=[2,3];
    go(s,'slot0','slot1','commit');
    finish(s,win?[10,11]:[3,4],[8,9]);
    assert.equal(s.playerArmor,win?1:0);
    assert.equal(s.weakBreakCount,win?1:0);
    assert.equal(s.hp,2);assert.equal(s.bossHp,2);
    if(!win){
      go(s,'next');s.hands[0]=[0,3];go(s,'slot0','slot1','commit');finish(s,[3,4],[8,9]);
      assert.equal(s.status,'lost');
    }
  }
}
// 神抽范围依阶段增加。只在第三阶段能连续挑。禁言或强制续牌都能阻断。
for(const i of [0,1,2]){
  const s=battle();s.phase=i;
  Object.assign(s,{dealer:[3,4],player:[5,8],deck:[1,2,11,6,7,9,10]});
  go(s,'commit','respond');assert.equal(s.dealer[2],i?11:2);
  s.turn=1;go(s,'respond');
  assert.deepEqual(s.dealer,[[3,4,2,1],[3,4,11],[3,4,11,2]][i]);
}
for(const id of [0,3]){
  const s=battle();s.hands[0]=[id];s.deck=[1,10,2,3];s.dealer=[4,7];
  go(s,'slot0','commit','respond');
  assert.equal(s.active,'rest');assert.equal(s.dealer[2],1);
}
// 王女花真筹码续招，最多加到 21，爆牌不能救。第三阶段破甲后不补次数。
{
  const s=battle(1);
  go(s,'yield','reserve0','next');
  assert.equal(s.bossChips,15);assert.ok(s.bought);
  assert.equal(rt.computeQueries(s,demo).rivalNumber,2);
  go(s,'commit');finish(s,[8,11],[10,9]);assert.equal(s.lastRound.dealer,20);
  s.bossChips=3;go(s,'next');assert.equal(s.intent,'rest');
  s.phase=2;s.active='crown';finish(s,[8,11],[10,9]);assert.equal(s.lastRound.dealer,21);
  finish(s,[8,11],[10,9,4]);assert.equal(s.lastRound.kind,'win');
}
// 罪木的阈值逐级提高。盾子选取最大牌的范围从 2 张到 4 张到全堆。
for(const i of [0,1,2]){
  const g=battle(2);g.phase=i;
  finish(g,[10,8+i],[6,7]);assert.equal(g.lastRound.kind,'push');
  finish(g,[10,9+i],[6,7]);assert.equal(g.lastRound.kind,'win');
  const t=battle(3);t.phase=i;t.deck=[1,2,4,5,11,3,7];
  go(t,'commit');assert.ok(!game.actions(t).includes('stand'));
  go(t,'hit');assert.equal(t.player.at(-1),[2,5,11][i]);
  const c=battle(3);c.phase=i;c.deck=[1,2,4,5,11,3,7];c.hands[0]=[1];
  go(c,'slot0','commit','confirm','hit');assert.equal(c.player.at(-1),1);
}
// 每手 11 张数字牌守恒，整场 8 张技能牌守恒。换阶段不换人、不倒退。
for(let id=0;id<demo.dark.rivals.length;id++) {
  const r=demo.dark.rivals[id];
  assert.equal(new Set(r.phases.map(p=>p.name)).size,1);
  assert.deepEqual(r.phases.map(p=>p.charges),[1,2,3]);
  let wins=0, rounds=0;
  for(let n=0;n<200;n++){
    const s=game.start(demo,n*813223+1,id);
    let limit=500;
    while(s.status==='playing'){
      assert.ok(--limit>0);
      const previous=s.phase;
      doAct(s,auto(s,n%4),demo);
      assert.equal(s.rival,id);assert.ok(s.phase>=previous && s.phase<=2);
      assert.deepEqual([...s.player,...s.dealer,...s.deck].sort((a,b)=>a-b),deck);
      assert.ok(s.hands[0].length<=3);
      const pool=[...s.hands[0],...s.piles[0],...s.discards[0]];
      assert.deepEqual(pool.sort(),[0,0,1,1,2,2,3,3]);
    }
    rounds+=s.roundsPlayed;wins+=Number(s.status==='won');
    if(s.status==='won')assert.equal(s.weakBreakCount,3);
  }
  assert.ok(wins>0 && wins<200);
  console.log(r.name,'200 场结束，平均手数',rounds/200);
}
console.log('经典暗选、BOSS 三阶段、让局、护甲、配牌、出千、示例与结果查询通过。');
