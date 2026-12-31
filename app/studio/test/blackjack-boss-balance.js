'use strict';
// node app/studio/test/blackjack-boss-balance.js [每种打法的样本数]
// 固定种子，四种策略都用均衡套牌。只使用桌面可见信息和公开余牌计数。
const h=require('../web/minigame-blackjack-runtime.js').hidden21;
const {input}=require('./blackjack-fixture');
const d=h.pack(input);
const total=a=>a.reduce((x,y)=>x+y,0);
function auto(s,style) {
  const {stage,player,selected,hands,arrangement,known}=s;
  const hand=hands[0],score=total(player),up=total(s.dealer.slice(1));
  const pick=ids=>ids.find(id=>hand.includes(id));
  if(stage==='brief')return 'begin';
  if(stage==='plan'){
    if(!hand.length || !style || selected.length===2)return 'commit';
    if(style===1)return selected.length?'commit':'slot0';
    const anti=s.intent==='draw'?[3,0]:s.intent==='guard'?[0]:s.intent==='trap'?[1,0]:s.intent==='crown'?[0,3]:[];
    const id=pick(anti);
    if(!selected.length){
      const risky={trap:score>=14&&!hand.includes(0),guard:score<16&&up>5,draw:score<17&&up>=5,crown:score<14&&up>=8};
      if(style===3 && risky[s.intent] && s.chips>=s.yieldCost && !s.bonus &&
         hand.length<3 && s.piles[0].includes(1) && !hand.includes(1))return 'yield';
      if(style>=2&&hand.includes(1)&&score<19&&s.phase!==2)return 'slot'+hand.indexOf(1);
      if(id!==undefined && (score!==21||s.intent==='trap') && (s.intent!=='trap'||score>10) && (s.intent!=='guard'||score<19+s.phase)) return 'slot'+hand.indexOf(id);
      const single=pick(up>=8?[3,1]:[1]);
      if(single===3||single===1&&score<18)return 'slot'+hand.indexOf(single);
    } else {
      const n=hand[selected[0]], alt=pick(n===3 && up>=7?[2]:n===0 && score<16?[1]:[]);
      if(alt!==undefined)return 'slot'+hand.indexOf(alt);
    }
    return 'commit';
  }
  if(stage==='reserve')return 'reserve1';
  if(stage==='scry'){
    const best=Math.max(0,...arrangement.filter(n=>n+score<=21));
    return best&&arrangement[0]!==best?'move'+arrangement.indexOf(best):'confirm';
  }
  if(stage==='turn'){
    if(s.turn)return 'respond';
    if(s.force[0])return 'hit';
    if(score>=21)return 'stand';
    if(style>=2&&known[0].length)return score+known[0][0]<=21?'hit':'stand';
    return score<(style>=2&&s.active==='draw'?19:17)?'hit':'stand';
  }
  return 'next';
}
function simulate(id,k,n=600) {
 let win=0,rounds=0,pass=0,two=0,third=0;
 for(let i=0;i<n;i++){
  const s=h.start(d,813223*i+1,id);let limit=450;
  while(s.status==='playing'&&limit--){
   const a=auto(s,k);
   if(a==='yield')pass++;
   if(a==='commit' && s.selected.length===2)two++;
   if(!h.play(s,d,a).ok)throw Error(s.stage+' '+a);
  }
  if(limit<=0)throw Error('limit');
  win+=Number(s.status==='won');rounds+=s.roundsPlayed;third+=Number(s.phase===2);
 }
 return [win/n*100,rounds/n,pass/n,two/n,third/n*100].map(y=>+y.toFixed(1));
}

if(require.main===module){
  const n=Number(process.argv[2]||2000);
  if(!Number.isSafeInteger(n)||n<1)throw Error('样本数需为正整数');
  const table=[];
  d.dark.rivals.forEach((r,id)=>{
    ['不用技能','每手用首张','针对出千','针对出千并择机让局'].forEach((strategy,k)=>{
      const [win,rounds,pass,two,third]=simulate(id,k,n);
      table.push({对手:r.phases[0].name,策略:strategy,场数:n,通关率:win+'%',平均手数:rounds,平均让局:pass,平均过载:two,进入三阶段:third+'%'});
    });
  });
  console.table(table);
}
module.exports={auto,simulate};
