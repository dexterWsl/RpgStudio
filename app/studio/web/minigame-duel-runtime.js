'use strict';
// 小游戏玩法插件：打牌·弱点（RpgStudio_Minigame_Duel）。
// 保留原有牌桌/招式和弱点玩法；通用启动、等待、结果、查询由先加载的宿主 RpgStudio_Minigame 提供。
// 方案存在 System.json → rpgStudioDuelSchemes；本文件不内置任何角色、台词或图片。
(() => {
  'use strict';

  const KEY = 'rpgStudioDuelSchemes';
  const GAME_ID = 'duel';
  const GAME_NAMES = ['打牌', '弱点对决'];
  const PLUGIN_NAME = 'RpgStudio_Minigame_Duel';
  const DEFAULT_FONT = 'sans-serif';

  const QUERIES = [
    { id: 'victory', names: ['胜利'], type: 'bool', standard: true, desc: '全部弱点击破，赢下牌局' },
    { id: 'defeat', names: ['失败'], type: 'bool', standard: true, desc: '集中力归零（认输算中途退出，不算失败）' },
    { id: 'complete', names: ['完成'], type: 'bool', standard: true, desc: '按胜负正常结束' },
    { id: 'aborted', names: ['中途退出'], type: 'bool', standard: true, desc: '主动认输/离开' },
    { id: 'weakBroken', names: ['弱点击破','击破弱点'], type: 'bool', desc: '本局至少击破过一次弱点' },
    { id: 'brokenCount', names: ['击破数'], type: 'int', desc: '已击破的弱点数量' },
    { id: 'allBroken', names: ['全击破'], type: 'bool', desc: '所有幕的弱点都被击破' },
    { id: 'focus', names: ['剩余集中力','集中力'], type: 'int', desc: '结算时的集中力' },
    { id: 'turns', names: ['回合数'], type: 'int', desc: '已进行的回合数' },
  ];
  const PARAMS = [
    { key: 'maxFocus', names: ['集中力上限'], type: 'int', min: 5, max: 99 },
    { key: 'energy', names: ['每回合能量'], type: 'int', min: 1, max: 9 },
    { key: 'handSize', names: ['手牌上限'], type: 'int', min: 3, max: 8 },
  ];
  const ACTIONS = [
    { id: 'play', names: ['出牌'], desc: '点手牌；干扰牌还要再点对手立绘' },
    { id: 'break', names: ['击破弱点'], desc: '弱点暴露后按 X 或点击 X 圈' },
    { id: 'endTurn', names: ['结束回合'], desc: '结算对手反驳并抽新手牌' },
    { id: 'forfeit', names: ['认输'], desc: '中途离开，记为中途退出' },
  ];
  const SLOTS = [
    { id: 'duel', names: ['牌局进行中'], desc: '三幕立绘、弱点和手牌由牌桌规则渲染' },
  ];

  function isObject(value) { return !!value && typeof value === 'object' && !Array.isArray(value); }
  function whole(value, fallback) { const n = Number(value); return Number.isFinite(n) ? Math.round(n) : fallback; }
  function textOf(value, max) { return String(value == null ? '' : value).trim().slice(0, max); }
  function rawNumber(value, fallback) {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
  }

  // 编辑器保存前和运行时开始前都会经过这里，所以规则和默认值只有一份。
  function brandNewDuel() {
    return {
      id: 1, name: '新打牌方案', title: '小游戏·打牌', opponent: '对手', opening: '', winText: '', loseText: '',
      resultVariable: 0, maxFocus: 12, energy: 3, handSize: 5, outcomes: [],
      cards: [
        { id: 'probe', name: '追问', cost: 1, pressure: 1, shield: 0, draw: 0, text: '干扰：点击对方立绘，动摇 +1。' },
        { id: 'guard', name: '稳住阵脚', cost: 1, pressure: 0, shield: 3, draw: 0, text: '获得 3 点护盾，抵挡下一次反驳。' },
        { id: 'draw', name: '整理思路', cost: 0, pressure: 0, shield: 0, draw: 1, text: '抽 1 张牌。' },
      ],
      deck: ['probe', 'probe', 'probe', 'probe', 'guard', 'guard', 'draw', 'draw'],
      phases: [
        { label: '第一幕', portrait: '', line: '「先别急着下结论——你确定要押这一手吗？」', threshold: 4, attack: 2,
          breakResult: 'normal', breakAfter: 'end', weakPoints: [{ label: '弱点', x: 50, y: 45 }] },
      ],
    };
  }

  // 击破弱点时的结果条件（剧情杀）：每次击破按列表从上到下判断，命中就覆盖该幕的“击破后”设置。
  function roundMatches(spec, roundNo) {
    const s = textOf(spec, 60).replace(/\s+/g, '');
    if (!s || s === '*' || s === '每轮') return true;
    return s.split(/[,，]/).some(part => {
      const m = /^(\d+)(?:-(\d+))?$/.exec(part); if (!m) return false;
      const a = Number(m[1]), b = m[2] ? Number(m[2]) : a;
      return roundNo >= a && roundNo <= b;
    });
  }
  function validRoundSpec(spec) {
    const s = textOf(spec, 60).replace(/\s+/g, '');
    if (!s || s === '*' || s === '每轮') return true;
    return s.split(/[,，]/).every(part => {
      const m = /^(\d+)(?:-(\d+))?$/.exec(part); if (!m) return false;
      const a = Number(m[1]), b = m[2] ? Number(m[2]) : a;
      return a >= 1 && b >= a && b <= 999;
    });
  }
  function normalizeOutcome(raw) {
    const o = isObject(raw) ? raw : {};
    const kind = o.kind === 'var' ? 'var' : 'switch';
    const out = {
      kind, target: whole(o.target, 0), rounds: textOf(o.rounds, 60) || '*',
      result: o.result === 'lose' ? 'lose' : 'win', after: o.after === 'continue' ? 'continue' : 'end',
    };
    if (kind === 'switch') out.value = o.value !== false;
    else { out.op = ['>=', '>', '<=', '<', '=', '!='].includes(o.op) ? o.op : '>='; out.amount = whole(o.amount, 0); }
    return out;
  }
  function runtimeEnv() {
    const g = typeof globalThis !== 'undefined' ? globalThis : {};
    const sw = g.$gameSwitches || null, vars = g.$gameVariables || null;
    return {
      switchValue: id => !!(sw && typeof sw.value === 'function' ? sw.value(Number(id)) : false),
      varValue: id => Number(vars && typeof vars.value === 'function' ? vars.value(Number(id)) : 0) || 0,
    };
  }
  function compareOutcomeVar(cur, op, amount) {
    if (op === '>') return cur > amount; if (op === '<') return cur < amount;
    if (op === '<=') return cur <= amount; if (op === '=') return cur === amount; if (op === '!=') return cur !== amount;
    return cur >= amount;
  }
  function outcomeConditionMet(o, env) {
    if (o.kind === 'switch') return !!env.switchValue(o.target) === (o.value !== false);
    return compareOutcomeVar(Number(env.varValue(o.target)) || 0, o.op || '>=', Number(o.amount) || 0);
  }
  function findDuelOutcome(state, duel, phaseNo, env) {
    if (!Array.isArray(duel.outcomes) || !duel.outcomes.length) return null;
    const e = env || runtimeEnv(), no = phaseNo || (state.phase + 1);
    for (const o of duel.outcomes) if (roundMatches(o.rounds, no) && outcomeConditionMet(o, e)) return o;
    return null;
  }

  // 空表单、旧配置和手写 JSON 都补成完整结构。范围检查在 makeDuel() 里做。
  function normalizeDuel(raw) {
    const r = isObject(raw) ? raw : {};
    const cards = (Array.isArray(r.cards) ? r.cards : []).map((c, i) => ({
      id: textOf(c && c.id, 32) || 'c' + (i + 1),
      name: textOf(c && c.name, 30) || '未命名牌',
      cost: whole(c && c.cost, 1), pressure: whole(c && c.pressure, 0),
      shield: whole(c && c.shield, 0), draw: whole(c && c.draw, 0),
      text: textOf(c && c.text, 140),
    }));
    const phases = (Array.isArray(r.phases) ? r.phases : []).map((p, i) => ({
      label: textOf(p && p.label, 30) || '第 ' + (i + 1) + ' 幕',
      portrait: textOf(p && p.portrait, 300).replace(/\\/g, '/'),
      line: textOf(p && p.line, 180), threshold: whole(p && p.threshold, 4), attack: whole(p && p.attack, 2),
      breakResult: p && ['win', 'lose'].includes(p.breakResult) ? p.breakResult : 'normal',
      breakAfter: p && p.breakAfter === 'continue' ? 'continue' : 'end',
      weakPoints: (Array.isArray(p && p.weakPoints) ? p.weakPoints : []).map(w => ({
        label: textOf(w && w.label, 30) || '弱点',
        x: rawNumber(w && w.x, 50), y: rawNumber(w && w.y, 50),
      })),
    }));
    return {
      id: whole(r.id, 1), name: textOf(r.name, 60) || '新牌局', title: textOf(r.title, 80), opponent: textOf(r.opponent, 40) || '对手',
      opening: textOf(r.opening, 300), winText: textOf(r.winText, 300), loseText: textOf(r.loseText, 300),
      resultVariable: whole(r.resultVariable, 0), maxFocus: whole(r.maxFocus, 12), energy: whole(r.energy, 3), handSize: whole(r.handSize, 5),
      cards, deck: Array.isArray(r.deck) ? r.deck.map(v => String(v)) : [],
      outcomes: (Array.isArray(r.outcomes) ? r.outcomes : []).map(normalizeOutcome),
      phases,
    };
  }

  // 严格校验并返回干净配置。opts.images 是当前工程 img/pictures 的名字集合；opts.allowMissingPortrait 给编辑器「先看草稿」留口。
  function makeDuel(raw, opts = {}) {
    const bad = message => { throw new Error(message); };
    const d = normalizeDuel(raw);
    if (!Number.isInteger(d.id) || d.id <= 0) bad('牌局编号不正确，请刷新后重试');
    if (!d.name || d.name.length > 40) bad('牌局名称要填 1～40 个字');
    if (/[\r\n,，]/.test(d.name) || /^\d+$/.test(d.name)) bad('牌局名称里不能有逗号、换行，也不能是纯数字');
    if (d.title.length > 60) bad('标题请在 60 个字以内');
    if (!d.opponent) bad('请填写对手名');
    if (d.opening.length > 240 || d.winText.length > 240 || d.loseText.length > 240) bad('开场白和胜负台词请在 240 个字以内');
    if (!(d.maxFocus >= 5 && d.maxFocus <= 99)) bad('你的集中力上限要在 5～99 之间');
    if (!(d.energy >= 1 && d.energy <= 9)) bad('每回合能量要在 1～9 之间');
    if (!(d.handSize >= 3 && d.handSize <= 8)) bad('手牌上限要在 3～8 之间');
    if (!(d.resultVariable >= 0 && d.resultVariable <= 9999)) bad('结果变量要在 0～9999 之间（0 表示不写入）');
    if (d.cards.length < 1 || d.cards.length > 24) bad('至少需要 1 张牌，最多 24 张');
    const ids = new Set();
    for (const c of d.cards) {
      if (!/^[a-z][a-z0-9_-]{0,31}$/.test(c.id)) bad('牌的编号只能用小写字母、数字、横线或下划线，并以字母开头');
      if (ids.has(c.id)) bad('牌「' + c.name + '」的编号重复了');
      ids.add(c.id);
      if (c.name.length > 20) bad('牌名请在 20 个字以内');
      if (!(c.cost >= 0 && c.cost <= 9)) bad('「' + c.name + '」的费用要在 0～9 之间');
      if (!(c.pressure >= 0 && c.pressure <= 9)) bad('「' + c.name + '」的干扰值要在 0～9 之间');
      if (!(c.shield >= 0 && c.shield <= 30)) bad('「' + c.name + '」的护盾值要在 0～30 之间');
      if (!(c.draw >= 0 && c.draw <= 4)) bad('「' + c.name + '」的抽牌数要在 0～4 之间');
      if (!c.pressure && !c.shield && !c.draw) bad('「' + c.name + '」至少要有一个效果：干扰、护盾或抽牌');
      if (c.text.length > 100) bad('「' + c.name + '」的说明请在 100 个字以内');
    }
    if (d.deck.length < 1 || d.deck.length > 60) bad('牌组要有 1～60 张牌');
    if (d.deck.length < d.handSize) bad('牌组张数不能少于手牌上限（' + d.handSize + ' 张）');
    for (const id of d.deck) if (!ids.has(id)) bad('牌组里有不存在的牌编号「' + id + '」');
    if (d.outcomes.length > 30) bad('击破结果条件最多 30 条');
    for (const o of d.outcomes) {
      if (!Number.isInteger(o.target) || o.target < 1) bad('击破结果条件要选择一个开关或变量');
      if (!validRoundSpec(o.rounds)) bad('击破结果条件的「生效幕」要写 *（每幕）、1、1,3 或 2-4 这样的幕次');
      if (o.kind === 'var' && !Number.isSafeInteger(o.amount)) bad('击破结果条件的比较值不正确');
      if (!['win', 'lose'].includes(o.result)) bad('击破结果条件的结果只能是必赢或必输');
      if (!['continue', 'end'].includes(o.after)) bad('击破结果条件要选「继续游戏」或「结束整局」');
    }
    if (d.phases.length < 1 || d.phases.length > 5) bad('立绘阶段要有 1～5 幕');
    d.phases.forEach((p, i) => {
      const where = '第 ' + (i + 1) + ' 幕';
      if (!p.label) bad(where + '的标签不能为空');
      if (!p.portrait) bad(where + '还没有选择立绘');
      if (p.portrait.includes('..') || p.portrait.startsWith('/')) bad(where + '的立绘名不正确');
      if (opts.images && !opts.allowMissingPortrait && !opts.images.has(p.portrait)) bad(where + '的立绘「' + p.portrait + '」不在 img/pictures 里');
      if (!(p.threshold >= 1 && p.threshold <= 20)) bad(where + '的动摇门槛要在 1～20 之间');
      if (!(p.attack >= 0 && p.attack <= 20)) bad(where + '的反驳伤害要在 0～20 之间');
      if (!['normal', 'win', 'lose'].includes(p.breakResult)) bad(where + '的击破后结果不正确');
      if (!['continue', 'end'].includes(p.breakAfter)) bad(where + '的击破后是否继续不正确');
      if (p.weakPoints.length < 1 || p.weakPoints.length > 4) bad(where + '至少要有 1 个弱点，最多 4 个');
      for (const w of p.weakPoints) {
        if (w.x < 0 || w.x > 100 || w.y < 0 || w.y > 100) bad(where + '的弱点坐标要在 0～100 之间');
        if (!w.label) bad(where + '的弱点名称不能为空');
      }
    });
    if (opts.uniqueNames) {
      const seen = new Set();
      for (const duel of opts.uniqueNames) {
        if (seen.has(duel.name)) bad('牌局名称「' + duel.name + '」重复了');
        seen.add(duel.name);
      }
    }
    return d;
  }

  // 旧式结果变量兼容：认输（aborted）在新查询里不是 defeat，但旧结果变量仍写 -1。
  function resultOf(state) { return state.status === 'won' ? 1 : (state.status === 'lost' || state.status === 'aborted') ? -1 : 0; }

  // 新宿主查询：结果事实由玩法在这里统一计算。
  function computeQueries(state, duel) {
    const won = state.status === 'won', lost = state.status === 'lost', aborted = state.status === 'aborted' || state.gaveUp === true;
    const broken = Math.max(0, Math.min(duel.phases.length, Number(state.phase) || 0));
    return {
      victory: won, defeat: lost, complete: won || lost, aborted,
      weakBroken: broken > 0, brokenCount: broken, allBroken: broken >= duel.phases.length,
      focus: Math.max(0, Number(state.focus) || 0), turns: Math.max(1, Number(state.turn) || 1), status: state.status,
    };
  }
  function paramsOf(duel) {
    return { maxFocus: duel.maxFocus, energy: duel.energy, handSize: duel.handSize, phases: Array.isArray(duel.phases) ? duel.phases.length : 0 };
  }

  function shuffled(list, rng) {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function drawCards(state, duel, count, rng) {
    const got = [];
    for (let i = 0; i < count; i++) {
      if (!state.deck.length) {
        if (!state.discard.length) break;
        state.deck = shuffled(state.discard.splice(0), rng);
      }
      const id = state.deck.pop();
      state.hand.push(id);
      got.push(id);
    }
    return got;
  }

  function beginTurn(state, duel, rng) {
    state.energy = duel.energy;
    state.shield = 0;
    drawCards(state, duel, Math.max(0, duel.handSize - state.hand.length), rng);
  }

  function createDuelState(duel, rng = Math.random) {
    const state = {
      focus: duel.maxFocus, maxFocus: duel.maxFocus, shield: 0, energy: 0, turn: 1,
      phase: 0, pressure: 0, revealed: false, deck: shuffled(duel.deck, rng), discard: [], hand: [], status: 'playing', gaveUp: false,
      finalOverride: '', endReason: '',
    };
    beginTurn(state, duel, rng);
    return state;
  }

  function cardOf(duel, id) { return duel.cards.find(c => c.id === id) || null; }

  // index 是当前手牌里的位置。干扰牌（pressure > 0）需要在画面上点选立绘后，由场景调用本函数。
  function playCard(state, duel, index) {
    if (state.status !== 'playing') return { ok: false, error: '牌局已经结束了' };
    const id = state.hand[index];
    const card = id ? cardOf(duel, id) : null;
    if (!card) return { ok: false, error: '这张牌不在手牌里' };
    if (state.energy < card.cost) return { ok: false, error: '能量不足' };
    if (state.revealed && card.pressure > 0) return { ok: false, error: '弱点已经暴露，先把它击破' };
    state.energy -= card.cost;
    state.hand.splice(index, 1);
    let drawn = [];
    let revealedNow = false;
    if (card.shield > 0) state.shield += card.shield;
    if (card.draw > 0) drawn = drawCards(state, duel, card.draw, Math.random);
    if (card.pressure > 0) {
      const threshold = duel.phases[state.phase].threshold;
      const before = state.pressure;
      state.pressure = Math.min(threshold, state.pressure + card.pressure);
      if (!state.revealed && before < threshold && state.pressure >= threshold) revealedNow = true;
      if (state.pressure >= threshold) state.revealed = true;
    }
    state.discard.push(card.id);
    return { ok: true, card, drawn, revealedNow, revealed: state.revealed };
  }

  function breakWeakness(state, duel) {
    if (state.status !== 'playing') return { ok: false, error: '牌局已经结束了' };
    if (!state.revealed) return { ok: false, error: '还没有看到弱点' };
    const phaseNo = state.phase + 1, phase = duel.phases[state.phase] || {};
    // 方案级「击破结果条件」优先；没有命中时，再看这一幕自己配置的击破后结果。
    const hit = findDuelOutcome(state, duel, phaseNo);
    const result = hit ? hit.result : (['win', 'lose'].includes(phase.breakResult) ? phase.breakResult : 'normal');
    const after = hit ? hit.after : (phase.breakAfter === 'continue' ? 'continue' : 'end');
    state.phase += 1;
    state.pressure = 0;
    state.revealed = false;
    if (result !== 'normal') {
      // 必赢/必输且「立即结束整局」：不等其他幕或集中力，本幕击破后就定局。
      if (after === 'end') {
        state.status = result === 'win' ? 'won' : 'lost'; state.endReason = 'scripted';
        return { ok: true, won: state.status === 'won', ended: true, forced: true, result, after, phase: state.phase, conditional: !!hit };
      }
      // 必赢/必输但「继续游戏」：本幕照常进入下一幕，最终结局以这次锁定为准。
      state.finalOverride = result;
    }
    if (state.phase >= duel.phases.length) {
      if (state.finalOverride === 'lose') { state.status = 'lost'; state.endReason = 'scripted'; }
      else if (state.finalOverride === 'win') { state.status = 'won'; state.endReason = 'scripted'; }
      else state.status = 'won';
    }
    return { ok: true, won: state.status === 'won', ended: state.status !== 'playing', forced: result !== 'normal', result, after, phase: state.phase, conditional: !!hit };
  }

  function endTurn(state, duel, rng = Math.random) {
    if (state.status !== 'playing') return null;
    const attack = duel.phases[state.phase].attack || 0;
    const absorbed = Math.min(state.shield, attack);
    const damage = attack - absorbed;
    state.focus = Math.max(0, state.focus - damage);
    state.shield = 0;
    if (state.focus <= 0) {
      if (state.finalOverride === 'win') { state.status = 'won'; state.endReason = 'scripted'; }
      else { state.status = 'lost'; state.endReason = state.finalOverride === 'lose' ? 'scripted' : 'focus'; }
      return { attack, absorbed, damage };
    }
    state.turn += 1;
    state.discard.push(...state.hand);
    state.hand = [];
    beginTurn(state, duel, rng);
    return { attack, absorbed, damage };
  }

  const api = {
    KEY, GAME_ID, GAME_NAMES, PLUGIN_NAME, QUERIES, PARAMS, ACTIONS, SLOTS,
    brandNewDuel, normalizeDuel, makeDuel, resultOf, computeQueries, paramsOf, shuffled, drawCards, createDuelState,
    cardOf, playCard, breakWeakness, endTurn,
    runtimeEnv, roundMatches, validRoundSpec, outcomeConditionMet, findDuelOutcome,
  };
  if (typeof Game_Interpreter === 'undefined') {
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    return;
  }

  // ===========================================================================
  //  RPG Maker MZ 运行时
  // ===========================================================================
  const W = () => Graphics.width;
  const H = () => Graphics.height;
  const FONT = () => (typeof $gameSystem !== 'undefined' && $gameSystem.mainFontFace && $gameSystem.mainFontFace()) || DEFAULT_FONT;

  function drawPanel(ctx, x, y, w, h, fill = 'rgba(10, 7, 16, 0.82)', line = 'rgba(218, 185, 121, 0.35)', cut = 10) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x + cut, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + h - cut);
    ctx.lineTo(x + w - cut, y + h); ctx.lineTo(x, y + h); ctx.lineTo(x, y + cut); ctx.closePath();
    ctx.fillStyle = fill; ctx.fill();
    ctx.lineWidth = 1; ctx.strokeStyle = line; ctx.stroke();
    ctx.restore();
  }
  function rule(ctx, x, y, w, color) {
    ctx.save(); ctx.fillStyle = color; ctx.fillRect(x, y, w, 2); ctx.restore();
  }
  function wrapText(ui, value, width, maxLines) {
    const text = String(value || '');
    const lines = []; let line = '';
    for (const ch of text) {
      if (ch === '\n') { lines.push(line); line = ''; continue; }
      if (line && ui.measureTextWidth(line + ch) > width) { lines.push(line); line = ch; }
      else line += ch;
      if (lines.length > maxLines) break;
    }
    if (line && lines.length <= maxLines) lines.push(line);
    return lines.slice(0, maxLines);
  }
  function drawWrapped(ui, value, x, y, width, lineHeight, maxLines) {
    const lines = wrapText(ui, value, width, maxLines);
    for (let i = 0; i < lines.length; i++) ui.drawText(lines[i], x, y + i * lineHeight, width, lineHeight, 'left');
    return lines.length * lineHeight;
  }
  function setFont(ui, size, color, outline = 3) {
    ui.fontFace = FONT();
    ui.fontSize = size;
    ui.textColor = color || '#f5eee2';
    ui.outlineColor = 'rgba(4, 2, 8, 0.72)';
    ui.outlineWidth = outline;
  }
  class Scene_Duel extends Scene_Base {
    prepare(payload) { this._incoming = payload; }
    create() {
      super.create();
      this._host = (this._incoming && this._incoming.host) || (typeof window !== 'undefined' ? window.RpgStudioMiniGames : null);
      this._duel = makeDuel(this._incoming && this._incoming.scheme ? this._incoming.scheme : this._incoming);
      this._state = createDuelState(this._duel);
      this._frames = 0; this._selected = -1; this._hover = -1; this._breaking = 0; this._exitLock = 0;
      this._marks = []; this._toast = ''; this._toastFrames = 0; this._portraitIndex = -1; this._gaveUp = false;
      this._rects = { hand: [], end: null, forfeit: null };
      this._back = new Bitmap(W(), H());
      this._backSprite = new Sprite(this._back); this.addChild(this._backSprite);
      this._portraitSprite = new Sprite(); this.addChild(this._portraitSprite);
      this._ui = new Bitmap(W(), H());
      this._uiSprite = new Sprite(this._ui); this.addChild(this._uiSprite);
      this._drawBack();
      this._setPortrait(0);
      this._applyResult();
      this._paint();
    }

    _resultVariable() { return this._duel.resultVariable || 0; }
    _applyResult() {
      const id = this._resultVariable();
      if (id > 0) $gameVariables.setValue(id, resultOf(this._state));
    }

    _drawBack() {
      const ctx = this._back.context, w = W(), h = H();
      const bg = ctx.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, '#31202f'); bg.addColorStop(0.42, '#1d1326'); bg.addColorStop(1, '#09070e');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
      const halo = ctx.createRadialGradient(w * 0.56, h * 0.43, 40, w * 0.56, h * 0.43, h * 0.75);
      halo.addColorStop(0, 'rgba(170, 67, 84, 0.30)'); halo.addColorStop(0.5, 'rgba(87, 45, 97, 0.13)'); halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = halo; ctx.fillRect(0, 0, w, h);
      ctx.save();
      ctx.strokeStyle = 'rgba(226, 197, 143, 0.09)'; ctx.lineWidth = 1;
      for (let i = -h; i < w; i += 82) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + h, h); ctx.stroke(); }
      ctx.restore();
      const floor = ctx.createLinearGradient(0, h * 0.62, 0, h);
      floor.addColorStop(0, 'rgba(5, 3, 9, 0)'); floor.addColorStop(1, 'rgba(5, 3, 9, 0.9)');
      ctx.fillStyle = floor; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(224, 190, 124, 0.25)'; ctx.lineWidth = 1;
      ctx.strokeRect(10.5, 10.5, w - 21, h - 21);
      ctx.fillStyle = '#a32335'; ctx.fillRect(0, 0, 8, h);
      ctx.fillStyle = 'rgba(224, 190, 124, 0.6)'; ctx.fillRect(8, 0, 2, h);
    }

    _setPortrait(index) {
      const phase = this._duel.phases[index];
      if (!phase) return;
      this._portraitIndex = index;
      this._portraitSprite.bitmap = ImageManager.loadPicture(phase.portrait);
      this._portraitSprite.opacity = 0;
      this._portraitSprite.x = 0; this._portraitSprite.y = 0;
    }

    _wantsPortraitUpdate() {
      const b = this._portraitSprite.bitmap;
      if (!b) return;
      if (b.isReady()) {
        if (this._portraitSprite.scale.x !== W() / b.width) this._portraitSprite.scale.set(W() / b.width, H() / b.height);
        const target = 230;
        if (this._portraitSprite.opacity < target) this._portraitSprite.opacity = Math.min(target, this._portraitSprite.opacity + 9);
      }
    }

    _toastText(text, frames = 120) { this._toast = text; this._toastFrames = frames; }
    _say(text, frames = 120) { this._toast = text; this._toastFrames = frames; this._paint(); }
    _handMetrics() {
      const n = this._state.hand.length, gap = 9;
      const cw = Math.min(146, Math.floor((W() - 24 - Math.max(0, n - 1) * gap) / Math.max(1, n)));
      return { n, cw, gap, total: n * cw + Math.max(0, n - 1) * gap, start: Math.round((W() - (n * cw + Math.max(0, n - 1) * gap)) / 2) };
    }
    _handRect(i) {
      const h = H(), { cw, gap, start } = this._handMetrics();
      const lift = i === this._selected ? 12 : 0;
      return { x: start + i * (cw + gap), y: h - 139 - lift, w: cw, h: 129 + lift };
    }
    _hitCard(x, y) {
      for (let i = this._state.hand.length - 1; i >= 0; i--) {
        const r = this._rects.hand[i]; if (r && x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) return i;
      }
      return -1;
    }
    _weakAt(x, y) {
      if (!this._state.revealed) return false;
      const w = W(), h = H();
      return this._duel.phases[this._state.phase].weakPoints.some(p => {
        const dx = x - w * p.x / 100, dy = y - h * p.y / 100;
        return dx * dx + dy * dy <= 48 * 48;
      });
    }

    _drawGauge(ui) {
      const w = W(), phase = this._duel.phases[this._state.phase], st = this._state;
      const gx = Math.round(w / 2 - 212), gy = 22, gw = 424, gh = 17;
      setFont(ui, 14, '#c8b690');
      ui.drawText('动　摇', gx, 1, 90, 22, 'left');
      setFont(ui, 14, st.revealed ? '#ffe2a0' : '#9e90a8');
      ui.drawText(st.revealed ? '弱点暴露！点 X 或按 X 键' : '选「干扰」牌，再点击立绘', gx + 72, 1, 330, 22, 'left');
      setFont(ui, 15, '#f7eedf');
      ui.drawText(st.pressure + ' / ' + phase.threshold, gx + gw - 82, 0, 82, 24, 'right');
      ui.fillRect(gx, gy, gw, gh, 'rgba(0, 0, 0, 0.55)');
      const ratio = Math.max(0, Math.min(1, st.pressure / Math.max(1, phase.threshold)));
      const pulse = st.revealed ? 0.72 + 0.28 * Math.sin(this._frames / 10) : 1;
      const ctx = ui.context; ctx.save(); ctx.globalAlpha = pulse; ctx.fillStyle = st.revealed ? '#f0c96b' : '#bd3850';
      ctx.fillRect(gx + 2, gy + 2, (gw - 4) * ratio, gh - 4); ctx.restore();
      ui.strokeRect ? ui.strokeRect(gx, gy, gw, gh, 'rgba(255, 232, 189, 0.65)') : null;
    }

    _drawTop(ui) {
      const w = W(), st = this._state, phase = this._duel.phases[st.phase];
      setFont(ui, 21, '#f8eedf'); ui.drawText(this._duel.title || '小游戏·打牌', 26, 12, 300, 28, 'left');
      setFont(ui, 13, '#d5ad76'); ui.drawText('小 游 戏 · 打 牌   /   ' + this._duel.opponent, 27, 43, 300, 20, 'left');
      setFont(ui, 15, '#e9dcc8'); ui.drawText('第 ' + st.turn + ' 回合', w - 190, 10, 166, 24, 'right');
      setFont(ui, 13, '#d0a577'); ui.drawText('第 ' + (st.phase + 1) + ' 幕 · ' + phase.label, w - 260, 34, 236, 20, 'right');
      this._rects.forfeit = { x: w - 118, y: 60, w: 94, h: 27 };
      setFont(ui, 12, '#b7a9c0'); ui.drawText('认输 / 离开', w - 118, 62, 94, 22, 'center');
      ui.fillRect(w - 118, 88, 94, 1, 'rgba(215, 190, 150, 0.35)');
    }

    _drawSide(ui) {
      const st = this._state, d = this._duel;
      drawPanel(ui.context, 24, 76, 268, 112, 'rgba(10, 7, 16, 0.78)', 'rgba(218, 165, 121, 0.38)', 9);
      setFont(ui, 12, '#d1b489'); ui.drawText('你 的 状 态', 38, 84, 180, 18, 'left');
      setFont(ui, 17, '#fff2df'); ui.drawText('集中力　' + st.focus + ' / ' + st.maxFocus, 38, 104, 232, 24, 'left');
      setFont(ui, 15, '#c1cbe5'); ui.drawText('护盾　' + st.shield, 38, 132, 118, 22, 'left');
      setFont(ui, 15, '#f1cd82'); ui.drawText('能量　' + st.energy + ' / ' + d.energy, 140, 132, 140, 22, 'left');
      rule(ui.context, 38, 159, 238, 'rgba(206, 167, 112, 0.28)');
      setFont(ui, 12, '#a69ab1'); ui.drawText('牌堆 ' + st.deck.length + '　弃牌 ' + st.discard.length, 38, 164, 232, 18, 'left');

      const phase = d.phases[st.phase];
      const quote = phase.line || d.opening || '';
      if (quote) {
        drawPanel(ui.context, 24, 198, 268, 118, 'rgba(16, 9, 19, 0.86)', 'rgba(218, 165, 121, 0.3)', 10);
        setFont(ui, 13, '#e1b778'); ui.drawText(ui._duelOpponent || d.opponent, 38, 205, 230, 20, 'left');
        setFont(ui, 16, '#efe4d5'); drawWrapped(ui, quote, 38, 232, 238, 23, 4);
      }
      if (this._duel.opening && st.turn === 1 && st.phase === 0) {
        setFont(ui, 12, '#a89caf'); drawWrapped(ui, '「' + this._duel.opening + '」', 36, 326, 240, 17, 2);
      }
    }

    _drawHand(ui) {
      const st = this._state, d = this._duel, w = W(), h = H();
      this._rects.hand = [];
      setFont(ui, 12, '#ad9db8');
      ui.drawText('手 牌　点牌选择' + (this._selected >= 0 ? ' → 再点对方立绘' : ''), 24, h - 166, 340, 18, 'left');
      const ctx = ui.context;
      st.hand.forEach((id, i) => {
        const c = cardOf(d, id); if (!c) return;
        const r = this._handRect(i); this._rects.hand[i] = r;
        const selected = i === this._selected, hovered = i === this._hover;
        const lift = selected ? 12 : 0;
        ctx.save();
        ctx.fillStyle = 'rgba(0, 0, 0, 0.45)'; ctx.fillRect(r.x + 5, h - 143 + 5, r.w - 5, r.h - 5);
        ctx.fillStyle = selected ? '#fff5dd' : '#ece1cf'; ctx.fillRect(r.x, r.y, r.w, r.h);
        ctx.strokeStyle = selected ? '#ffe5a3' : hovered ? '#e7b998' : '#7d1024';
        ctx.lineWidth = selected ? 3 : 1.5; ctx.strokeRect(r.x + 0.75, r.y + 0.75, r.w - 1.5, r.h - 1.5);
        const kind = c.pressure > 0 ? '#a51f36' : c.shield > 0 ? '#2f5d83' : '#7c682d';
        ctx.fillStyle = kind; ctx.fillRect(r.x + 1, r.y + 1, r.w - 2, 28);
        ctx.restore();
        setFont(ui, 17, '#fff5e8'); ui.drawText(c.name, r.x + 9, r.y + 4, r.w - 40, 23, 'left');
        setFont(ui, 18, '#ffe8b6'); ui.drawText(String(c.cost), r.x + r.w - 29, r.y + 4, 22, 23, 'center');
        setFont(ui, 13, '#4d2229', 0);
        let desc = c.text || '';
        if (!desc) {
          const bits = [];
          if (c.pressure) bits.push('干扰 +' + c.pressure); if (c.shield) bits.push('护盾 +' + c.shield); if (c.draw) bits.push('抽 ' + c.draw + ' 张');
          desc = bits.join('　');
        }
        drawWrapped(ui, desc, r.x + 10, r.y + 38, r.w - 20, 18, 3);
        setFont(ui, 11, '#7e2b35', 0);
        ui.drawText(c.pressure > 0 ? '干扰牌 · 点立绘' : c.shield > 0 ? '防御牌 · 立即打出' : '辅助牌 · 立即打出', r.x + 9, r.y + r.h - 21, r.w - 16, 16, 'left');
      });

      // 右侧的两个按钮
      this._rects.end = { x: w - 146, y: h - 107, w: 126, h: 46 };
      drawPanel(ctx, this._rects.end.x, this._rects.end.y, this._rects.end.w, this._rects.end.h, 'rgba(112, 17, 34, 0.92)', 'rgba(255, 216, 150, 0.6)', 8);
      setFont(ui, 17, '#fff1d8'); ui.drawText('结束回合', this._rects.end.x, this._rects.end.y + 8, this._rects.end.w, 25, 'center');
      setFont(ui, 12, '#b6a7bc'); ui.drawText('牌堆 ' + st.deck.length + '　·　弃牌 ' + st.discard.length, w - 152, h - 150, 138, 20, 'center');
      setFont(ui, 11, '#85788e'); ui.drawText('X 键：击破弱点', w - 152, h - 42, 138, 18, 'center');
    }

    _drawWeakPoints(ui) {
      const st = this._state;
      if (!st.revealed || st.status !== 'playing') return;
      const ctx = ui.context, w = W(), h = H(), phase = this._duel.phases[st.phase];
      const beat = 1 + 0.08 * Math.sin(this._frames / 12);
      phase.weakPoints.forEach(p => {
        const x = w * p.x / 100, y = h * p.y / 100, R = 29 * beat;
        ctx.save();
        // 透明底描边：只画细圈和 X 轮廓，不铺任何填色，立绘留在下面可见。
        ctx.lineCap = 'round';
        ctx.setLineDash([5, 5]); ctx.lineDashOffset = -this._frames / 9;
        ctx.strokeStyle = 'rgba(255, 228, 167, 0.86)'; ctx.lineWidth = 1.8;
        ctx.shadowColor = 'rgba(255, 165, 112, 0.9)'; ctx.shadowBlur = 10;
        ctx.beginPath(); ctx.arc(x, y, R, 0, Math.PI * 2); ctx.stroke();
        ctx.setLineDash([]); ctx.shadowBlur = 0;
        const d = 8.5;
        const drawX = () => { ctx.beginPath(); ctx.moveTo(x - d, y - d); ctx.lineTo(x + d, y + d); ctx.moveTo(x + d, y - d); ctx.lineTo(x - d, y + d); ctx.stroke(); };
        ctx.strokeStyle = 'rgba(20, 7, 14, 0.62)'; ctx.lineWidth = 6; drawX();
        ctx.strokeStyle = 'rgba(255, 231, 173, 0.98)'; ctx.lineWidth = 2.4; drawX();
        ctx.restore();
        const label = '弱点 · ' + p.label;
        setFont(ui, 13, '#ffe7b1', 4); ui.drawText(label, x - 110, y + R + 12, 220, 22, 'center');
      });
    }

    _drawMarks(ui) {
      const ctx = ui.context, w = W(), h = H();
      for (const m of this._marks) {
        const x = w * m.x / 100, y = h * m.y / 100;
        ctx.save(); ctx.translate(x, y); ctx.rotate(-0.12);
        ctx.strokeStyle = 'rgba(255, 170, 177, 0.5)'; ctx.lineWidth = 1.5; ctx.setLineDash([3, 3]);
        ctx.beginPath(); ctx.arc(0, 0, 23, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
        setFont(ui, 12, '#ffd7cb', 4); ui.drawText(m.text, x - 35, y - 10, 70, 20, 'center');
      }
    }

    _drawBreakBanner(ui) {
      const ctx = ui.context, w = W(), h = H();
      if (this._breaking > 0) {
        ctx.save(); ctx.fillStyle = 'rgba(8, 3, 12, 0.33)'; ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = 'rgba(126, 17, 38, 0.86)'; ctx.fillRect(0, h * 0.39, w, 104);
        ctx.fillStyle = '#f5c66a'; ctx.fillRect(0, h * 0.39, w, 3); ctx.fillRect(0, h * 0.39 + 101, w, 3);
        ctx.restore();
        setFont(ui, 50, '#fff2d5'); ui.drawText('弱 点 击 破', 0, h * 0.39 + 12, w, 68, 'center');
        setFont(ui, 16, '#f3d49b'); ui.drawText('露出破绽了……', 0, h * 0.39 + 158, w, 24, 'center');
      }
    }

    _drawToast(ui) {
      if (!this._toast) return;
      const w = W(), y = H() - 185;
      setFont(ui, 13, '#ffefd0'); const tw = Math.min(520, ui.measureTextWidth(this._toast) + 30);
      drawPanel(ui.context, Math.round((w - tw) / 2), y, tw, 25, 'rgba(18, 10, 25, 0.9)', 'rgba(237, 194, 120, 0.45)', 5);
      ui.drawText(this._toast, Math.round((w - tw) / 2) + 15, y + 2, tw - 30, 21, 'center');
    }

    _drawEnd(ui) {
      const st = this._state, w = W(), h = H(), win = st.status === 'won';
      const forced = !this._gaveUp && (st.endReason === 'scripted' || !!st.finalOverride);
      const ctx = ui.context; ctx.save(); ctx.fillStyle = 'rgba(7, 4, 12, 0.78)'; ctx.fillRect(0, 0, w, h); ctx.restore();
      drawPanel(ctx, w / 2 - 310, h / 2 - 132, 620, 264, 'rgba(25, 12, 25, 0.94)', win ? 'rgba(240, 201, 122, 0.8)' : 'rgba(180, 111, 119, 0.7)', 16);
      setFont(ui, 14, win ? '#eec981' : '#cba1a3'); ui.drawText(win ? (forced ? '牌 局 结 束 · 剧 情 锁 定' : '牌 局 结 束 · 你 赢 了') : (forced ? '牌 局 结 束 · 剧 情 锁 定' : '牌 局 结 束'), 0, h / 2 - 110, w, 24, 'center');
      setFont(ui, 44, win ? '#fff0cf' : '#e6c3c3');
      ui.drawText(win ? (forced ? '剧 情 锁 定 · 胜 利' : '弱 点 全 部 击 破') : this._gaveUp ? '你 认 输 了' : forced ? '剧 情 锁 定 · 失 败' : '你 的 集 中 力 耗 尽 了', 0, h / 2 - 76, w, 62, 'center');
      setFont(ui, 17, '#e8d8c5');
      drawWrapped(ui, win ? (this._duel.winText || '「……这一次，算你赢了。」') : (this._duel.loseText || '「连这点试探都撑不住，还想看穿我？」'), w / 2 - 250, h / 2 + 5, 500, 25, 3);
      setFont(ui, 14, '#ffdca0'); ui.drawText('点击任意处 / 按确定键，离开牌局', 0, h / 2 + 102, w, 24, 'center');
    }

    _paint() {
      const ui = this._ui, st = this._state, ctx = ui.context;
      ui.clear(); ui.fontFace = FONT();
      ui.outlineWidth = 3;
      if (st.status !== 'playing') { this._drawEnd(ui); return; }
      this._drawGauge(ui);
      this._drawTop(ui);
      this._drawSide(ui);
      this._drawMarks(ui);
      this._drawWeakPoints(ui);
      this._drawHand(ui);
      this._drawToast(ui);
      this._drawBreakBanner(ui);
    }

    _selectCard(i) {
      const st = this._state, c = cardOf(this._duel, st.hand[i]);
      if (!c) return;
      if (st.energy < c.cost) { this._say('能量不足。结束回合后会恢复。'); return; }
      if (c.pressure <= 0) {
        this._playCard(i);
        return;
      }
      if (st.revealed) { this._say('弱点已经暴露，先把它击破。'); return; }
      this._selected = this._selected === i ? -1 : i;
      this._say(this._selected === i ? '已选「' + c.name + '」：点击对方立绘来干扰。' : '取消选择。', 10000);
    }

    _playCard(i) {
      const st = this._state;
      const res = playCard(st, this._duel, i);
      if (!res.ok) { this._say(res.error); return; }
      this._selected = -1;
      if (res.revealedNow) { this._marks = []; this._say('「' + res.card.name + '」命中——动摇满了，弱点出现了！点击 X 或按 X 键击破。', 99999); }
      else {
        const bits = [];
        if (res.card.pressure) bits.push('动摇 +' + res.card.pressure);
        if (res.card.shield) bits.push('护盾 +' + res.card.shield);
        if (res.card.draw) bits.push('抽 ' + res.card.draw + ' 张');
        this._say('打出「' + res.card.name + '」' + (bits.length ? '：' + bits.join('、') : '') + '。', 100);
      }
      this._paint();
    }

    _beginBreak() {
      if (this._breaking > 0 || !this._state.revealed) return;
      this._breaking = 28;
      this._selected = -1;
      this._paint();
    }

    _finishBreak() {
      const res = breakWeakness(this._state, this._duel);
      this._breaking = 0;
      if (!res.ok) { this._paint(); return; }
      this._marks = [];
      if (res.ended) {
        this._applyResult(); this._exitLock = 18; this._toast = ''; this._toastFrames = 0; this._paint();
        return;
      }
      this._setPortrait(this._state.phase);
      this._say((res.forced ? '击破弱点，剧情结果已锁定！' : '击破了弱点！') + '第 ' + (this._state.phase + 1) + ' 幕展开：' + this._duel.phases[this._state.phase].label, 180);
      this._paint();
    }

    _endTurn() {
      const info = endTurn(this._state, this._duel, Math.random);
      if (!info) return;
      this._selected = -1;
      if (this._state.status !== 'playing') {
        this._applyResult(); this._exitLock = 18;
        this._say(this._state.status === 'won' ? '虽然集中力耗尽，但剧情结果已经锁定：你赢下了牌局。' : '对方的反驳击垮了你——集中力归零了。', 99999);
      } else {
        this._say('对方反驳：' + (info.absorbed ? '护盾挡下 ' + info.absorbed + '，' : '') + '受到 ' + info.damage + ' 点动摇。', 150);
      }
      this._paint();
    }

    _forfeit() {
      if (this._state.status !== 'playing') return;
      this._gaveUp = true;
      // 新查询语义：主动认输算「中途退出」，不算「失败」。
      this._state.status = 'aborted';
      this._state.gaveUp = true;
      this._applyResult(); this._exitLock = 16; this._selected = -1; this._toast = ''; this._toastFrames = 0;
      this._paint();
    }

    _exit() {
      this._applyResult();
      // 结果记录、结束监听和关闭场景交给宿主统一处理。
      if (this._host && typeof this._host.finish === 'function') { this._host.finish(GAME_ID, this._duel, this._state); return; }
      SceneManager.pop();
    }

    update() {
      super.update();
      if (!this.isActive() || SceneManager.isSceneChanging()) return;
      this._frames++;
      this._wantsPortraitUpdate();
      const st = this._state, tx = Math.round(TouchInput.x), ty = Math.round(TouchInput.y);

      if (st.status !== 'playing') {
        if (this._exitLock > 0) { this._exitLock--; return; }
        if (TouchInput.isTriggered() || Input.isTriggered('ok') || Input.isTriggered('cancel')) this._exit();
        return;
      }
      if (this._breaking > 0) {
        this._breaking--;
        if (this._breaking === 0) this._finishBreak();
        if (this._frames % 2 === 0) this._paint();
        return;
      }
      if (this._toastFrames > 0) {
        this._toastFrames--;
        if (this._toastFrames === 0) { this._toast = ''; this._paint(); }
      }
      if (st.revealed && this._frames % 18 === 0) this._paint();

      const hover = this._hitCard(tx, ty);
      if (hover !== this._hover) { this._hover = hover; this._paint(); }

      if (Input.isTriggered('cancel')) { if (st.revealed) this._beginBreak(); return; }
      if (!TouchInput.isTriggered()) return;

      // 顶部「认输 / 离开」
      const f = this._rects.forfeit;
      if (f && tx >= f.x && tx < f.x + f.w && ty >= f.y && ty < f.y + f.h) { this._forfeit(); return; }

      // 已暴露的弱点：点中圈里的 X（半径 48），或按 X 键
      if (this._weakAt(tx, ty)) { this._beginBreak(); return; }

      // 结束回合
      const e = this._rects.end;
      if (e && tx >= e.x && tx < e.x + e.w && ty >= e.y && ty < e.y + e.h) { this._endTurn(); return; }

      // 手牌
      const cardIndex = this._hitCard(tx, ty);
      if (cardIndex >= 0) { this._selectCard(cardIndex); return; }

      // 选了干扰牌后，点击对方立绘（中间大块区域，避开左侧 UI 和底部手牌）
      if (this._selected >= 0 && tx >= 308 && tx < W() - 8 && ty >= 92 && ty < H() - 172) {
        const idx = this._selected;
        const card = cardOf(this._duel, st.hand[idx]);
        if (!card) { this._selected = -1; this._paint(); return; }
        const res = playCard(st, this._duel, idx);
        if (!res.ok) { this._say(res.error); return; }
        this._selected = -1;
        this._marks.push({ x: tx / W() * 100, y: ty / H() * 100, text: '动摇 +' + card.pressure });
        if (this._marks.length > 6) this._marks.shift();
        if (res.revealedNow) { this._marks = []; this._say('干扰命中——动摇满了，弱点出现在她的立绘上！点击 X 或按 X 键击破。', 99999); }
        else this._say('干扰成功：动摇 +' + card.pressure + '。', 100);
        this._paint();
        return;
      }

      if (this._selected >= 0) { this._selected = -1; this._paint(); }
    }
  }

  // 只向宿主注册玩法；#小游戏 指令、结果记录、查询和等待继续由宿主 RpgStudio_Minigame 负责。
  const host = (typeof window !== 'undefined' && window.RpgStudioMiniGames) || null;
  if (host && typeof host.registerGame === 'function') {
    host.registerGame({
      id: GAME_ID, names: GAME_NAMES, plugin: PLUGIN_NAME, key: KEY,
      displayName: '小游戏·打牌', description: '打牌干扰，在立绘上标出弱点，按 X 或点 X 击破并换下一幕立绘。',
      actions: ACTIONS, slots: SLOTS, queries: QUERIES, params: PARAMS,
      makeScheme: raw => makeDuel(raw), computeQueries, paramsOf, resultOf, createDuelState, playCard, breakWeakness, endTurn,
      scene: Scene_Duel,
    });
  } else if (typeof console !== 'undefined') {
    console.warn('[rpgStudio] 小游戏·打牌 需要先加载宿主插件 RpgStudio_Minigame；请在插件市场重新启用或修复小游戏·打牌。');
  }
})();
