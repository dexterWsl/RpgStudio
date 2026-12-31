'use strict';
// #小游戏：开始/查询语法 ↔ 原生指令的编译器（支持多个玩法插件：21点、打牌）。
// 开始 → 357 Plugin Command（宿主 RpgStudio_Minigame 的 start，payload 里带 game/scheme/overrides）；
// 查询 → 条件脚本（RpgStudioMiniGames.query）；可用玩法、参数、查询从各玩法插件的公开声明里取。
const Host = require('./minigame-host.js');
const Blackjack = require('./minigame-blackjack.js');
const Duel = require('./minigame-duel.js');
const GAMES = [Blackjack, Duel].filter(game => game && typeof game.GAME_ID === 'string');
const HOST_PLUGIN = Host.ENTRY.name;

function moduleById(id) { return GAMES.find(game => game.GAME_ID === id) || null; }
function gameOfAlias(alias) {
  const s = String(alias || '').trim();
  for (const game of GAMES) {
    if (s === game.GAME_ID || (game.GAME_NAMES || []).includes(s)) return { id: game.GAME_ID, alias: game.GAME_NAMES[0], module: game };
  }
  return null;
}
const primaryNames = () => GAMES.map(game => game.GAME_NAMES[0]);
const availableNames = () => GAMES.flatMap(game => game.GAME_NAMES || [game.GAME_ID]).join(' / ');
const findQuery = (game, ref) => (game.QUERIES || []).find(q => q.id === ref || (q.names || []).includes(ref)) || null;
const availableQueries = game => (game.QUERIES || []).map(q => q.names[0]).join('、');
function splitArgs(text) {
  const out = []; const re = /(?:[^\s"'“”]+|"[^"]*"|'[^']*'|“[^”]*”)/g; let m;
  while ((m = re.exec(text))) out.push(m[0]);
  // 把 名字 = 值 中间的空格并回 token（常见手写：轮数 = 4）
  const merged = [];
  for (let i = 0; i < out.length; i++) {
    if (out[i] === '=' || out[i] === '＝') { if (merged.length && i + 1 < out.length) merged[merged.length - 1] += '=' + out[i + 1], i++; else merged.push(out[i]); }
    else if (i + 1 < out.length && (out[i + 1] === '=' || out[i + 1] === '＝') && i + 2 < out.length) { merged.push(out[i] + '=' + out[i + 2]); i += 2; }
    else merged.push(out[i]);
  }
  return merged;
}

// 开始：返回 {type:'gameplay', commands:[357...]}；不是 #小游戏 返回 null。
function parseStart(line, project) {
  const m = /^[#＃]\s*小游戏(?:\s+|$)([\s\S]*)$/.exec(String(line || '').trim());
  if (!m) return null;
  const toks = splitArgs(m[1].trim());
  if (!toks.length) throw new Error('小游戏写法示例 #小游戏 21点 方案名 / #小游戏 打牌 方案名');
  const aliasRaw = toks.shift();
  const g = gameOfAlias(aliasRaw);
  if (!g) throw new Error('没有叫「' + aliasRaw + '」的小游戏玩法；目前可用：' + availableNames() + '（写法示例 #小游戏 21点 方案名）');
  const game = g.module, rules = game.rules || {};
  let schemeRef = '';
  if (toks.length && !/[=＝]/.test(toks[0])) schemeRef = toks.shift().replace(/^["'“”]|["'“”]$/g, '');
  const schemes = game.list(project.sys());
  const hasSchemes = schemes.length > 0;
  const raw = game.schemeOf(project.sys(), schemeRef);
  if (!raw) {
    if (schemeRef && findQuery(game, schemeRef)) throw new Error('「' + schemeRef + '」是查询名，不能当方案名；查询请写 #如果 小游戏 ' + g.alias + ' ' + schemeRef);
    throw new Error('找不到小游戏方案「' + (schemeRef || '默认') + '」；' + (hasSchemes ? '可用方案：' + schemes.map(s => s.name).join('、') : '还没有方案，请先在插件市场的「小游戏·' + g.alias + '」里新建并保存。'));
  }
  let overrides = {};
  if (toks.length) {
    if (typeof rules.parseOverrides !== 'function' || typeof rules.validateRules !== 'function') throw new Error('小游戏「' + g.alias + '」暂不支持参数覆盖；请直接在方案里修改。');
    try { overrides = rules.parseOverrides(toks); }
    catch (error) { throw new Error('小游戏参数：' + error.message); }
    const merged = { ...raw.rules, ...overrides };
    try { rules.validateRules(merged); } catch (error) { throw new Error('小游戏参数：' + error.message); }
  }
  const payload = { game: game.GAME_ID, scheme: raw.name };
  if (Object.keys(overrides).length) payload.overrides = overrides;
  return { type: 'gameplay', commands: [{ code: 357, indent: 0, parameters: [HOST_PLUGIN, 'start', '开始小游戏', payload] }] };
}

// 条件原子：小游戏 <玩法> <查询> [比较符 值]；返回 [12, JS 条件]；不是此写法返回 null。
const OPS = [
  ['大于等于', '>='], ['不小于', '>='], ['小于等于', '<='], ['不大于', '<='], ['不等于', '!='], ['等于', '=='],
  ['>=', '>='], ['<=', '<='], ['!=', '!='], ['==', '=='], ['=', '=='], ['>', '>'], ['<', '<'],
];
function condition(text) {
  const rawText = String(text == null ? '' : text).trim();
  if (!/^小游戏(?:\s|$)/.test(rawText)) return null;
  const m = /^小游戏\s+(\S+)\s+(.+)$/.exec(rawText);
  if (!m) throw new Error('小游戏查询写法示例：小游戏 21点 胜利、小游戏 21点 筹码 >= 18、小游戏 打牌 弱点击破');
  const g = gameOfAlias(m[1]);
  if (!g) throw new Error('没有叫「' + m[1] + '」的小游戏玩法；目前可用：' + availableNames());
  const game = g.module;
  const rest = m[2].trim();
  let op = '', val = null, qText = rest;
  for (const [word, sym] of OPS) {
    const at = rest.lastIndexOf(word);
    if (at <= 0) continue;
    const tail = rest.slice(at + word.length).trim();
    if (!/^-?\d+$/.test(tail)) continue;
    op = sym; val = Number(tail); qText = rest.slice(0, at).trim(); break;
  }
  const q = findQuery(game, qText);
  if (!q) throw new Error('小游戏「' + g.alias + '」没有叫「' + qText + '」的查询；可用：' + availableQueries(game));
  if (q.type === 'bool') {
    if (op) throw new Error('「' + q.names[0] + '」是是非查询，直接写「小游戏 ' + g.alias + ' ' + q.names[0] + '」即可');
    return [12, 'RpgStudioMiniGames.query(' + JSON.stringify(g.id) + ',' + JSON.stringify(q.id) + ')'];
  }
  if (!op) throw new Error('「' + q.names[0] + '」是数值查询，请写比较：小游戏 ' + g.alias + ' ' + q.names[0] + ' >= 18');
  return [12, 'RpgStudioMiniGames.query(' + JSON.stringify(g.id) + ',' + JSON.stringify(q.id) + ') ' + op + ' ' + val];
}

// 给 commands.js 的 parseCondScript 用：把生成的 JS 条件原子识别回查询。
function parseQueryScript(expr) {
  const raw = String(expr == null ? '' : expr).trim();
  if (!/^RpgStudioMiniGames\.query\(/.test(raw)) return null;
  const m = /^RpgStudioMiniGames\.query\(\s*(['"])([A-Za-z0-9_-]+)\1\s*,\s*(['"])([A-Za-z0-9_-]+)\3\s*\)\s*(?:(>=|<=|===|!==|==|!=|>|<)\s*(-?\d+))?$/.exec(raw);
  if (!m) return null;
  const game = moduleById(m[2]);
  if (!game) return null;
  const q = findQuery(game, m[4]); if (!q) return null;
  const opMap = { '>=': '>=', '<=': '<=', '===': '=', '==': '=', '!==': '!=', '!=': '!=', '>': '>', '<': '<' };
  const tail = m[5] ? ' ' + (opMap[m[5]] || m[5]) + ' ' + m[6] : '';
  const text = '小游戏 ' + game.GAME_NAMES[0] + ' ' + q.names[0] + tail;
  return { kind: 'mini', text, display: text };
}

function commandLine(c) {
  if (!c || c.code !== 357) return '';
  const p = c.parameters || [];
  if (p[0] !== HOST_PLUGIN || p[1] !== 'start') return '';
  const a = p[3] && typeof p[3] === 'object' ? p[3] : {};
  const game = moduleById(a.game) || (GAMES.length === 1 ? GAMES[0] : null);
  if (!game) return '';
  let out = '#小游戏 ' + game.GAME_NAMES[0];
  if (a.scheme) out += ' ' + a.scheme;
  const overrides = a.overrides || {};
  if (typeof game.rules.overridesToText === 'function') {
    const extra = game.rules.overridesToText(overrides);
    if (extra.length) out += ' ' + extra.join(' ');
  }
  return out;
}
function describeCommand(c) { return commandLine(c); }

module.exports = { parseStart, condition, parseQueryScript, commandLine, describeCommand, gameOfAlias, games: GAMES };
