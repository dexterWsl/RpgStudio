'use strict';
// node app/studio/test/minigame.js
// 小游戏·21点：纯规则、轮次/结束条件、查询、画面/按钮校验、语法编译、方案保存/启用、宿主+玩法两个 MZ 插件的拆装与修复。
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), http = require('node:http');
const Mini = require('../core/minigame-blackjack.js');
const Host = require('../core/minigame-host.js');
const rules = Mini.rules;
const { blankData } = require('../core/blank');
const { createStudio } = require('../handler');
const patch = require('../core/patch');

function scheme(over = {}) {
  const rules = { ...Mini.rules.defaultRules(), turnMode: 'classic', ...(over.rules || {}) };
  const base = {
    id: 1, name: '测试方案', title: '测试牌桌', opponent: '对手', rules,
    screens: [{ id: 's1', name: '牌桌', slot: 'playerTurn', image: '#图片 bg', lines: [], buttons: [
      { id: 'b1', label: '要牌', x: 30, y: 91, w: 14, h: 7, style: 'button', bind: { type: 'rule', action: 'hit' } },
      { id: 'b2', label: '停牌', x: 46, y: 91, w: 14, h: 7, style: 'button', bind: { type: 'rule', action: 'stand' } },
      { id: 'b3', label: '彩蛋', x: 78, y: 20, w: 14, h: 7, style: 'hotspot', bind: { type: 'script', text: '#变量 挑衅次数 +1\n#开关 惹恼女王 开' } },
    ] }],
  };
  for (const k of Object.keys(over)) if (k !== 'rules') base[k] = over[k];
  return base;
}
function setup(st, { player, dealer, chips, rounds, wins = 0, losses = 0, pushes = 0, bet = 2 }) {
  st.status = 'playing'; st.stage = 'player'; st.player = player; st.dealer = dealer; st.dealerHidden = true;
  st.chips = chips == null ? 12 : chips; st.roundsPlayed = rounds == null ? 0 : rounds;
  st.wins = wins; st.losses = losses; st.pushes = pushes; st.wager = bet; st.lastRound = null; st.playerDeck = []; st.enemyDeck = []; st.enemyStood = false; st.caps = null;
  st.sidePlans = null; st.sideRuleText = { player: '不限', enemy: '不限' }; st.debuffActive = null; st.weakExposed = false; st.weakBreakClicks = 0; st.endReason = '';
  return st;
}

async function run() {
  // ---------- 拆分边界：宿主不认识 21点，玩法源码不带具体角色 ----------
  const hostSrc = fs.readFileSync(Host.SOURCE, 'utf8'), gameSrc = fs.readFileSync(Mini.SOURCE, 'utf8');
  assert.match(hostSrc, /registerGame/); assert.match(hostSrc, /RpgStudioMiniGames/); assert.match(hostSrc, /function finish/);
  const help = gameSrc.match(/^\/\*:[\s\S]*?@help([\s\S]*?)\*\//)?.[1];
  assert.ok(help, 'MZ 插件文件顶部要包含写法帮助');
  for (const term of [...Mini.PARAMS, ...Mini.QUERIES]) {
    for (const name of term.names) assert.ok(help.includes(name), '帮助缺少 ' + name);
  }
  for (const word of ['#小游戏 21点', '#背景', '#立绘', '#发动技能', '#获得技能', '#等待', '#图片', '#清图', '#开关', '#变量', '#如果', '#否则', '#结束', '@文件名.ogg', ...Object.values(Mini.descriptors().hooks)]) {
    assert.ok(help.includes(word), '帮助缺少 ' + word);
  }
  assert.doesNotMatch(hostSrc, /blackjack|21点|塞蕾丝缇雅|celes/i, '通用宿主源码不能出现具体玩法/角色');
  assert.match(gameSrc, /host\.registerGame\(/); assert.match(gameSrc, /class Scene_Blackjack/);
  assert.doesNotMatch(gameSrc, /塞蕾丝缇雅|celes/i, '21点玩法源码不能内置具体角色/方案');

  // ---------- 演出只读取快照，逐张展示真实牌序 ----------
  {
    const legacy = scheme(); delete legacy.rules.dealSpeed;
    const table = rules.makeScheme(legacy);
    assert.equal(table.rules.dealSpeed, 'normal');
    assert.doesNotThrow(() => rules.validateRules(legacy.rules));
    assert.deepEqual(rules.parseOverrides(['发牌动画=快速']), { dealSpeed: 'fast' });
    assert.deepEqual(rules.overridesToText({ dealSpeed: 'off' }), ['发牌动画=关闭']);
    assert.throws(() => rules.parseOverrides(['发牌动画=随便']), /发牌动画/);
    const state = rules.createState(table, 321);
    const before = rules.tableSnapshot(state);
    assert.ok(rules.act(state, table, 'hit').ok);
    assert.deepEqual(before.player, []); assert.deepEqual(before.dealer, []);
    const saved = structuredClone(state);
    const hit = rules.cardSequence(before, state, 'hit');
    assert.deepEqual(hit.map(s => [s.kind, s.side]), [['deal', 'player'], ['deal', 'dealer']]);
    assert.deepEqual(hit[0].to.player, state.player);
    assert.deepEqual(hit[0].to.dealer, [], '不能抢先展示对手抽到的牌');
    assert.deepEqual(hit[1].to.dealer, state.dealer);
    assert.deepEqual(rules.cardSequence(before, state, 'hit', 'off'), []);
    assert.ok(rules.cardSequence(before, state, 'hit', 'slow')[0].frames > hit[0].frames);
    assert.ok(rules.cardSequence(before, state, 'hit', 'fast')[0].frames < hit[0].frames);
    assert.deepEqual(state, saved, '创建动作不能再抽一次牌、修改随机数或触发事件');

    const turn = { ...state, dealer: ['S-2'], dealerHidden: false };
    const settled = { ...turn, dealer: ['S-2', 'H-5', 'C-10'], enemyStood: true, chips: 10, roundsPlayed: 1, lastRound: { net: -2 } };
    const moves = rules.cardSequence(turn, settled, 'stand');
    assert.deepEqual(moves.map(s => s.kind), ['stand', 'deal', 'deal', 'settle']);
    assert.equal(moves[1].to.enemyStood, false);
    assert.deepEqual(moves[2].to.dealer, settled.dealer);
    assert.equal(moves.at(-1).from.chips, 12); assert.equal(moves.at(-1).to.chips, 10);
    assert.deepEqual(rules.cardSequence(settled, turn, 'next').map(s => s.kind), ['collect', 'deal', 'deal']);
    assert.deepEqual(rules.cardSequence({ ...turn, dealerHidden: true }, turn, 'stand').map(s => s.kind), ['stand', 'reveal']);
    const forced = { ...settled, player: ['H-8', 'C-9'], dealer: ['S-10', 'D-9'] };
    const replay = rules.cardSequence(turn, forced, 'break');
    assert.equal(replay[0].kind, 'collect');
    assert.deepEqual(replay.at(-2).to.player, forced.player);
    assert.deepEqual(replay.at(-2).to.dealer, forced.dealer);
    const first = rules.cardSequence(null, { ...turn, player: [] }, 'opening');
    assert.deepEqual(first.map(s => s.side), ['dealer']);
  }

  // ---------- 纯规则：发牌固定 seed、停牌/比大小/查询 ----------
  const d = rules.makeScheme(scheme(), { images: new Set(['bg']) });
  const a = rules.createState(d, 424242), b = rules.createState(d, 424242);
  assert.deepEqual(a.player, b.player); assert.deepEqual(a.dealer, b.dealer);
  assert.equal(a.chips, 12); assert.equal(a.roundsPlayed, 0); assert.equal(a.dealerHidden, true);

  // 轮 1：18 对 17 -> 胜 +2；查询读到的仍是进行中
  setup(a, { player: ['S-10', 'H-8'], dealer: ['D-10', 'C-7'], chips: 12 });
  let res = rules.act(a, d, 'stand');
  assert.equal(res.ok, true); assert.equal(a.stage, 'roundOver'); assert.equal(a.lastRound.result, 'win'); assert.equal(a.chips, 14);
  assert.equal(a.roundsPlayed, 1); assert.equal(a.wins, 1); assert.equal(a.lastRound.playerTotal, 18); assert.equal(a.lastRound.dealerTotal, 17);
  let q = rules.computeQueries(a, d);
  assert.equal(q.victory, false); assert.equal(q.complete, false); assert.equal(q.chips, 14); assert.equal(q.net, 2); assert.equal(q.wins, 1);
  assert.equal(rules.actionAvailable(a, d, 'next'), true); assert.equal(rules.actionAvailable(a, d, 'hit'), false);
  assert.equal(rules.act(a, d, 'next').ok, true); assert.equal(a.stage, 'player'); assert.equal(a.roundsPlayed, 1); assert.ok(a.player.length === 0 && a.dealer.length === 0);

  // 最后一轮：16 -> 赢到 18，达到目标筹码，胜利并结束
  setup(a, { player: ['S-A', 'H-9'], dealer: ['D-10', 'C-7'], chips: 16, rounds: 5 });
  res = rules.act(a, d, 'stand');
  assert.equal(a.status, 'won'); assert.equal(a.endReason, 'target'); assert.equal(a.chips, 18); assert.equal(a.roundsPlayed, 6);
  q = rules.computeQueries(a, d); assert.equal(q.victory, true); assert.equal(q.complete, true); assert.equal(q.defeat, false); assert.equal(rules.resultOf(a), 1);
  assert.equal(rules.actionAvailable(a, d, 'leave'), true); assert.equal(rules.act(a, d, 'leave').exit, true);
  assert.equal(rules.act(a, d, 'hit').error, '牌局已经结束。');

  // 打满轮数仍未达标：按 roundsResult 结束
  const dLoseRounds = rules.makeScheme(scheme({ name: '轮数耗尽', rules: { rounds: 1, targetChips: 0, maxLosses: 0, roundsResult: 'lose' } }), { images: new Set(['bg']) });
  const sRounds = setup(rules.createState(dLoseRounds, 1), { player: ['S-10', 'H-8'], dealer: ['D-10', 'C-7'], chips: 10, rounds: 0 });
  rules.act(sRounds, dLoseRounds, 'stand'); assert.equal(sRounds.status, 'lost'); assert.equal(sRounds.endReason, 'rounds'); assert.equal(rules.computeQueries(sRounds, dLoseRounds).defeat, true);
  const dDrawRounds = rules.makeScheme(scheme({ name: '轮数平局', rules: { rounds: 1, targetChips: 0, maxLosses: 0, roundsResult: 'draw' } }), { images: new Set(['bg']) });
  const sDraw = setup(rules.createState(dDrawRounds, 1), { player: ['S-10', 'H-8'], dealer: ['D-10', 'C-7'], chips: 10, rounds: 0 });
  rules.act(sDraw, dDrawRounds, 'stand'); assert.equal(sDraw.status, 'draw'); assert.equal(rules.computeQueries(sDraw, dDrawRounds).draw, true); assert.equal(rules.resultOf(sDraw), 0);

  // 负局上限 / 破产：先于轮数结束
  const dLossLimit = rules.makeScheme(scheme({ name: '负局上限', rules: { rounds: 6, targetChips: 0, maxLosses: 1, roundsResult: 'win' } }), { images: new Set(['bg']) });
  const sLoss = setup(rules.createState(dLossLimit, 1), { player: ['S-5', 'H-6'], dealer: ['D-10', 'C-K'], chips: 10, rounds: 0 });
  rules.act(sLoss, dLossLimit, 'stand'); assert.equal(sLoss.chips, 8); assert.equal(sLoss.losses, 1); assert.equal(sLoss.status, 'lost'); assert.equal(sLoss.endReason, 'loss_limit');
  const dBust = rules.makeScheme(scheme({ name: '筹码见底', rules: { rounds: 8, targetChips: 0, maxLosses: 0, startChips: 4, bet: 3, roundsResult: 'win' } }), { images: new Set(['bg']) });
  const sBust = setup(rules.createState(dBust, 1), { player: ['S-5', 'H-6'], dealer: ['D-10', 'C-K'], chips: 3, rounds: 0, bet: 3 });
  rules.act(sBust, dBust, 'stand'); assert.equal(sBust.chips, 0); assert.equal(sBust.status, 'lost'); assert.equal(sBust.endReason, 'bankrupt');

  // 要牌爆牌；加倍赢 2 倍底注；黑杰克天然判定
  assert.equal(rules.isNatural(['S-A', 'H-K']), true); assert.equal(rules.isNatural(['S-A', 'H-9']), false);
  const sHit = setup(rules.createState(d, 1), { player: ['S-10', 'H-6'], dealer: ['D-10', 'C-7'], chips: 12, rounds: 0 });
  sHit.playerDeck = ['S-K']; res = rules.act(sHit, d, 'hit'); assert.deepEqual(res.drawn, ['S-K']);
  assert.equal(rules.handValue(sHit.player).total, 26); assert.equal(sHit.lastRound.reason, 'bust'); assert.equal(sHit.chips, 10); assert.equal(sHit.dealer.length, 2);
  const sDouble = setup(rules.createState(d, 1), { player: ['S-10'], dealer: ['D-10', 'C-7'], chips: 12, rounds: 0 });
  sDouble.playerDeck = ['S-9'];
  res = rules.act(sDouble, d, 'double');
  assert.equal(res.ok, true); assert.equal(sDouble.wager, 4); assert.equal(sDouble.lastRound.result, 'win'); assert.equal(sDouble.chips, 16); assert.equal(rules.handValue(sDouble.player).total, 19);
  assert.equal(rules.act(setup(rules.createState(d, 1), { player: ['S-5', 'H-6'], dealer: ['D-10', 'C-7'], chips: 12 }), d, 'double').error, '抽到第一张牌后才能加倍。');
  const sNoDouble = setup(rules.createState(rules.makeScheme(scheme({ name: '不可加倍', rules: { allowDouble: false } }), { images: new Set(['bg']) }), 1), { player: ['S-5', 'H-6'], dealer: ['D-10', 'C-7'], chips: 12, rounds: 0 });
  assert.equal(rules.act(sNoDouble, rules.makeScheme(scheme({ name: '不可加倍2', rules: { allowDouble: false } }), { images: new Set(['bg']) }), 'double').error, '本局不允许加倍。');

  // 中途退出：不算胜利/失败，但可单独查询
  const sQuit = setup(rules.createState(d, 1), { player: ['S-5', 'H-6'], dealer: ['D-10', 'C-7'], chips: 12, rounds: 0 });
  rules.act(sQuit, d, 'forfeit'); assert.equal(sQuit.status, 'aborted'); assert.equal(sQuit.endReason, 'forfeit');
  q = rules.computeQueries(sQuit, d); assert.equal(q.aborted, true); assert.equal(q.complete, false); assert.equal(q.defeat, false); assert.equal(q.victory, false);
  assert.equal(rules.actionAvailable(sQuit, d, 'leave'), true); assert.equal(rules.actionAvailable(sQuit, d, 'next'), false);

  // ---------- 轮次结果条件（剧情杀）与弱点击破 ----------
  {
    const oldSw = globalThis.$gameSwitches, oldVar = globalThis.$gameVariables;
    const flags = {};
    globalThis.$gameSwitches = { value: id => !!flags['s' + id] };
    globalThis.$gameVariables = { value: id => flags['v' + id] || 0 };
    const infos = new Set(['bg']);
    const noEnd = { rounds: 6, targetChips: 0, maxLosses: 0, roundsResult: 'lose' };
    try {
      // 必输 + 继续：按游戏逻辑把玩家 20 对庄家 21，结算记负但整局继续；之后按正常结束规则走
      const dLose = rules.makeScheme(scheme({ name: '剧情必输测试', rules: noEnd, outcomes: [{ kind: 'switch', target: 1, value: true, rounds: '1', result: 'lose', after: 'continue' }] }), { images: infos });
      flags.s1 = true;
      const lose = setup(rules.createState(dLose, 1), { player: ['S-10', 'H-8'], dealer: ['D-10', 'C-7'], chips: 12 });
      const loseRes = rules.act(lose, dLose, 'stand');
      assert.equal(loseRes.ok, true); assert.match(loseRes.message, /剧情杀/);
      assert.equal(lose.status, 'playing'); assert.equal(lose.endReason, ''); assert.equal(lose.stage, 'roundOver');
      assert.equal(lose.chips, 10); assert.equal(lose.losses, 1); assert.equal(lose.roundsPlayed, 1);
      assert.equal(rules.handValue(lose.player).total, 20); assert.equal(rules.handValue(lose.dealer).total, 21);
      assert.equal(lose.lastRound.scripted.source, 'condition'); assert.equal(lose.lastRound.scripted.result, 'lose'); assert.equal(lose.lastRound.scripted.after, 'continue');
      assert.equal(rules.findForcedOutcome({ roundsPlayed: 1, chips: 10 }, dLose), null, '轮次条件只作用于第 1 轮');
      // 必赢 + 结束整局：改写成 21 对 20，不管筹码/轮数如何直接以胜利结束
      const dWin = rules.makeScheme(scheme({ name: '剧情必赢测试', rules: noEnd, outcomes: [{ kind: 'switch', target: 1, value: true, rounds: '*', result: 'win', after: 'end' }] }), { images: infos });
      const win = setup(rules.createState(dWin, 1), { player: ['S-10', 'H-8'], dealer: ['D-10', 'C-7'], chips: 12 });
      const winRes = rules.act(win, dWin, 'stand');
      assert.equal(win.status, 'won'); assert.equal(win.endReason, 'scripted'); assert.equal(win.chips, 14); assert.equal(win.wins, 1); assert.equal(win.stage, 'roundOver');
      assert.equal(rules.handValue(win.player).total, 21); assert.equal(rules.handValue(win.dealer).total, 20);
      assert.equal(win.lastRound.scripted.result, 'win'); assert.equal(win.lastRound.scripted.after, 'end'); assert.match(winRes.message, /本轮后整局结束/);
      // 变量条件；条件未命中时仍按自然牌面结算
      const dVar = rules.makeScheme(scheme({ name: '变量条件测试', rules: noEnd, outcomes: [{ kind: 'var', target: 2, op: '>=', amount: 3, rounds: '*', result: 'win', after: 'continue' }] }), { images: infos });
      flags.s1 = false; flags.v2 = 0;
      const natural = setup(rules.createState(dVar, 1), { player: ['S-10', 'H-8'], dealer: ['D-10', 'C-7'], chips: 12 });
      rules.act(natural, dVar, 'stand'); assert.equal(natural.lastRound.scripted, null); assert.equal(natural.chips, 14); assert.equal(natural.lastRound.result, 'win');
      flags.v2 = 3;
      const fromVar = setup(rules.createState(dVar, 1), { player: ['S-5', 'H-6'], dealer: ['D-10', 'C-K'], chips: 12 });
      rules.act(fromVar, dVar, 'stand'); assert.equal(fromVar.chips, 14); assert.equal(fromVar.lastRound.scripted.kind, 'var'); assert.equal(rules.handValue(fromVar.player).total, 21);

      // 弱点击破：每次干扰扣信心；归零只触发一次；normal 只标记击破并继续当前牌局
      const wpNormal = { confidenceMax: 2, breakResult: 'normal', after: 'continue', items: [{ id: 'w1', label: '偷窥', damage: 1 }, { id: 'w2', label: '施压', damage: 2 }] };
      const dNormal = rules.makeScheme(scheme({ name: '弱点正常测试', rules: noEnd, weak: wpNormal }), { images: infos });
      const w1 = setup(rules.createState(dNormal, 1), { player: ['S-5', 'H-6'], dealer: ['D-10', 'C-7'], chips: 12 });
      assert.equal(w1.confidence, 2); assert.equal(rules.interferenceAvailable(w1, dNormal, 'w1'), true);
      const hit1 = rules.interfere(w1, dNormal, 'w1'); assert.equal(hit1.ok, true); assert.equal(w1.confidence, 1); assert.equal(w1.weakBroken, false);
      assert.equal(rules.act(w1, dNormal, 'stand').ok, true, 'weak 之后仍能正常停牌');
      const w1b = setup(rules.createState(dNormal, 1), { player: ['S-5', 'H-6'], dealer: ['D-10', 'C-7'], chips: 12 });
      assert.equal(rules.interfere(w1b, dNormal, 'w2').broken, true, '一次伤害 2 直接击破');
      assert.equal(w1b.weakBroken, true); assert.equal(w1b.weakBreakCount, 1); assert.equal(w1b.confidence, 0); assert.equal(w1b.stage, 'player'); assert.equal(w1b.chips, 12);
      assert.equal(rules.computeQueries(w1b, dNormal).weakBroken, true); assert.equal(rules.interferenceAvailable(w1b, dNormal, 'w1'), false);
      assert.equal(rules.interfere(w1b, dNormal, 'w1').error, '弱点已经被击破了。');

      // 弱点击破 → 必赢 + 继续：用 21 对 20 正常结算这一轮，整局继续
      const dBreakWin = rules.makeScheme(scheme({ name: '弱点必赢测试', rules: noEnd, weak: { confidenceMax: 2, breakResult: 'win', after: 'continue', items: [{ id: 'peek', label: '偷窥', damage: 1 }] } }), { images: infos });
      const bw = setup(rules.createState(dBreakWin, 1), { player: ['S-5', 'H-6'], dealer: ['D-10', 'C-7'], chips: 12 });
      assert.equal(rules.interfere(bw, dBreakWin, 'peek').broken, false);
      const bwRes = rules.interfere(bw, dBreakWin, 'peek');
      assert.equal(bwRes.broken, true); assert.equal(bwRes.forced, true); assert.equal(bw.status, 'playing'); assert.equal(bw.stage, 'roundOver'); assert.equal(bw.chips, 14); assert.equal(bw.wins, 1); assert.equal(bw.losses, 0);
      assert.equal(rules.handValue(bw.player).total, 21); assert.equal(rules.handValue(bw.dealer).total, 20); assert.equal(bw.lastRound.scripted.source, 'weak'); assert.equal(bw.lastRound.scripted.result, 'win');
      assert.equal(rules.computeQueries(bw, dBreakWin).weakBroken, true);
      // 弱点击破 → 必输 + 结束整局
      const dBreakLose = rules.makeScheme(scheme({ name: '弱点必输测试', rules: noEnd, weak: { confidenceMax: 1, breakResult: 'lose', after: 'end', items: [{ id: 'peek', label: '偷窥', damage: 1 }] } }), { images: infos });
      const bl = setup(rules.createState(dBreakLose, 1), { player: ['S-5', 'H-6'], dealer: ['D-10', 'C-7'], chips: 12 });
      assert.equal(rules.interfere(bl, dBreakLose, 'peek').forced, true);
      assert.equal(bl.status, 'lost'); assert.equal(bl.endReason, 'scripted'); assert.equal(bl.chips, 10); assert.equal(bl.losses, 1); assert.equal(rules.handValue(bl.player).total, 20); assert.equal(rules.handValue(bl.dealer).total, 21);
      assert.equal(rules.computeQueries(bl, dBreakLose).defeat, true);
      assert.equal(rules.computeQueries(bl, dBreakLose).weakBroken, true);

      // 新方案默认带空 outcomes/weak；非法配置校验
      const plain = rules.makeScheme(scheme(), { images: infos });
      assert.deepEqual(plain.outcomes, []); assert.deepEqual(plain.weak.items, []); assert.equal(plain.weak.confidenceMax, 3);
      assert.throws(() => rules.makeScheme(scheme({ outcomes: [{ kind: 'switch', target: 1, value: true, rounds: 'abc', result: 'win', after: 'end' }] }), { images: infos }), /生效轮次/);
      assert.throws(() => rules.makeScheme(scheme({ weak: { confidenceMax: 2, breakResult: 'win', after: 'continue', items: [{ id: 'w1', label: '偷窥', damage: 0 }] } }), { images: infos }), /1～9/);
      assert.throws(() => rules.makeScheme(scheme({ weak: { confidenceMax: 2, breakResult: 'win', after: 'continue', items: [{ id: 'w1', label: '偷窥', damage: 1 }] }, screens: [{ ...scheme().screens[0], buttons: [{ ...scheme().screens[0].buttons[0], bind: { type: 'weak', item: 'missing' } }] }] }), { images: infos }), /干扰项不存在/);
    } finally {
      if (oldSw === undefined) delete globalThis.$gameSwitches; else globalThis.$gameSwitches = oldSw;
      if (oldVar === undefined) delete globalThis.$gameVariables; else globalThis.$gameVariables = oldVar;
    }
  }

  // ---------- v4.6：开局 0 张，一张一张一轮；天然黑杰克按前两张牌判定 ----------
  {
    const z = setup(rules.createState(d, 1), { player: [], dealer: [], chips: 12 });
    assert.equal(z.player.length, 0); assert.equal(z.dealer.length, 0);
    assert.equal(rules.actionAvailable(z, d, 'hit'), true); assert.equal(rules.actionAvailable(z, d, 'stand'), false); assert.equal(rules.actionAvailable(z, d, 'double'), false);
    assert.equal(rules.act(z, d, 'stand').error, '还没有抽牌，先点「要牌」。');
    z.playerDeck = ['S-9']; z.enemyDeck = ['D-4', 'C-6', 'H-7'];
    let r = rules.act(z, d, 'hit');
    assert.equal(r.ok, true); assert.deepEqual(r.drawn, ['S-9']); assert.deepEqual(r.enemyDrawn, ['H-7']); assert.match(r.message, /第 1 轮抽牌/);
    assert.equal(z.player.length, 1); assert.equal(z.dealer.length, 1); assert.equal(z.dealerHidden, false); assert.equal(z.enemyStood, false); assert.equal(z.stage, 'player');
    // 第 2 轮：你 9+2=11；对手 7+6=13，未到 17 所以还没停牌
    z.playerDeck = ['S-2']; r = rules.act(z, d, 'hit');
    assert.deepEqual(r.drawn, ['S-2']); assert.deepEqual(r.enemyDrawn, ['C-6']); assert.match(r.message, /第 2 轮抽牌/);
    assert.equal(rules.handValue(z.player).total, 11); assert.equal(rules.handValue(z.dealer).total, 13); assert.equal(z.enemyStood, false); assert.equal(z.stage, 'player');
    // 第 3 轮：你 11+5=16；对手 13+4=17 正好停牌；之后你停牌 → 16 负 17
    z.playerDeck = ['H-5']; z.enemyDeck = ['D-4']; r = rules.act(z, d, 'hit');
    assert.match(r.message, /第 3 轮抽牌/); assert.equal(rules.handValue(z.player).total, 16); assert.equal(rules.handValue(z.dealer).total, 17); assert.equal(z.enemyStood, true); assert.equal(z.stage, 'player');
    r = rules.act(z, d, 'stand'); assert.equal(z.stage, 'roundOver'); assert.equal(z.lastRound.result, 'lose'); assert.equal(z.chips, 10);

    // 天然黑杰克：前两张牌正好 21（从 1 张抽到第 2 张，或从 0 张抽第 2 轮）
    const nat = setup(rules.createState(d, 1), { player: ['S-10'], dealer: ['D-10', 'C-7'], chips: 12 });
    nat.playerDeck = ['S-A']; r = rules.act(nat, d, 'hit');
    assert.equal(nat.lastRound.result, 'blackjack'); assert.equal(nat.lastRound.reason, 'player_natural'); assert.equal(nat.chips, 15); assert.equal(nat.wins, 1); assert.equal(nat.blackjacks, 1);
    assert.match(r.message, /黑杰克/); assert.equal(nat.stage, 'roundOver');
    // 对手前两张正好 21：玩家停牌也负
    const dnat = setup(rules.createState(d, 1), { player: ['S-10'], dealer: ['D-10'], chips: 12 });
    dnat.enemyDeck = ['H-A']; r = rules.act(dnat, d, 'stand');
    assert.equal(dnat.lastRound.result, 'lose'); assert.equal(dnat.lastRound.reason, 'dealer_natural'); assert.equal(dnat.chips, 10); assert.match(r.message, /对手黑杰克/);
    // 双方前两张都是 21 → 平局，不输不赢
    const both = setup(rules.createState(d, 1), { player: ['S-10'], dealer: ['D-10'], chips: 12 });
    both.playerDeck = ['S-A']; both.enemyDeck = ['H-A']; r = rules.act(both, d, 'hit');
    assert.equal(both.lastRound.result, 'push'); assert.equal(both.lastRound.reason, 'both_natural'); assert.equal(both.chips, 12); assert.equal(both.pushes, 1); assert.match(r.message, /双方都是黑杰克/);
    // 三张牌凑到 21 不算黑杰克（只按普通 21 比大小）
    const three = setup(rules.createState(d, 1), { player: ['S-10', 'H-5'], dealer: ['D-10', 'C-7'], chips: 12 });
    three.playerDeck = ['S-6']; r = rules.act(three, d, 'hit');
    assert.equal(three.lastRound.result, 'win'); assert.equal(three.blackjacks, 0); assert.equal(three.chips, 14);
  }

  // ---------- v4.5：轮流抽牌、每轮最大牌、立绘点击干扰 ----------
  {
    const infos = new Set(['bg']);
    const sum = a => a.reduce((x, y) => x + y, 0);
    // 轮流抽牌：你抽 1 张后，对手立刻抽 1 张；对手到 17 点停牌
    const p1 = setup(rules.createState(d, 1), { player: ['S-10', 'H-6'], dealer: ['D-10', 'C-5'], chips: 12 });
    p1.playerDeck = ['S-3']; p1.enemyDeck = ['H-2'];
    let hit = rules.act(p1, d, 'hit');
    assert.equal(hit.ok, true); assert.deepEqual(hit.drawn, ['S-3']); assert.deepEqual(hit.enemyDrawn, ['H-2']); assert.match(hit.message, /对手抽到/);
    assert.equal(rules.handValue(p1.player).total, 19); assert.equal(rules.handValue(p1.dealer).total, 17);
    assert.equal(p1.enemyStood, true); assert.equal(p1.stage, 'player');
    // 对手回合抽爆 → 本轮立刻算玩家胜
    const p2 = setup(rules.createState(d, 1), { player: ['S-10', 'H-6'], dealer: ['D-10', 'C-6'], chips: 12 });
    p2.playerDeck = ['S-3']; p2.enemyDeck = ['C-K'];
    hit = rules.act(p2, d, 'hit');
    assert.deepEqual(hit.enemyDrawn, ['C-K']); assert.equal(p2.stage, 'roundOver'); assert.equal(p2.lastRound.result, 'win'); assert.equal(p2.lastRound.reason, 'dealer_bust'); assert.equal(p2.chips, 14);
    // 对手起手已经 17 点 → 它的回合直接停牌，不抽牌；之后玩家再抽也不会多抽
    const p3 = setup(rules.createState(d, 1), { player: ['S-10', 'H-5'], dealer: ['D-10', 'C-7'], chips: 12 });
    p3.playerDeck = ['S-2', 'H-3'];
    hit = rules.act(p3, d, 'hit'); assert.deepEqual(hit.enemyDrawn, []); assert.equal(p3.enemyStood, true); assert.equal(p3.dealer.length, 2);
    hit = rules.act(p3, d, 'hit'); assert.equal(rules.handValue(p3.player).total, 20); assert.equal(p3.stage, 'player'); assert.equal(p3.enemyStood, true);

    // 每轮最大牌：起手和后续牌堆都只含上限内的牌；未配置的轮次不限
    const capScheme = rules.makeScheme(scheme({ name: '每轮上限测试', rules: { rounds: 2, targetChips: 0, maxLosses: 0, roundsResult: 'lose' }, roundCaps: [{ rounds: '1', playerMax: 5, enemyMax: 10 }, { rounds: '2', playerMax: 10, enemyMax: 5 }] }), { images: infos });
    const cs = rules.createState(capScheme, 7);
    assert.deepEqual(cs.caps, { playerMin: 2, playerMax: 5, enemyMin: 2, enemyMax: 10 });
    for (const card of cs.player.concat(cs.playerDeck)) assert.ok(rules.cardInfo(card).value <= 5, '玩家不能抽到超过 5 的牌：' + card);
    for (const card of cs.dealer.concat(cs.enemyDeck)) assert.ok(rules.cardInfo(card).value <= 10, '对手不能抽到超过 10 的牌：' + card);
    assert.deepEqual(rules.capsForRound(capScheme, 2), { playerMin: 2, playerMax: 10, enemyMin: 2, enemyMax: 5 });
    assert.deepEqual(rules.capsForRound(capScheme, 3), { playerMin: 2, playerMax: 11, enemyMin: 2, enemyMax: 11 });
    assert.deepEqual(rules.capsForRound(rules.makeScheme(scheme({ roundCaps: [{ rounds: '*', playerMax: 8, enemyMax: 6 }] }), { images: infos }), 9), { playerMin: 2, playerMax: 8, enemyMin: 2, enemyMax: 6 });
    // 小上限/大上限都能改写牌面：不超出各自上限，且点数关系成立
    const hw = rules.scriptedHandsForCaps({ playerMax: 5, enemyMax: 10 }, 'win');
    assert.ok(hw.player.every(v => v <= 5)); assert.ok(hw.dealer.every(v => v <= 10)); assert.equal(sum(hw.player), 21); assert.equal(sum(hw.dealer), 20);
    const hl = rules.scriptedHandsForCaps({ playerMax: 5, enemyMax: 10 }, 'lose');
    assert.ok(hl.player.every(v => v <= 5)); assert.ok(hl.dealer.every(v => v <= 10)); assert.equal(sum(hl.player), 20); assert.equal(sum(hl.dealer), 21);
    const low = rules.scriptedHandsForCaps({ playerMax: 2, enemyMax: 2 }, 'win');
    assert.ok(low.player.every(v => v === 2) && low.dealer.every(v => v === 2)); assert.ok(sum(low.player) > sum(low.dealer)); assert.ok(low.player.length <= 5 && low.dealer.length <= 5);
    // 剧情杀在受上限限制的轮次触发：改写牌面也满足 max
    const cappedOutcome = rules.makeScheme(scheme({ name: '限量剧情杀', rules: { rounds: 6, targetChips: 0, maxLosses: 0, roundsResult: 'lose' }, outcomes: [{ kind: 'var', target: 2, op: '>=', amount: 0, rounds: '1', result: 'win', after: 'continue' }], roundCaps: [{ rounds: '1', playerMax: 5, enemyMax: 10 }] }), { images: infos });
    const oldVar = globalThis.$gameVariables;
    globalThis.$gameVariables = { value: id => id === 2 ? 1 : 0 };
    try {
      const cst = setup(rules.createState(cappedOutcome, 1), { player: ['S-5', 'H-6'], dealer: ['D-10', 'C-7'], chips: 12 });
      const cRes = rules.act(cst, cappedOutcome, 'stand');
      assert.equal(cRes.ok, true); assert.equal(cst.lastRound.scripted.source, 'condition'); assert.equal(cst.chips, 14);
      assert.equal(rules.handValue(cst.player).total, 21); assert.equal(rules.handValue(cst.dealer).total, 20);
      assert.ok(cst.player.every(c => rules.cardInfo(c).value <= 5), '剧情杀改写后玩家牌仍不超过 5');
      assert.ok(cst.dealer.every(c => rules.cardInfo(c).value <= 10), '剧情杀改写后对手牌仍不超过 10');
    } finally { if (oldVar === undefined) delete globalThis.$gameVariables; else globalThis.$gameVariables = oldVar; }

    // 立绘点击区：点击区中心/矩形命中；有可用干扰项才可点；击破后不可再点
    const clickScheme = rules.makeScheme(scheme({ name: '立绘点击测试', weak: { confidenceMax: 2, breakResult: 'normal', after: 'continue', items: [{ id: 'peek', label: '偷窥', damage: 1 }], click: { x: 75, y: 45, w: 30, h: 70, item: 'peek' } } }), { images: infos });
    const cws = setup(rules.createState(clickScheme, 1), { player: ['S-5', 'H-6'], dealer: ['D-10', 'C-7'], chips: 12 });
    const pr = rules.portraitRect(clickScheme, 1104, 621);
    assert.ok(pr && rules.inRect(pr, 1104 * 0.75, 621 * 0.45)); assert.equal(rules.inRect(pr, 300, 300), false);
    assert.equal(rules.portraitInterferenceAvailable(cws, clickScheme), true);
    rules.interfere(cws, clickScheme, 'peek'); assert.equal(cws.confidence, 1); assert.equal(rules.portraitInterferenceAvailable(cws, clickScheme), true);
    rules.interfere(cws, clickScheme, 'peek'); assert.equal(cws.weakBroken, true); assert.equal(rules.portraitInterferenceAvailable(cws, clickScheme), false);
    assert.equal(rules.portraitInterferenceAvailable(Object.assign(cws, { weakBroken: false, stage: 'roundOver' }), clickScheme), false);
    assert.deepEqual(rules.brandNewScheme().roundRules, []); assert.deepEqual(rules.brandNewScheme().weak.click, { x: 79, y: 46, w: 36, h: 74, item: '' });
    assert.throws(() => rules.makeScheme(scheme({ roundCaps: [{ rounds: '1', playerMax: 12, enemyMax: 5 }] }), { images: infos }), /2～11/);
    assert.throws(() => rules.makeScheme(scheme({ roundCaps: [{ rounds: 'x', playerMax: 5, enemyMax: 5 }] }), { images: infos }), /生效轮次/);
    assert.throws(() => rules.makeScheme(scheme({ weak: { confidenceMax: 2, breakResult: 'normal', after: 'continue', items: [{ id: 'peek', label: '偷窥', damage: 1 }], click: { x: 75, y: 45, w: 30, h: 70, item: 'missing' } } }), { images: infos }), /立绘点击干扰绑定/);
  }

  // ---------- v4.7：每轮牌点条件（最大/最小/上下限/指定某张）、击破手势与 Debuff ----------
  {
    const infos = new Set(['bg']);
    const noEnd = { rounds: 3, targetChips: 0, maxLosses: 0, roundsResult: 'lose' };
    // buildDrawPlan：范围 + 指定某张 + 最大/最小正好是
    const plan = rules.buildDrawPlan([{ kind: 'cap', value: 7 }, { kind: 'floor', value: 3 }, { kind: 'exact', draw: 1, value: 6 }, { kind: 'max', value: 7 }, { kind: 'min', value: 3 }]);
    assert.equal(plan.lower, 3); assert.equal(plan.upper, 7);
    assert.deepEqual(plan.plan, { 1: 6, 2: 7, 3: 3 });

    const rrScheme = rules.makeScheme(scheme({ name: '抽牌条件测试', rules: noEnd, roundRules: [{
      rounds: '1',
      player: [{ kind: 'cap', value: 7 }, { kind: 'floor', value: 3 }, { kind: 'exact', draw: 1, value: 6 }, { kind: 'max', value: 7 }, { kind: 'min', value: 3 }],
      enemy: [{ kind: 'cap', value: 10 }, { kind: 'floor', value: 8 }, { kind: 'exact', draw: 1, value: 9 }],
    }] }), { images: infos });
    const rs = rules.createState(rrScheme, 11);
    assert.deepEqual(rs.sidePlans.player.plan, { 1: 6, 2: 7, 3: 3 });
    assert.deepEqual(rs.sidePlans.enemy.plan, { 1: 9 });
    assert.deepEqual(rs.caps, { playerMin: 3, playerMax: 7, enemyMin: 8, enemyMax: 10 });
    let rrHit = rules.act(rs, rrScheme, 'hit');
    assert.equal(rrHit.ok, true); assert.equal(rules.cardInfo(rs.player[0]).value, 6); assert.equal(rules.cardInfo(rs.dealer[0]).value, 9);
    rrHit = rules.act(rs, rrScheme, 'hit'); assert.equal(rules.cardInfo(rs.player[1]).value, 7);
    rrHit = rules.act(rs, rrScheme, 'hit'); assert.equal(rules.cardInfo(rs.player[2]).value, 3);
    assert.deepEqual(rs.player.map(x => rules.cardInfo(x).value), [6, 7, 3], '指定第 1 张=6，最大正好 7、最小正好 3 都会按顺序出现');
    // 每张牌都在范围内；整轮结束时最大/最小正好条件成立
    assert.ok(rs.player.concat(rs.dealer).every(x => rules.cardInfo(x).value >= 3), '牌点不低于下限');
    // 剧情杀改写也遵守“指定第 1 张=6、最大正好 7、最小正好 3、范围 3–7”
    const planForced = rules.createState(rrScheme, 5);
    rules.applyScriptedHands(planForced, 'win', rrScheme);
    const pfVals = planForced.player.map(x => rules.cardInfo(x).value), dfVals = planForced.dealer.map(x => rules.cardInfo(x).value);
    assert.equal(pfVals[0], 6, '指定第 1 张=6 在改写牌面里也成立');
    assert.equal(Math.max(...pfVals), 7); assert.equal(Math.min(...pfVals), 3);
    assert.ok(pfVals.every(v => v >= 3 && v <= 7)); assert.ok(dfVals.every(v => v >= 8 && v <= 10));
    assert.ok(pfVals.reduce((a, b) => a + b, 0) > dfVals.reduce((a, b) => a + b, 0));

    // 上下限范围内改写必然胜/负；floor 也会起作用
    const bounded = rules.scriptedHandsForCaps({ playerMin: 3, playerMax: 7, enemyMin: 8, enemyMax: 10 }, 'win');
    assert.ok(bounded.player.every(v => v >= 3 && v <= 7)); assert.ok(bounded.dealer.every(v => v >= 8 && v <= 10));
    assert.equal(bounded.player.reduce((a, b) => a + b, 0), 21); assert.equal(bounded.dealer.reduce((a, b) => a + b, 0), 20);
    const boundedLose = rules.scriptedHandsForCaps({ playerMin: 3, playerMax: 7, enemyMin: 8, enemyMax: 10 }, 'lose');
    assert.ok(boundedLose.player.every(v => v >= 3 && v <= 7)); assert.ok(boundedLose.dealer.every(v => v >= 8 && v <= 10));
    assert.ok(boundedLose.player.reduce((a, b) => a + b, 0) < boundedLose.dealer.reduce((a, b) => a + b, 0), '上方点数范围内 10/9 无法凑成 21，会自动选 19 对 20 等仍成立的必负点数');

    // 指定某张是 A（11 点）也能抽到 A
    const aceScheme = rules.makeScheme(scheme({ name: 'A点条件', roundRules: [{ rounds: '1', player: [{ kind: 'exact', draw: 1, value: 11 }], enemy: [] }] }), { images: infos });
    const aces = rules.createState(aceScheme, 3);
    rules.act(aces, aceScheme, 'hit'); assert.equal(rules.cardInfo(aces.player[0]).rank, 'A'); assert.equal(rules.cardInfo(aces.player[0]).value, 11);

    // 非法条件：范围倒置、指定值超出范围、同一张冲突、点数范围外
    assert.throws(() => rules.makeScheme(scheme({ roundRules: [{ rounds: '1', player: [{ kind: 'cap', value: 5 }, { kind: 'floor', value: 8 }], enemy: [] }] }), { images: infos }), /最小值大于最大值/);
    assert.throws(() => rules.makeScheme(scheme({ roundRules: [{ rounds: '1', player: [{ kind: 'cap', value: 5 }, { kind: 'exact', draw: 1, value: 8 }], enemy: [] }] }), { images: infos }), /超出了该方/);
    assert.throws(() => rules.makeScheme(scheme({ roundRules: [{ rounds: '1', player: [{ kind: 'exact', draw: 1, value: 5 }, { kind: 'exact', draw: 1, value: 6 }], enemy: [] }] }), { images: infos }), /同时指定了两个不同点数/);
    assert.throws(() => rules.makeScheme(scheme({ roundRules: [{ rounds: '1', player: [{ kind: 'cap', value: 12 }], enemy: [] }] }), { images: infos }), /2～11/);

    // 击破手势：keyX 只暴露不击破，finishWeakBreak 才执行结果；clickX 需按次数点击
    const wKey = rules.makeScheme(scheme({ name: '按键击破测试', rules: noEnd, weak: { confidenceMax: 1, breakTrigger: 'keyX', breakResult: 'normal', after: 'continue', items: [{ id: 'peek', label: '偷窥', damage: 1 }] } }), { images: infos });
    const ks = setup(rules.createState(wKey, 1), { player: ['S-5', 'H-6'], dealer: ['D-10', 'C-7'], chips: 12 });
    const k1 = rules.interfere(ks, wKey, 'peek');
    assert.equal(k1.ok, true); assert.equal(k1.broken, false); assert.equal(k1.exposed, true); assert.equal(ks.weakExposed, true); assert.equal(ks.weakBroken, false); assert.equal(ks.weakBreakCount, 0); assert.equal(ks.stage, 'player');
    assert.match(k1.message, /按 X 键击破/); assert.equal(rules.interferenceAvailable(ks, wKey, 'peek'), false); assert.equal(rules.portraitInterferenceAvailable(ks, wKey), false);
    const notExposed = setup(rules.createState(wKey, 1), { player: ['S-5', 'H-6'], dealer: ['D-10', 'C-7'], chips: 12 });
    assert.equal(rules.finishWeakBreak(notExposed, wKey).ok, false, '尚未暴露弱点的状态不可击破');
    const kb = rules.finishWeakBreak(ks, wKey); assert.equal(kb.ok, true); assert.equal(kb.broken, true); assert.equal(ks.weakBroken, true); assert.equal(ks.weakExposed, false); assert.equal(ks.weakBreakCount, 1); assert.equal(ks.stage, 'player');
    assert.equal(rules.finishWeakBreak(ks, wKey).ok, false, '已经击破后不能再击破');

    const wClicks = rules.makeScheme(scheme({ name: '连点击破测试', rules: noEnd, weak: { confidenceMax: 1, breakTrigger: 'clickX', clicks: 3, breakResult: 'normal', items: [{ id: 'peek', label: '偷窥', damage: 1 }] } }), { images: infos });
    const cs2 = setup(rules.createState(wClicks, 1), { player: ['S-5', 'H-6'], dealer: ['D-10', 'C-7'], chips: 12 });
    const exp = rules.interfere(cs2, wClicks, 'peek'); assert.equal(exp.exposed, true); assert.match(exp.message, /连续点击立绘\/弱点 X 3 次击破/);
    let cb = rules.clickWeakBreak(cs2, wClicks); assert.equal(cb.broken, false); assert.equal(cb.clicked, 1); assert.equal(cs2.weakBreakClicks, 1);
    cb = rules.clickWeakBreak(cs2, wClicks); assert.equal(cb.clicked, 2);
    cb = rules.clickWeakBreak(cs2, wClicks); assert.equal(cb.broken, true); assert.equal(cb.clicked, 3); assert.equal(cs2.weakBroken, true); assert.equal(cs2.weakExposed, false); assert.equal(cs2.weakBroken && cs2.weakBreakClicks, 0);
    assert.equal(rules.clickWeakBreak(cs2, wClicks).ok, false);

    // 击破 → Debuff：之后 N 轮敌人最大牌 −amount；逐轮递减并自动失效
    const wDebuff = rules.makeScheme(scheme({ name: 'Debuff测试', rules: { rounds: 4, targetChips: 0, maxLosses: 0, roundsResult: 'lose' }, roundRules: [{ rounds: '*', player: [], enemy: [{ kind: 'cap', value: 10 }] }], weak: { confidenceMax: 1, breakTrigger: 'auto', breakResult: 'debuff', debuff: { rounds: 2, amount: 3 }, items: [{ id: 'peek', label: '偷窥', damage: 1 }] } }), { images: infos });
    const ds = rules.createState(wDebuff, 1);
    const dr = rules.interfere(ds, wDebuff, 'peek');
    assert.equal(dr.ok, true); assert.equal(dr.broken, true); assert.equal(dr.forced, false); assert.equal(ds.weakBroken, true); assert.equal(ds.stage, 'player'); assert.equal(ds.debuffRounds, 2); assert.equal(ds.debuffAmount, 3);
    assert.match(dr.message, /之后 2 轮.*-3 点/);
    ds.stage = 'roundOver'; rules.act(ds, wDebuff, 'next');
    assert.equal(ds.debuffActive.amount, 3); assert.equal(ds.debuffActive.rounds, 2); assert.equal(ds.debuffRounds, 1); assert.equal(ds.caps.enemyMax, 7); assert.equal(ds.sideRuleText.enemy, '每张≤10 debuff -3');
    for (let n = 0; n < 50; n++) { assert.ok(rules.cardInfo(ds.enemyDeck[n % ds.enemyDeck.length]).value <= 7); break; }
    assert.ok(ds.enemyDeck.every(id => rules.cardInfo(id).value <= 7), 'debuff 生效轮敌方牌堆不超过 7');
    ds.roundsPlayed = 1; ds.stage = 'roundOver'; rules.act(ds, wDebuff, 'next');
    assert.equal(ds.debuffActive.rounds, 1); assert.equal(ds.debuffRounds, 0); assert.equal(ds.caps.enemyMax, 7);
    ds.roundsPlayed = 2; ds.stage = 'roundOver'; rules.act(ds, wDebuff, 'next');
    assert.equal(ds.debuffActive, null); assert.equal(ds.caps.enemyMax, 10, '两轮后 debuff 失效');

    // 新效果列表：对手“下一次抽牌强制 ≥7 点，不走牌堆/不消耗牌堆”
    const wForce = rules.makeScheme(scheme({ name: '强制抽牌测试', rules: noEnd, weak: { confidenceMax: 1, breakTrigger: 'auto', breakResult: 'effects', breakEffects: [{ kind: 'forceDraw', op: 'atLeast', value: 7, count: 2 }], items: [{ id: 'peek', label: '偷窥', damage: 1 }] } }), { images: infos });
    const fs = setup(rules.createState(wForce, 1), { player: ['S-2'], dealer: [], chips: 12 });
    fs.playerDeck = ['S-4', 'S-5']; fs.enemyDeck = ['C-2', 'C-3'];
    const forceRes = rules.interfere(fs, wForce, 'peek');
    assert.equal(forceRes.ok, true); assert.equal(fs.weakBroken, true); assert.equal(fs.stage, 'player'); assert.match(forceRes.message, /不小于 7 点/);
    assert.deepEqual(fs.pendingForcedDraws, [{ op: 'atLeast', value: 7, count: 2 }]);
    rules.act(fs, wForce, 'hit');
    assert.ok(rules.cardInfo(fs.dealer[0]).value >= 7, '对手第一次抽牌被强制为 ≥7 点'); assert.equal(fs.enemyDeck.length, 2, '强制抽牌不走牌堆，牌堆张数不变'); assert.equal(fs.pendingForcedDraws[0].count, 1);
    rules.act(fs, wForce, 'hit');
    assert.ok(fs.dealer.length >= 2); assert.ok(rules.cardInfo(fs.dealer[1]).value >= 7, '对手第二次抽牌同样被强制为 ≥7 点'); assert.equal(fs.enemyDeck.length, 2); assert.equal(fs.pendingForcedDraws.length, 0);

    // Buff：下一轮牌堆顶操作（查看/重排/手牌替换）；重排后真的改变下一张抽到的牌
    const wBuff = rules.makeScheme(scheme({ name: '牌堆顶Buff测试', rules: noEnd, roundRules: [{ rounds: '*', player: [{ kind: 'cap', value: 10 }], enemy: [{ kind: 'cap', value: 10 }] }], weak: { confidenceMax: 1, breakTrigger: 'auto', breakResult: 'effects', breakEffects: [{ kind: 'buffTop', count: 3, reorder: true, swap: true }], items: [{ id: 'peek', label: '偷窥', damage: 1 }] } }), { images: infos });
    const bs = rules.createState(wBuff, 21);
    const buffBreak = rules.interfere(bs, wBuff, 'peek');
    assert.equal(buffBreak.ok, true); assert.deepEqual(bs.nextRoundBuff, { count: 3, reorder: true, swap: true }); assert.equal(bs.roundBuff, null); assert.match(buffBreak.message, /牌堆顶操作/);
    bs.stage = 'roundOver'; rules.act(bs, wBuff, 'next');
    assert.deepEqual(bs.roundBuff, { count: 3, reorder: true, swap: true }); assert.equal(bs.nextRoundBuff, null); assert.equal(rules.canUseRoundBuff(bs), true);
    const top = rules.topCardsOf(bs, 3), reordered = [top[2], top[1], top[0]];
    assert.equal(rules.reorderPlayerTop(bs, reordered).ok, true); assert.deepEqual(rules.topCardsOf(bs, 3), reordered);
    rules.act(bs, wBuff, 'hit'); assert.equal(bs.player[0], reordered[0], '重排后下一张抽到新的牌堆顶');
    bs.player = ['S-2']; const top2 = rules.topCardsOf(bs, 3);
    assert.equal(rules.swapHandWithTop(bs, 0, 1).ok, true); assert.equal(bs.player[0], top2[1], '手牌替换为牌堆顶第 2 张'); assert.equal(rules.topCardsOf(bs, 3)[1], 'S-2', '被换下的手牌进入牌堆顶');
    const lockedState = rules.createState(rrScheme, 5); lockedState.roundBuff = { count: 3, reorder: true, swap: true };
    assert.equal(rules.playerPlanLocked(lockedState), true); assert.equal(rules.canUseRoundBuff(lockedState), false, '本轮尚有“指定第 N 张/最大最小正好”未抽到时，牌堆顶操作按钮先不出，避免破坏精确条件');
    lockedState.player = ['S-7', 'H-7', 'D-3']; assert.equal(rules.playerPlanLocked(lockedState), false, '三张计划牌都抽完后，牌堆顶操作才可用');
    assert.equal(rules.brandNewScheme().weak.breakTrigger, 'auto'); assert.deepEqual(rules.brandNewScheme().weak.breakEffects, []);
  }

  // 拿牌事件必须停在真实的那张牌上，尤其是停牌后对手连续补牌和剧情胜负重写牌面时。
  for (const turnMode of ['classic', 'alternate']) {
    const scripts = Object.fromEntries(['playerDraw', 'enemyDraw', 'roundWin', 'roundLose'].map(key => [key, { list: [{ code: 401, text: key }] }]));
    const d = rules.makeScheme(scheme({ scripts, rules: { turnMode, firstActor: 'player', rounds: 3, targetChips: 0, allowDouble: true } }));
    const st = rules.createState(d, 10);
    st.playerDeck = ['S-9', 'S-10']; st.enemyDeck = ['C-10', 'C-4', 'C-3'];
    const steps = rules.actionSteps(st, d, 'hit');
    assert.equal(steps.next().value, 'playerDraw');
    assert.deepEqual([st.player.length, st.dealer.length, rules.computeQueries(st, d).currentRound], [1, 0, 1]);
    assert.equal(steps.next().value, 'enemyDraw');
    assert.equal(rules.computeQueries(st, d).enemyHandSize, 1);
    assert(steps.next().value.ok);
    const twice = rules.actionSteps(st, d, 'double');
    assert.equal(twice.next().value, 'playerDraw');
    assert.equal(twice.next().value, 'enemyDraw');
    assert.deepEqual([st.player.length, st.dealer.length, st.roundsPlayed], [2, 2, 0]);
    assert.equal(twice.next().value, 'enemyDraw');
    assert.equal(st.dealer.length, 3);
    assert.equal(st.lastRound, null);
    assert(twice.next().value.ok);
    assert.deepEqual(st.cues.splice(0), ['playerDraw', 'enemyDraw', 'playerDraw', 'enemyDraw', 'enemyDraw', 'roundWin']);
    assert.equal(rules.computeQueries(st, d).currentRound, 1);
    rules.act(st, d, 'next');
    assert.equal(rules.computeQueries(st, d).currentRound, 2);
    st.player = ['D-10', 'C-9']; st.playerDeck = ['S-5'];
    const bust = rules.actionSteps(st, d, 'hit');
    assert.equal(bust.next().value, 'playerDraw');
    assert.equal(st.stage, 'player');
    assert(bust.next().value.ok);
    assert.deepEqual(st.cues.splice(0), ['playerDraw', 'roundLose']);
    rules.act(st, d, 'next');
    st.playerDeck = ['S-4']; st.enemyDeck = ['C-10', 'C-6', 'C-2'];
    rules.act(st, d, 'hit');
    d.outcomes = [{ rounds: '*', kind: 'var', target: 1, op: '>=', amount: 0, result: 'win', after: 'continue' }];
    rules.act(st, d, 'stand');
    assert.deepEqual(st.cues, ['playerDraw', 'enemyDraw', 'enemyDraw', 'enemyDraw', 'roundWin']);
    if (turnMode === 'alternate') {
      d.rules.firstActor = 'enemy';
      assert.deepEqual(rules.createState(d, 1).cues, ['enemyDraw']);
    }
  }
  // ---------- v5.0：轮流行动（每方一次行动、可停牌）+ 自包含技能卡（顺位/沉默/观星/强制抽牌） ----------
  {
    const infos = new Set(['bg']);
    const altRules = { ...rules.defaultRules(), turnMode: 'alternate', firstActor: 'enemy', rounds: 3, targetChips: 0, maxLosses: 0, roundsResult: 'lose' };
    const altScheme = rules.makeScheme(scheme({ name: '轮流行动测试', rules: altRules }), { images: infos });
    const ai = rules.createState(altScheme, 101);
    assert.equal(ai.turn, 'player'); assert.equal(ai.player.length, 0); assert.equal(ai.dealer.length, 1, '对手先手：开局自动先抽 1 张'); assert.equal(ai.dealerHidden, false);
    assert.equal(rules.actionAvailable(ai, altScheme, 'hit'), true); assert.equal(rules.actionAvailable(ai, altScheme, 'stand'), false, '0 张手牌不能停牌：先要牌抽第 1 张');

    // 轮流行动：一次要牌只抽自己一张，随后轮到对手；对手爆牌立即结束
    const fpRules = { ...altRules, firstActor: 'player' };
    const fpScheme = rules.makeScheme(scheme({ name: '主角先手流转测试', rules: fpRules }), { images: infos });
    const fp = rules.createState(fpScheme, 101);
    assert.equal(fp.turn, 'player'); assert.equal(fp.player.length, 0); assert.equal(fp.dealer.length, 0, '主角先手时开局不自动抽');
    fp.playerDeck = ['S-5', 'H-7', 'D-9', 'C-4', 'S-3', 'D-2']; fp.enemyDeck = ['C-8', 'S-9', 'D-6', 'H-2', 'C-7'];
    let rf = rules.act(fp, fpScheme, 'hit'); assert.equal(rf.ok, true); assert.equal(fp.player.length, 1); assert.equal(fp.dealer.length, 1, '主角要牌后只多自己一张，随后对手行动一次'); assert.equal(rules.cardInfo(fp.player[0]).value, 2); assert.equal(rules.cardInfo(fp.dealer[0]).value, 7); assert.equal(fp.turn, 'player');
    rules.act(fp, fpScheme, 'hit'); rules.act(fp, fpScheme, 'hit');
    assert.equal(fp.stage, 'player'); assert.equal(fp.player.length, 3); assert.equal(fp.dealer.length, 3);
    // 用受控牌堆跑完爆牌：player 14 对 dealer 24
    const fp2 = rules.createState(fpScheme, 101);
    fp2.playerDeck = ['S-5', 'H-7', 'D-9', 'C-4', 'S-3', 'D-2']; fp2.enemyDeck = ['C-8', 'S-9', 'D-6', 'H-2', 'C-7'];
    for (let i = 0; i < 4; i++) { rf = rules.act(fp2, fpScheme, 'hit'); if (fp2.stage === 'roundOver') break; }
    assert.equal(fp2.stage, 'roundOver'); assert.equal(fp2.lastRound.result, 'win'); assert.equal(fp2.lastRound.reason, 'dealer_bust'); assert.equal(fp2.lastRound.dealerTotal, 24); assert.equal(fp2.chips, 14);
    const fp3 = rules.createState(fpScheme, 101);
    assert.equal(rules.actionAvailable(fp3, fpScheme, 'stand'), false, '0 张手牌没有牌可停，停牌按钮不可用');
    const standZero = rules.act(fp3, fpScheme, 'stand');
    assert.equal(standZero.ok, false); assert.match(standZero.error, /还没有抽牌/);
    fp3.playerDeck = ['S-7']; fp3.enemyDeck = ['H-3', 'S-K', 'S-8'];
    assert.equal(rules.act(fp3, fpScheme, 'hit').ok, true); assert.equal(fp3.player.length, 1, '先要牌抽到第 1 张');
    assert.equal(rules.actionAvailable(fp3, fpScheme, 'stand'), true, '抽到 1 张后才可以停牌');
    const standOne = rules.act(fp3, fpScheme, 'stand');
    assert.equal(standOne.ok, true); assert.equal(fp3.lastRound.result, 'lose'); assert.equal(fp3.lastRound.playerTotal, 7); assert.equal(fp3.lastRound.dealerTotal, 18, '玩家停牌后对手继续抽到停牌，再按点数结算');

    // 技能卡：NPC 读牌（观星重排）/ 主角沉默 / 七点压制 / 主角观星换牌；统一按 order 从大到小
    const skillScheme = rules.makeScheme(scheme({ name: '技能卡测试', rules: altRules, skillCards: [
      { id: 'npc_read', name: '读牌·观星', owner: 'enemy', when: 'roundStart', order: 80, effects: [{ kind: 'scry', count: 3, reorder: true }] },
      { id: 'p_silence', name: '沉默', owner: 'player', when: 'roundStart', order: 60, effects: [{ kind: 'silence', value: 1, unit: 'round' }] },
      { id: 'p_force7', name: '七点压制', owner: 'player', when: 'roundStart', order: 50, effects: [{ kind: 'forceDraw', op: 'atLeast', value: 7, count: 1 }] },
      { id: 'p_scry', name: '观星换牌', owner: 'player', when: 'roundStart', order: 40, effects: [{ kind: 'scry', count: 3, reorder: true, swap: true }] },
    ] }), { images: infos });
    const sk = rules.createState(skillScheme, 99);
    assert.equal(sk.silenceRounds.enemy, 1, '主角沉默先于 NPC 后续技能生效，记 1 轮次');
    assert.equal(sk.forcedDraws === undefined ? sk.pendingForcedDraws.length : -1, 0, '强制抽牌被先手对手的首次抽牌消耗');
    assert.equal(sk.dealer.length, 1); assert.equal(rules.cardInfo(sk.dealer[0]).value, 11, '对手先手且被强制≥7：从允许点数中选对空手最优的 A(11)');
    assert.equal(sk.enemyDeck.length, 52, '强制抽牌不走牌堆：敌方牌堆仍 52 张');
    assert.deepEqual(sk.roundBuff, { count: 3, reorder: true, swap: true }, '主角观星技能给本轮牌堆顶操作'); assert.equal(rules.canUseRoundBuff(sk), true);
    assert.ok(rules.handScore([rules.topCardsOfSide(sk, 'enemy', 3)[0]]) >= rules.handScore([rules.topCardsOfSide(sk, 'enemy', 3)[1]]), 'NPC 观星把对空手最有利的牌放在牌堆顶');
    // 下一轮：上一轮沉默让 NPC 读牌跳过；主角沉默再次续上
    sk.roundsPlayed = 1; sk.stage = 'roundOver'; rules.act(sk, skillScheme, 'next');
    assert.match(sk.lastTurnLog, /【读牌·观星】被沉默/); assert.equal(sk.silenceRounds.enemy, 1, '沉默读到下一轮后在窗口开始消耗，再由主角沉默续上'); assert.equal(sk.dealer.length, 1); assert.equal(rules.cardInfo(sk.dealer[0]).value, 11); assert.equal(sk.enemyDeck.length, 52);

    // 回合沉默：先手玩家的轮次技能沉默 NPC，NPC 的“回合开始”技能被跳过并消耗 1 回合
    const turnSilScheme = rules.makeScheme(scheme({ name: '回合沉默测试', rules: altRules, skillCards: [
      { id: 'p_quiet', name: '封口', owner: 'player', when: 'roundStart', order: 200, effects: [{ kind: 'silence', value: 1, unit: 'turn' }] },
      { id: 'npc_read', name: '读牌', owner: 'enemy', when: 'turnStart', order: 100, effects: [{ kind: 'scry', count: 3, reorder: true }] },
    ] }), { images: infos });
    const ts = rules.createState(turnSilScheme, 5);
    assert.equal(ts.silenceTurns.enemy, 0, 'NPC 回合开始跳过读牌后消耗了 1 回合沉默'); assert.match(ts.lastTurnLog, /【读牌】被沉默/); assert.equal(ts.dealer.length, 1);

    // 击破事件：直接执行“沉默 + 别的效果”；不是单独的可解除标记
    const brScheme = rules.makeScheme(scheme({ name: '沉默事件测试', rules: altRules, weak: { confidenceMax: 1, breakTrigger: 'auto', breakResult: 'effects', breakEffects: [{ kind: 'silence', value: 1, unit: 'round' }, { kind: 'forceDraw', op: 'atLeast', value: 7, count: 1 }], items: [{ id: 'peek', label: '偷窥', damage: 1 }] } }), { images: infos });
    const brs = rules.createState(brScheme, 7); brs.stage = 'player'; brs.turn = 'player'; brs.playerStood = false;
    const br = rules.interfere(brs, brScheme, 'peek');
    assert.equal(br.ok, true); assert.equal(br.broken, true); assert.equal(brs.silenceRounds.enemy, 1); assert.equal(brs.pendingForcedDraws.length, 1); assert.match(br.message, /沉默/);

    // 观星按当前可见的牌规划，不改原始结算。这里的 top 按实际抽取顺序传入。
    function withScry({ reorder = true, pressure = false, when = 'turnStart', gate, count = 3 } = {}) {
      return rules.makeScheme(scheme({ rules: fpRules, skillCards: [
        { id: 'see', name: '看牌', owner: 'enemy', when, gate, pressure, effects: [{ kind: 'scry', count, reorder }] },
      ] }));
    }
    const see = withScry(), both = withScry({ pressure: true });
    function table(d, dealer, top) {
      const st = rules.createState(d, 91);
      st.dealer = dealer; st.player = ['H-K', 'D-10']; st.enemyDeck = top.slice().reverse();
      return st;
    }
    const combo = table(see, ['S-10'], ['S-9', 'C-6', 'D-5', 'S-9']);
    const play = rules.actionSteps(combo, { ...see, scripts: { enemyDraw: { list: [{ code: 401, text: '再来。' }] } } }, 'stand');
    assert.equal(play.next().value, 'enemyDraw');
    assert.deepEqual(combo.dealer, ['S-10', 'C-6'], '10 点看见 9、6、5，应留出 6+5，不能只顾眼前的 19');
    assert.equal(play.next().value, 'enemyDraw');
    assert.deepEqual(play.next().value.enemyDrawn, ['C-6', 'D-5']);
    assert.equal(combo.lastRound.dealerTotal, 21); assert.equal(combo.lastRound.kind, 'lose');
    assert.deepEqual(combo.enemyDeck, ['S-9', 'S-9'], '重复牌也只消耗实际抽出的张数');
    const hit18 = table(see, ['S-10', 'D-8'], ['S-J', 'S-3', 'D-K']);
    assert.deepEqual(rules.act(hit18, see, 'stand').enemyDrawn, ['S-3'], '18 点能安全补到 21');
    const soft = table(see, ['S-A', 'D-7'], ['S-K', 'C-8', 'D-5']);
    assert.equal(rules.act(soft, see, 'stand').enemyDrawn.length, 2);
    assert.equal(soft.lastRound.dealerTotal, 21, '软 18 可以把 A 转成 1，再用 8 和 5 补到 21');
    const stop = table(see, ['S-10', 'H-6'], ['H-K', 'D-Q', 'C-8', 'D-5']);
    assert.deepEqual(rules.act(stop, see, 'stand').enemyDrawn, [], '16 点全爆就停，不能越过前三张拿 5');
    assert.equal(stop.lastRound.kind, 'win', '看牌无法保证必胜，20 对 16 仍由主角胜');
    const read = withScry({ reorder: false, pressure: true });
    const readOnly = table(read, ['S-10', 'H-6'], ['D-K', 'D-5', 'C-4', 'D-5']);
    const readDeck = readOnly.enemyDeck.slice();
    const stayed = rules.act(readOnly, read, 'stand');
    assert.deepEqual(stayed.enemyDrawn, []); assert.deepEqual(readOnly.enemyDeck, readDeck);
    assert.doesNotMatch(stayed.message, /调整顺序|重排/);
    const once = withScry({ when: 'roundStart', count: 1 });
    const bounded = table(once, ['C-10'], ['S-8', 'C-3']);
    rules.runSkillWindow(bounded, once, 'roundStart');
    assert.deepEqual(rules.act(bounded, once, 'stand').enemyDrawn, ['S-8'], '轮初看一张不能在下一次行动偷看第二张');
    const press = table(both, ['S-10'], ['D-8', 'C-9', 'H-Q']);
    press.player = ['H-8']; press.playerDeck = ['C-7', 'C-10', 'C-5', 'D-2', 'H-8'];
    rules.act(press, both, 'hit');
    assert.equal(press.playerDeck.at(-1), 'C-10', '主角 16，优先把必爆的 10 放到最上面');
    assert.equal(press.playerDeck[0], 'C-7');
    assert.equal(rules.act(press, both, 'hit').drawn[0], 'C-10');
    assert.equal(press.lastRound.reason, 'bust');
    const trap = table(both, ['C-10'], ['S-2', 'S-3', 'S-6']);
    trap.player = ['S-K']; trap.playerDeck = ['C-10', 'C-9', 'C-2'];
    rules.runSkillWindow(trap, both, 'turnStart', 'enemy');
    assert.deepEqual(rules.topCardsOf(trap, 3), ['C-2', 'C-10', 'C-9'], '先给 2，再给 10，避免留下 2+9 凑成 21');
    for (const guard of ['own', 'plan', 'forced', 'silence', 'broken']) {
      const d = guard === 'own' ? see : withScry({ pressure: true, gate: 'before' });
      const st = table(d, ['S-10', 'H-8'], ['D-K', 'D-3', 'D-5']);
      st.player = ['D-10', 'H-6']; st.playerDeck = ['D-9', 'D-5', 'D-2'];
      if (guard === 'plan') st.sidePlans.player.plan[3] = 2;
      if (guard === 'forced') st.playerForcedDraws.push({ op: 'exact', value: 4, count: 1 });
      if (guard === 'silence') st.silenceTurns.enemy = 1;
      if (guard === 'broken') st.weakBroken = true;
      st.turn = 'enemy';
      const { drew } = rules.advanceAlternate(st, d);
      assert.deepEqual(st.playerDeck, ['D-9', 'D-5', 'D-2'], guard + ' 不改主角牌序');
      assert.deepEqual(drew, guard === 'silence' || guard === 'broken' ? [] : ['D-3']);
    }

    // 技能卡校验
    assert.equal(rules.defaultRules().turnMode, 'alternate'); assert.equal(rules.defaultRules().firstActor, 'enemy'); assert.deepEqual(rules.brandNewScheme().skillCards, []);
    assert.throws(() => rules.makeScheme(scheme({ skillCards: [{ id: 'a', name: '空技能', owner: 'enemy', effects: [] }] }), { images: infos }), /至少要有一个效果/);
    assert.throws(() => rules.makeScheme(scheme({ skillCards: [{ id: 'a', name: '重复', effects: [{ kind: 'silence', value: 1 }] }, { id: 'a', name: '重复2', effects: [{ kind: 'silence', value: 1 }] }] }), { images: infos }), /重复了/);
  }

  // 参数文本 ↔ 值、覆盖
  assert.deepEqual(rules.parseOverrides(['轮数=4', '允许加倍=否', '打满轮数结果=平局']), { rounds: 4, allowDouble: false, roundsResult: 'draw' });
  assert.throws(() => rules.parseOverrides(['不存在=1']), /没有参数/);
  assert.throws(() => rules.parseOverrides(['轮数=0']), /1～30/);
  assert.deepEqual(rules.overridesToText({ rounds: 4, allowDouble: false, roundsResult: 'draw' }).sort(), ['打满轮数结果=平局', '允许加倍=否', '轮数=4'].sort());

  // ---------- 方案校验：图片、按钮动作、事件文本、10 个按钮 ----------
  const imgs = new Set(['bg']);
  assert.equal(rules.makeScheme(scheme(), { images: imgs }).screens[0].image, '#图片 bg');
  assert.throws(() => rules.makeScheme(scheme({ screens: [{ ...scheme().screens[0], image: '#图片 nope' }] }), { images: imgs }), /不在当前工程/);
  assert.throws(() => rules.makeScheme(scheme({ screens: [{ ...scheme().screens[0], image: 'bg' }] }), { images: imgs }), /#图片/);
  assert.throws(() => rules.makeScheme(scheme({ screens: [{ ...scheme().screens[0], buttons: [{ ...scheme().screens[0].buttons[0], bind: { type: 'rule', action: 'nope' } }] }] }), { images: imgs }), /规则动作不存在/);
  assert.throws(() => rules.makeScheme(scheme({ screens: [{ ...scheme().screens[0], buttons: [{ ...scheme().screens[0].buttons[0], x: 99 }] }] }), { images: imgs }), /超出了画面/);
  assert.throws(() => rules.makeScheme(scheme({ screens: [{ ...scheme().screens[0], slot: 'playerTurn' }, { ...scheme().screens[0], id: 's2' }] }), { images: imgs }), /时机只能分配给一张画面/);
  const ten = scheme({ screens: [{ ...scheme().screens[0], buttons: Array.from({ length: 10 }, (_, i) => ({ id: 'b' + (i + 1), label: '按钮' + (i + 1), x: 12 + (i % 5) * 19, y: i < 5 ? 50 : 70, w: 16, h: 8, style: 'button', bind: { type: 'rule', action: i % 2 ? 'stand' : 'hit' } })) }] });
  assert.equal(rules.makeScheme(ten, { images: imgs }).screens[0].buttons.length, 10);

  // ---------- 临时工程：保存/启用、语法编译、事件写法与导出 ----------
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-minigame-'));
  const dir = path.join(root, 'game'), baseline = path.join(root, 'base'), backups = path.join(root, 'backups');
  fs.mkdirSync(path.join(dir, 'data'), { recursive: true }); fs.mkdirSync(path.join(dir, 'js'), { recursive: true }); fs.mkdirSync(path.join(dir, 'img/pictures'), { recursive: true });
  const data = blankData({ title: '小游戏测试', fonts: {} });
  data['System.json'].variables[2] = '挑衅次数'; data['System.json'].switches[1] = '惹恼女王'; data['System.json'].switches[2] = '赢了女王';
  data['System.json'].advanced.screenWidth = 1104; data['System.json'].advanced.screenHeight = 621;
  for (const [name, value] of Object.entries(data)) fs.writeFileSync(path.join(dir, 'data', name), JSON.stringify(value), 'utf8');
  fs.writeFileSync(path.join(dir, 'js/plugins.js'), 'var $plugins = [];\n', 'utf8');
  fs.mkdirSync(path.join(dir, 'img/pictures/立绘'));
  for (const n of ['bg', '雨夜', '图片2', '立绘/对手_惊讶', '立绘/对手_默认', '恢复']) {
    fs.writeFileSync(path.join(dir, 'img/pictures', n + '.png'), Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  }
  patch.captureBaseline(baseline, dir);
  const studio = createStudio({ gameDir: dir, backupsDir: backups });
  const server = http.createServer((req, res) => studio.handle(req, res));
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    const base = 'http://127.0.0.1:' + server.address().port + '/api/studio/';
    const p = await (await fetch(base + 'project')).json();
    const call = async (route, body) => {
      const response = await fetch(base + route, body === undefined ? { headers: { 'x-studio-project': p.projectKey } } : { method: 'POST', headers: { 'content-type': 'application/json', 'x-studio-project': p.projectKey }, body: JSON.stringify(body) });
      const result = await response.json();
      return { status: response.status, result };
    };
    const before = await call('plugin/minigame-blackjack'); assert.equal(before.status, 200); assert.equal(before.result.enabled, false); assert.deepEqual(before.result.schemes, []);
    assert(before.result.descriptors.names.includes('21点')); assert(before.result.descriptors.queries.some(q => q.names.includes('胜利')));
    assert.deepEqual(before.result.screen, { width: 1104, height: 621 });
    assert(before.result.images.includes('bg'));

    const sample = scheme({ name: '测试方案' });
    sample.screens.push({ id: 's2', name: '胜利', slot: 'victory', image: '#图片 bg', lines: ['你赢了。'], buttons: [{ id: 'b_leave', label: '离开', x: 50, y: 91, w: 16, h: 7, style: 'button', bind: { type: 'rule', action: 'leave' } }] });
    sample.screens[0].lines = ['开场白'];
    let r = await call('plugin/minigame-blackjack', { enabled: true, schemes: [sample] });
    assert.equal(r.status, 200, JSON.stringify(r.result)); assert.equal(r.result.enabled, true);
    const saved = r.result.schemes[0];
    assert.deepEqual(saved.screens[0].buttons[2].bind.list.map(c => c.code), [122, 121]);
    // 拆分插件：先安装通用宿主 RpgStudio_Minigame，再安装 21点玩法 RpgStudio_Minigame_Blackjack；顺序决定宿主先注册。
    assert.equal(fs.existsSync(path.join(dir, Mini.PLUGIN_FILE)), true);
    assert.equal(fs.existsSync(path.join(dir, Host.PLUGIN_FILE)), true);
    assert.equal(fs.readFileSync(path.join(dir, Host.PLUGIN_FILE), 'utf8'), fs.readFileSync(Host.SOURCE, 'utf8'));
    assert.equal(fs.readFileSync(path.join(dir, Mini.PLUGIN_FILE), 'utf8'), fs.readFileSync(Mini.SOURCE, 'utf8'));
    const pluginList = studio.project.plugins();
    assert.equal(pluginList.filter(x => x.name === Host.ENTRY.name && x.status !== false).length, 1);
    assert.equal(pluginList.filter(x => x.name === Mini.ENTRY.name && x.status !== false).length, 1);
    assert(pluginList.findIndex(x => x.name === Host.ENTRY.name) < pluginList.findIndex(x => x.name === Mini.ENTRY.name), '宿主必须先于玩法加载');
    assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'data/System.json'), 'utf8')).rpgStudioBlackjack.enabled, true);

    const after = await call('plugin/minigame-blackjack'); assert.equal(after.result.enabled, true); assert.equal(after.result.active, true); assert.equal(after.result.hostActive, true); assert.equal(after.result.issue, '');
    assert.equal(after.result.plugin, Mini.ENTRY.name); assert.equal(after.result.host, Host.ENTRY.name);
    const market = await call('plugins'); const card = market.result.market.find(x => x.id === Mini.ENTRY.name); assert(card); assert.equal(card.issue, ''); assert.equal(card.enabled, true);
    const hostCard = market.result.market.find(x => x.id === Host.ENTRY.name); assert(hostCard); assert.equal(hostCard.issue, ''); assert.equal(hostCard.enabled, true); assert.equal(hostCard.href, '');
    const out = patch.buildExport(baseline, dir).entries; assert(out.find(e => e.name === 'js/plugins/' + Mini.ENTRY.name + '.js')); assert(out.find(e => e.name === 'js/plugins/' + Host.ENTRY.name + '.js')); assert(out.find(e => e.name === 'js/plugins.js'));

    // 两个脚本缺失时，修复玩法会先自动补回宿主，再补回玩法
    fs.rmSync(path.join(dir, Host.PLUGIN_FILE)); fs.rmSync(path.join(dir, Mini.PLUGIN_FILE));
    const broken = await call('plugins'); assert.equal(broken.result.market.find(x => x.id === Mini.ENTRY.name).issue, '缺少脚本'); assert.equal(broken.result.market.find(x => x.id === Host.ENTRY.name).issue, '缺少脚本');
    let repaired = await call('plugin/repair', { id: Mini.ENTRY.name }); assert.equal(repaired.status, 200, JSON.stringify(repaired.result));
    assert.equal(fs.readFileSync(path.join(dir, Host.PLUGIN_FILE), 'utf8'), fs.readFileSync(Host.SOURCE, 'utf8')); assert.equal(fs.readFileSync(path.join(dir, Mini.PLUGIN_FILE), 'utf8'), fs.readFileSync(Mini.SOURCE, 'utf8'));
    const mended = await call('plugins'); assert.equal(mended.result.market.find(x => x.id === Mini.ENTRY.name).issue, ''); assert.equal(mended.result.market.find(x => x.id === Host.ENTRY.name).issue, '');
    assert(studio.project.plugins().findIndex(x => x.name === Host.ENTRY.name) < studio.project.plugins().findIndex(x => x.name === Mini.ENTRY.name));

    // 语法：开始、覆盖参数、查询条件；以及 #图片 别名
    let line = await call('line/parse?text=' + encodeURIComponent('#小游戏 21点 测试方案 轮数=4 允许加倍=否')); assert.equal(line.status, 200, JSON.stringify(line.result));
    assert.equal(line.result.items[0].type, 'gameplay'); const startCmd = line.result.items[0].commands[0]; assert.equal(startCmd.code, 357); assert.deepEqual(startCmd.parameters[3], { game: 'blackjack', scheme: '测试方案', overrides: { rounds: 4, allowDouble: false } });
    assert.equal(startCmd.parameters[0], Host.ENTRY.name, '#小游戏 开始指令发给通用宿主，而不是 21点 玩法插件');
    line = await call('line/parse?text=' + encodeURIComponent('#小游戏 21点 测试方案 发牌动画=舒缓'));
    assert.equal(line.result.items[0].commands[0].parameters[3].overrides.dealSpeed, 'slow');
    line = await call('line/parse?text=' + encodeURIComponent('#图片 bg')); assert.equal(line.result.items[0].type, 'pic'); assert.equal(line.result.items[0].name, 'bg');
    line = await call('line/parse?text=' + encodeURIComponent('#如果 小游戏 21点 胜利\n  #变量 挑衅次数 +1\n#结束')); assert.equal(line.status, 200); assert.equal(line.result.items[0].cond, '小游戏 21点 胜利');
    line = await call('line/parse?text=' + encodeURIComponent('#如果 小游戏 21点 筹码 >= 18 并且 小游戏 21点 胜利\n  #开关 惹恼女王 开\n#结束')); assert.equal(line.status, 200);
    const T = studio.tools();
    // strict parse (event save uses trackLines) catches bad queries and unknown schemes
    const weakCmds = T.script.scriptCommands(T.script.parseScript('#如果 小游戏 21点 弱点击破\n#结束', { trackLines: true }));
    assert.equal(weakCmds[0].parameters[1], 'RpgStudioMiniGames.query("blackjack","weakBroken")');
    assert.throws(() => T.script.parseScript('#如果 小游戏 21点 不存在的查询\n#结束', { trackLines: true }), /没有叫「不存在的查询」的查询/);
    assert.throws(() => T.script.parseScript('#如果 小游戏 21点 筹码 >= 18x\n#结束', { trackLines: true }), /没有叫.*查询/);
    assert.throws(() => T.script.parseScript('#小游戏 21点 不存在的方案', {}), /找不到小游戏方案/);
    assert.throws(() => T.script.parseScript('#小游戏 不存在 方案', {}), /没有叫.*小游戏玩法/);
    // 条件编译成 RpgStudioMiniGames.query 调用
    const cmds = T.script.scriptCommands(T.script.parseScript('#如果 小游戏 21点 胜利\n  #开关 惹恼女王 开\n#结束', { trackLines: true }));
    assert.equal(cmds[0].code, 111); assert.equal(cmds[0].parameters[0], 12); assert.match(cmds[0].parameters[1], /RpgStudioMiniGames\.query\("blackjack","victory"\)/);

    // 事件保存/解析/还原：用 API 创建事件、写入 #小游戏，阅读文本应为 #小游戏 而不是泛型插件指令
    const ev = await call('event/create', { map: 1, x: 10, y: 10, name: '测试事件' }); assert.equal(ev.status, 200, JSON.stringify(ev.result));
    const evId = ev.result.id; await call('page/settings', { map: 1, ev: evId, page: 0, trigger: 3 });
    const text = '塞蕾丝缇雅：来一局。\n#变量 挑衅次数 = 0\n#小游戏 21点 测试方案\n#如果 小游戏 21点 胜利\n  #开关 赢了女王 开\n#结束';
    let ts = await call('text', { at: { type: 'map', map: 1, ev: evId, page: 0 }, text }); assert.equal(ts.status, 200, JSON.stringify(ts.result));
    const map1 = JSON.parse(fs.readFileSync(path.join(dir, 'data/Map001.json'), 'utf8'));
    const list = map1.events[evId].pages[0].list; const startC = list.find(c => c.code === 357); assert(startC); assert.equal(startC.parameters[3].scheme, '测试方案');
    const condC = list.find(c => c.code === 111); assert.equal(condC.parameters[0], 12); assert.match(condC.parameters[1], /query\("blackjack","victory"\)/);
    const al = T.merger.analyzeList(list, { baseIndent: 0 });
    assert.match(al.text, /#小游戏 21点 测试方案/); assert.match(al.text, /■ 如果 小游戏 21点 胜利/);

    // 校验失败不落盘：缺图、编译语法事件失败
    let bad = await call('plugin/minigame-blackjack', { enabled: true, schemes: [sample, { ...sample, id: 2 }] }); assert.equal(bad.status, 400); assert.match(bad.result.error, /重复/);
    bad = await call('plugin/minigame-blackjack', { enabled: true, schemes: [{ ...sample, screens: [{ ...sample.screens[0], image: '#图片 没有' }] }] }); assert.equal(bad.status, 400); assert.match(bad.result.error, /不在当前工程/);
    bad = await call('plugin/minigame-blackjack', { enabled: true, schemes: [{ ...sample, screens: [{ ...sample.screens[0], buttons: [{ ...sample.screens[0].buttons[0], bind: { type: 'script', text: '#台词 不允许' } }] }] }] }); assert.equal(bad.status, 400);
    bad = await call('plugin/minigame-blackjack', { enabled: true, schemes: [{ ...sample, screens: [{ ...sample.screens[0], buttons: [{ ...sample.screens[0].buttons[0], bind: { type: 'script', text: '#变量 不存在的变量 +1' } }] }] }] }); assert.equal(bad.status, 400);
    const still = await call('plugin/minigame-blackjack'); assert.equal(still.result.enabled, true); assert.equal(still.result.schemes[0].name, '测试方案');

    // 老方案读取时转换为库引用，不就地写入，按原参数还原。
    const legacy = scheme({ rules: { turnMode: 'alternate' }, skillCards: [
      { id: 'npc', name: '读牌', owner: 'enemy', when: 'turnStart', order: 99, effects: [{ kind: 'scry', count: 3 }] },
    ], weak: { items: [{ id: 'peek', label: '看穿', damage: 1 }], confidenceMax: 1,
      breakResult: 'effects', breakEffects: [{ kind: 'silence', value: 1 }, { kind: 'buffTop', count: 3, swap: true }] } });
    const backup = JSON.stringify(legacy);
    const draft = Mini.Library.draft([legacy]);
    assert.equal(JSON.stringify(legacy), backup);
    assert.deepEqual(rules.makeScheme(draft.schemes[0], draft), rules.makeScheme(legacy));
    const migratedAgain = Mini.Library.draft(draft.schemes, draft.library);
    assert.deepEqual(migratedAgain.library, draft.library);
    assert.deepEqual(migratedAgain.schemes, draft.schemes);
    const shared = draft.schemes[0];
    shared.portrait = 'bg';
    shared.screens[0].image = '';
    shared.screens[0].enter = { text: '#如果 小游戏 21点 筹码 >= 1\n#图片 bg\n对手：开始。\n#清图\n#结束' };
    shared.screens[0].buttons[2].bind = { type: 'script', text: '#如果 小游戏 21点 弱点击破\n#开关 赢了女王 开\n#结束', list: [{ code: 355 }] };
    shared.scripts = {
      broken: { text: '#如果 小游戏 21点 弱点击破 并且 小游戏 21点 剩余信心 = 0\n#图片 bg\n#如果 变量 挑衅次数 >= 2\n#变量 挑衅次数 +1\n#结束\n主角：看穿了。\n#清图\n#否则\n主角：再观察。\n#结束' },
      opening: { text: '#等待 0.1秒\n对手：你好。', list: [{ code: 355 }] },
      roundStart: { text: '发牌。' }, enemySkill: { text: '看牌。' }, abort: { text: '离开。' },
    };
    const second = structuredClone(shared);
    second.id = 2; second.name = '第二桌'; second.portrait = ''; second.scripts = {};
    second.loadout[0].gate = 'after';
    second.loadout[0].owner = 'player';
    shared.loadout[0].pressure = true;
    draft.library.effects.find(e => e.id === 'ef_scry').count = 4;
    const config = { enabled: true, library: draft.library, schemes: [shared, second] };
    const response = await call('plugin/minigame-blackjack', config);
    assert.equal(response.status, 200, JSON.stringify(response.result.error));
    const profile = response.result;
    assert(!('skillCards' in profile.schemes[0]) && !('breakEffects' in profile.schemes[0].weak));
    const [one, two] = profile.schemes.map(raw => rules.makeScheme(raw, profile));
    assert.equal(one.skillCards[0].pressure, true, '保存后按方案恢复重排范围');
    assert.equal(two.skillCards[0].pressure, undefined, '独立装配，不能影响共用技能的另一桌');
    assert.equal(one.skillCards[0].effects[0].count, 4);
    assert.equal(two.skillCards[0].effects[0].count, 4);
    assert.equal(one.portrait, 'bg'); assert.equal(two.portrait, '');
    assert.deepEqual(one.scripts.opening.list.map(c => c.code), [230, 401]);
    assert.deepEqual(one.screens[0].buttons[2].bind.list.map(c => c.code), [111]);
    assert.deepEqual(one.screens[0].enter.list[0].yes.map(c => c.code), [231, 401, 235]);
    const live = rules.createState(one, 91);
    assert.deepEqual(live.cues.splice(0), ['opening', 'roundStart', 'enemySkill']);
    const [cast, cond] = one.scripts.broken.list;
    assert.equal(cast.code, 'skill');
    assert.equal(one.weak.breakEffects.length, 0);
    assert.equal(live.nextRoundBuff, null, '旧技能应只在执行击破事件时生效');
    rules.eventSkill(live, one, cast, profile.library);
    assert.equal(rules.matchesGroup(cond.groups, live, one), false);
    assert(rules.interfere(live, one, 'peek').broken);
    assert.deepEqual(live.cues.splice(0), ['broken']);
    assert.equal(rules.matchesGroup(cond.groups, live, one), true);
    assert.deepEqual(cond.yes.map(c => c.code), [231, 111, 401, 235]);
    assert.equal(cond.no[0].code, 401);
    assert(rules.matchesGroup(cond.yes[1].groups, live, one, { varValue: () => 3 }));
    live.stage = 'roundOver'; rules.act(live, one, 'next');
    assert.deepEqual(live.cues.splice(0), ['roundStart'], '沉默一轮时，后续行动窗口不应发动技能');
    assert(live.roundBuff.swap);
    rules.act(live, one, 'forfeit'); assert.deepEqual(live.cues, ['abort']);
    const later = rules.createState(two, 91);
    assert(!later.roundBuff);
    assert(rules.interfere(later, two, 'peek').broken);
    rules.eventSkill(later, two, two.scripts.broken.list[0], profile.library);
    rules.runSkillWindow(later, two, 'turnStart', 'player');
    assert.equal(later.roundBuff.count, 4);
    for (const change of [
      c => c.library.skills.splice(0),
      c => c.library.effects.splice(0),
      c => c.library.effects[0].count = 8,
      c => c.schemes[0].scripts.opening.text = '#图片 不存在',
      c => c.schemes[0].scripts.opening.text = '#如果 小游戏 21点 胜利',
      c => c.schemes[0].scripts.opening.text = '#小游戏 21点 测试方案',
      c => c.schemes[0].portrait = '不存在',
    ]) {
      const rejected = structuredClone(config); change(rejected);
      assert.equal((await call('plugin/minigame-blackjack', rejected)).status, 400);
    }
    const kept = await call('plugin/minigame-blackjack');
    assert.deepEqual(kept.result.library, profile.library);
    assert.deepEqual(kept.result.schemes, profile.schemes);

    // 圆圈按短边定直径，矩形外接框的四角不算命中。同局所有击破点只结算一次。
    // 方案共用图、画面单独设图、临时剧本换图，三者必须可以独立恢复。
    assert.equal(before.result.descriptors.tableLayers, true);
    const layered = Mini.Library.template();
    assert.equal(before.result.descriptors.hooks.playerDraw, '主角拿牌后');
    assert.equal(before.result.descriptors.hooks.enemyDraw, '对手拿牌后');
    assert.equal(before.result.descriptors.portraitRegions, true);
    assert.equal(before.result.descriptors.regionIcons, true);
    layered.background = 'bg';
    layered.portrait = '立绘/对手_默认';
    layered.screens.push({ id: 'alt', name: '换图', slot: 'roundWin', image: '#图片 雨夜', portrait: '立绘/对手_惊讶', buttons: [] });
    layered.screens.push({ id: 'off', name: '隐藏', slot: 'defeat', image: '', hideBackground: true, hidePortrait: true, buttons: [] });
    layered.scripts = { broken: { text: '#如果 小游戏 21点 弱点击破\n#背景 雨夜\n＃立绘 对手 惊讶\n#图片 bg\n#清图\n#背景 恢复\n#立绘 恢复\n#结束' } };
    layered.scripts.playerDraw = { text: '#如果 小游戏 21点 当前轮次 = 2 并且 小游戏 21点 主角手牌数 = 2\n＃立绘　图片２\n对手：第二张。\n#结束' };
    layered.scripts.enemyDraw = { text: '#如果 小游戏 21点 对手手牌数 = 3\n#等待 0.2秒\n#立绘 恢复\n#结束' };
    layered.screens[0].buttons.push({ id: 'circle_zone', style: 'portrait', x: 20, y: 50, w: 10, h: 20, label: '圆形', shape: 'circle',
      icon: '立绘/对手_默认', iconSize: 65, bind: { type: 'break' } });
    layered.screens[0].buttons.push({ id: 'zone', style: 'portrait', x: 20, y: 50, w: 10, h: 20, label: '手', once: 'round',
      showIf: '#如果 小游戏 21点 主角手牌数 >= 1', bind: { type: 'script', text: '张三：停。\n#立绘 切换 图片2\n李四：什么？\n＃技能　沉默' } });
    layered.screens[0].enter = { text: '#背景 隐藏\n#立绘 对手' };
    layered.screens[0].buttons.push({ id: 'script', label: '演出', x: 20, y: 40, w: 10, h: 10, bind: { type: 'script', text: '#立绘 隐藏\n#背景 "恢复"' } });
    const layersBody = { enabled: true, schemes: [layered], library: Mini.Library.presets() };
    const layersPost = await call('plugin/minigame-blackjack', layersBody);
    assert.equal(layersPost.status, 200, layersPost.result.error);
    const readBack = (await call('plugin/minigame-blackjack')).result;
    const play = rules.makeScheme(readBack.schemes[0], { library: readBack.library });
    const [baseScreen, altScreen, offScreen] = play.screens;
    const zone = baseScreen.buttons.at(-2), regionState = rules.createState(play, 9);
    assert.equal(zone.style, 'portrait');
    assert.deepEqual(zone.bind.list.map(c => c.code), [401, 'layer', 401, 'skill']);
    assert.equal(zone.bind.list[1].name, '图片2');
    assert.equal(zone.bind.list.at(-1).mode, 'cast');
    assert.equal(play.scripts.playerDraw.list[0].yes[0].name, '图片2');
    assert.equal(play.scripts.enemyDraw.list[0].groups[0][0][1], 'enemyHandSize');
    const frame = { x: 40, y: 40, w: 200, h: 120 };
    const circleZone = baseScreen.buttons.at(-3);
    assert.equal(circleZone.icon, '立绘/对手_默认');
    assert.equal(circleZone.iconSize, 65);
    assert.equal(circleZone.shape, 'circle');
    assert.equal(zone.icon, undefined);
    assert.deepEqual(rules.regionBox(circleZone, frame), { cx: 80, cy: 100, w: 20, h: 20 });
    assert.deepEqual(rules.regionBox(circleZone, { ...frame, w: 500 }), { cx: 140, cy: 100, w: 24, h: 24 });
    assert.equal(rules.hitRegion([circleZone], frame, 90, 100), circleZone);
    assert.equal(rules.hitRegion([circleZone], frame, 88, 108), null);
    assert.equal(rules.hitRegion([zone, circleZone], frame, 88, 108), zone);
    assert.equal(rules.hitRegion([zone, circleZone], frame, 80, 100), circleZone);
    assert.equal(rules.hitRegion([zone], frame, 80, 100), zone);
    assert.equal(rules.hitRegion([zone], { ...frame, x: 100, w: 300 }, 160, 100), zone);
    assert.equal(rules.hitRegion([zone], frame, 100, 100), null);
    assert.equal(rules.hitRegion([zone], null, 80, 100), null);
    assert.equal(rules.useRegion(zone, regionState, play), false);
    regionState.player = ['C-6', 'D-5'];
    assert.equal(rules.useRegion(zone, regionState, play), true);
    assert.equal(rules.useRegion(zone, regionState, play), false);
    assert.equal(regionState.weakBreakCount, 0);
    regionState.roundsPlayed++;
    assert(rules.matchesGroup(play.scripts.playerDraw.list[0].groups, regionState, play));
    assert(rules.useRegion(zone, regionState, play));
    zone.once = 'game'; regionState.roundsPlayed++;
    assert.equal(rules.useRegion(zone, regionState, play), false);
    assert.deepEqual(rules.tableLayers(play, baseScreen), { background: 'bg', portrait: '立绘/对手_默认' });
    assert.deepEqual(rules.tableLayers(play, altScreen), { background: '雨夜', portrait: '立绘/对手_惊讶' });
    assert.deepEqual(rules.tableLayers(play, offScreen), { background: '', portrait: '' });
    assert.deepEqual(rules.tableLayers(play, altScreen, { background: '', portrait: null }), { background: '', portrait: '立绘/对手_惊讶' });
    assert.deepEqual(rules.tableLayers(play, offScreen, { portrait: '立绘/对手_惊讶' }), { background: '', portrait: '立绘/对手_惊讶' });
    assert.deepEqual(play.scripts.broken.list[0].yes.map(c => c.code), ['layer', 'layer', 231, 235, 'layer', 'layer']);
    assert.deepEqual(play.scripts.broken.list[0].yes.filter(c => c.code === 'layer').map(c => [c.key, c.name]),
      [['background', '雨夜'], ['portrait', '立绘/对手_惊讶'], ['background', null], ['portrait', null]]);
    assert.deepEqual(baseScreen.enter.list.map(c => c.name), ['', '立绘/对手_默认']);
    assert.deepEqual(baseScreen.buttons.at(-1).bind.list.map(c => c.name), ['', '恢复']);
    for (const edit of [
      s => s.background = '没有', s => s.screens[0].portrait = '没有',
      s => s.screens[0].buttons.at(-2).bind.text = '#技能 不存在的技能',
      s => s.screens[0].buttons.at(-2).x = 0,
      s => s.screens[0].buttons.at(-3).icon = '没这张图',
      s => s.screens[0].buttons.at(-3).iconSize = 101,
      s => s.scripts.broken.text = '#背景 找不到', s => s.scripts.broken.text = '#立绘 对手 找不到',
      s => s.screens[0].enter.text = '#背景', s => s.screens[0].buttons.at(-1).bind.text = '#立绘',
    ]) {
      const bad = structuredClone(layersBody); edit(bad.schemes[0]);
      assert.equal((await call('plugin/minigame-blackjack', bad)).status, 400);
    }
    assert.deepEqual((await call('plugin/minigame-blackjack')).result.schemes, readBack.schemes);

    const repeat = Mini.Library.template();
    Object.assign(repeat.rules, { firstActor: 'player', rounds: 6, startChips: 20, targetChips: 0, maxLosses: 0, roundsResult: 'score' });
    repeat.weak.perRound = true;
    repeat.loadout = [{ id: 'read', skillId: 'top3', owner: 'enemy', when: 'turnStart', order: 10, gate: 'before', enabled: true, silent: true }];
    repeat.screens[0].buttons.push({ id: 'break', label: '破', style: 'circle', x: 81, y: 55, w: 8, h: 8, bind: { type: 'break' } });
    repeat.scripts = { roundWin: { text: '#汗珠 56.4 38' }, roundStart: { text: '#汗珠 关' } };
    const saveRepeat = () => call('plugin/minigame-blackjack', { enabled: true, schemes: [repeat], library: Mini.Library.presets() });
    const savedRepeat = await saveRepeat();
    assert.equal(savedRepeat.status, 200, savedRepeat.result.error);
    const six = rules.makeScheme(savedRepeat.result.schemes[0], savedRepeat.result);
    assert.deepEqual(six.scripts.roundWin.list, [{ code: 'sweat', point: { x: 56.4, y: 38 } }]);
    assert.equal(six.scripts.roundStart.list[0].point, null);
    const session = rules.createState(six, 9), weakDot = six.screens[0].buttons.at(-1);
    assert.equal(six.skillCards[0].silent, true);
    const secret = rules.createState(six, 9);
    secret.enemyDeck = ['S-K', 'S-5', 'S-2'];
    assert.equal(rules.runSkillWindow(secret, six, 'turnStart', 'enemy'), '');
    assert.equal(secret.enemyDeck.at(-1), 'S-K', '不在日志中透露技能，仍能重排前三张牌');
    for (let round = 0; round < 6; round++) {
      if (round) assert(rules.act(session, six, 'next').ok);
      assert.equal(session.confidence, six.weak.confidenceMax);
      assert.equal(session.weakBroken, false);
      assert(rules.breakByButton(session, six, weakDot).broken);
      assert.equal(rules.breakByButton(session, six, weakDot).ok, false);
      assert.equal(rules.runSkillWindow(session, six, 'turnStart', 'enemy'), '');
      assert(rules.act(session, six, 'hit').ok);
      assert(rules.act(session, six, 'stand').ok);
    }
    assert.equal(session.weakBreakCount, 6);
    assert.equal(session.status, session.wins > session.losses ? 'won' : session.wins < session.losses ? 'lost' : 'draw');
    repeat.scripts.roundWin.text = '#汗珠 140 22';
    assert.equal((await saveRepeat()).status, 400);

    const board = Mini.Library.template();
    board.weak.items = [{ id: 'peek', label: '看穿', damage: 3 }];
    board.weak.click.item = 'peek';
    const dot = { id: 'dot', label: 'X', x: 73, y: 52.9, w: 14, h: 8, style: 'circle', bind: { type: 'break' },
      showIf: '#如果 小游戏 21点 弱点暴露 并且 开关 惹恼女王 开', showGroups: [[]] };
    board.screens[0].buttons.push(dot, { ...dot, id: 'dot2', x: 88, showIf: '小游戏 21点 主角手牌数 >= 1' });
    board.scripts = { broken: { text: '#如果 小游戏 21点 弱点击破\n＃发动技能　沉默　＃获得技能　观星\n#否则\n#发动技能 强制抽牌\n#结束' } };
    const body = { enabled: true, schemes: [board], library: Mini.Library.presets() };
    const posted = await call('plugin/minigame-blackjack', body);
    assert.equal(posted.status, 200, posted.result.error);
    const profile2 = posted.result;
    const match = rules.makeScheme(profile2.schemes[0], profile2);
    const turn = rules.createState(match, 23);
    const circle = match.screens[0].buttons.at(-2), another = match.screens[0].buttons.at(-1);
    const env = { switchValue: () => true };
    assert.equal(rules.buttonVisible(circle, turn, match, env), false);
    assert.equal(rules.breakByButton(turn, match, circle, env).ok, false);
    assert.equal(turn.confidence, 3);
    assert.equal(rules.interfere(turn, match, 'peek').exposed, true, '有击破点时先暴露，不能被原来的自动完成抢走');
    assert.equal(rules.buttonVisible(circle, turn, match, { switchValue: () => false }), false);
    assert.equal(rules.buttonVisible(circle, turn, match, env), true);
    assert.equal(rules.buttonVisible(another, turn, match), false);
    for (const [w, h] of [[1104, 621], [816, 624], [624, 816]]) {
      const [rect] = rules.buttonRects({ buttons: [circle] }, w, h);
      assert.equal(rect.w, rect.h);
      assert.equal(rules.hitButton([rect], rect.x + 1, rect.y + 1), null);
      assert.equal(rules.hitButton([rect], w * 0.73, h * 0.529).id, 'dot');
    }
    assert(rules.breakByButton(turn, match, circle, env).broken);
    assert.deepEqual(turn.cues, ['broken']);
    assert.equal(turn.silenceRounds.enemy, 0, '触发事件本身不自动附送沉默');
    assert.equal(rules.breakByButton(turn, match, circle, env).ok, false);
    assert.equal(turn.weakBreakCount, 1);
    const [event] = match.scripts.broken.list;
    assert(rules.matchesGroup(event.groups, turn, match));
    assert.deepEqual(event.yes.map(x => x.mode), ['cast', 'learn']);
    for (const cmd of event.yes) rules.eventSkill(turn, match, cmd, profile2.library);
    assert.equal(turn.silenceRounds.enemy, 1);
    assert.equal(turn.roundBuff, null);
    rules.eventSkill(turn, match, event.yes[1], profile2.library);
    assert.equal(turn.learnedSkills.length, 1);
    for (let i = 0; i < 2; i++) {
      turn.stage = 'roundOver'; rules.act(turn, match, 'next');
      assert.equal(turn.roundBuff.count, 3);
    }
    const fresh = rules.createState(match, 28);
    assert.equal(fresh.learnedSkills.length, 0);
    assert(rules.act(fresh, match, 'hit').ok);
    assert(rules.buttonVisible(another, fresh, match));
    assert(rules.breakByButton(fresh, match, another).broken, '满足其他条件后，无需先清空信心');
    assert.equal(fresh.confidence, 0);
    assert.equal(rules.buttonVisible(another, fresh, match), false);
    for (const edit of [
      c => { c.schemes[0].screens[0].buttons.at(-2).showIf = '#如果 变量 不存在的变量 >= 1'; },
      c => { c.schemes[0].scripts.broken.text = '#发动技能 不存在的技能'; },
      c => { c.schemes[0].scripts.broken.text = '#获得技能'; },
    ]) {
      const bad = structuredClone(body); edit(bad);
      assert.equal((await call('plugin/minigame-blackjack', bad)).status, 400);
    }

    // 两个玩法共用宿主，单独停用任何一个不能打断另一个。
    const duel = require('../core/minigame-duel').newScheme([]);
    duel.phases.forEach(phase => { phase.portrait = 'bg'; });
    const duels = enabled => call('plugin/minigame-duel', { enabled, schemes: [duel] });
    const hostOn = () => studio.project.plugins().find(x => x.name === Host.ENTRY.name)?.status;
    assert.equal((await duels(true)).status, 200);
    assert.equal((await call('plugin/minigame-blackjack', { ...profile, enabled: false })).status, 200);
    assert.equal(hostOn(), true);
    assert.equal((await call('plugin/minigame-blackjack', profile)).status, 200);
    assert.equal((await duels(false)).status, 200);
    assert.equal(hostOn(), true);

    // 停用：配置不动、脚本不删、登记为关
    r = await call('plugin/minigame-blackjack', { enabled: false, schemes: saved.schemes || [sample] }); assert.equal(r.status, 200, JSON.stringify(r.result));
    assert.equal(fs.existsSync(path.join(dir, Mini.PLUGIN_FILE)), true);
    assert.equal(fs.existsSync(path.join(dir, Host.PLUGIN_FILE)), true);
    assert.equal(studio.project.plugins().find(x => x.name === Mini.ENTRY.name)?.status, false);
    assert.equal(studio.project.plugins().find(x => x.name === Host.ENTRY.name)?.status, false);

    console.log('小游戏·21点的规则、共享库、旧方案转换、条件演出、技能触发、保存校验、宿主共用和插件交付均通过');
  } finally { server.closeAllConnections?.(); server.close(); fs.rmSync(root, { recursive: true, force: true }); }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
