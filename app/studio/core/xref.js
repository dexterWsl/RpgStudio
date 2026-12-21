'use strict';
// 交叉引用：每个开关 / 变量 / 公共事件 / 物品 / 图片 / 地图在哪里被用到
//   扫描：所有地图的所有事件页（出现条件 + 指令）、公共事件（触发开关 + 指令）、敌群事件页
//   每条引用：{ kind, id, use: 'check'|'set'|'call'|'show'|'go'|'script', at: 位置, line, text }
//   位置 at：{ type:'map', map, ev, page } | { type:'ce', ce } | { type:'troop', troop, page }
// 另外顺便做全文搜索（台词、选项、事件名、公共事件名、开关/变量名）

const { posix } = require('path');
const impact = require('./impact.js');
const { termsOf: pageTerms } = require('./page-conditions.js');
const choicecond = require('./choicecond.js');
const { parseCmd: parseStageCmd } = require('./stage.js');
const { questsOf, readQuestInstruction } = require('./quests.js');
const { clockVariables } = require('./world-time.js');
const catalog = ['item', 'weapon', 'armor'];
const { readShop } = require('./shop.js');
const { sheets: diagonalSheets } = require('./directions.js');
const actorLooks = require('./actor-looks.js');
const { rulesOf, describePassive } = require('./variable-rules.js');
const layered = require('./layered-portrait.js');
const Games = require('./games.js');

const SCRIPT_REFS = [
  [/\$gameSwitches\.(?:setValue|value)\(\s*(\d+)\s*[,)]/g, 'switch'],
  [/\$gameVariables\.(?:setValue|value)\(\s*(\d+)\s*[,)]/g, 'var'],
  [/\$gameTemp\.reserveCommonEvent\(\s*(\d+)\s*\)/g, 'ce'],
];

const STR_KINDS = new Set(['picture', 'sprite', 'face']);
function sheetKey(kind, name) {
  const normalized = posix.normalize(name.replace(/\\/g, '/'));
  return kind + ':' + (process.platform === 'win32' ? normalized.toLowerCase() : normalized);
}

function createXref(project, describer) {
  const P = project;

  function each(fn) {
    for (const m of P.mapList()) {
      let data;
      try { data = P.map(m.id); } catch { continue; }
      if (!data) continue;
      for (const e of data.events || []) {
        if (!e) continue;
        (e.pages || []).forEach((pg, pi) => fn({ type: 'map', map: m.id, ev: e.id, page: pi }, pg.list || [], pg.conditions, e));
      }
    }
    for (const c of P.read('CommonEvents.json') || []) if (c) fn({ type: 'ce', ce: c.id }, c.list || [], null, c);
    for (const t of P.read('Troops.json') || []) if (t) (t.pages || []).forEach((pg, pi) => fn({ type: 'troop', troop: t.id, page: pi }, pg.list || [], pg.conditions, t));
  }

  function build() {
    const refs = [];
    const system = P.read('System.json');
    const quests = questsOf(system);
    const questByVariable = new Map(quests.map(q => [q.variable, q.id]));
    const add = (kind, id, use, at, line, text, rule) => { if (STR_KINDS.has(kind) ? !!id : Number(id) > 0) refs.push({ kind, id: STR_KINDS.has(kind) ? String(id) : Number(id), use, at, line, text, ...(rule ? { rule } : {}) }); };
    each((at, list, cond, owner) => {
      function preview(start = 0, stop = list.length, indent = 0) {
        const lines = [];
        for (let i = start; i < stop && lines.length < 2; i++) {
          const cmd = list[i];
          if (cmd && cmd.indent === indent && ![0, 101, 108, 408, 411, 412, 404, 655].includes(cmd.code)) lines.push(describer.describe(cmd).slice(0, 90));
        }
        return lines;
      }
      function addRule(type, line, text, groups, details = {}) {
        const rule = { type, groups, ...details };
        for (const { kind, id } of impact.targets(groups)) {
          add(kind, id, 'check', at, line, text, rule);
          const quest = kind === 'var' && questByVariable.get(id);
          if (quest) add('quest', quest, 'check', at, line, text);
        }
      }
      function moveRoute(route, line) {
        for (const step of route?.list || []) {
          const arg = step?.parameters?.[0];
          if (step?.code === 27 || step?.code === 28) add('switch', arg, 'set', at, line, `移动路线 · 开关 ${step.code === 27 ? '开' : '关'}`);
          if (step?.code === 41 && arg) add('sprite', arg + '#' + (Number(step.parameters[1]) || 0), 'set', at, line, '移动路线 · 更改图像');
          if (step?.code === 45) scan(String(arg || ''), at, line, 'script');
        }
      }
      // 出现条件
      if (at.type === 'map') {
        const terms = pageTerms(cond);
        if (terms.some(t => t.kind === 'switch' || t.kind === 'var')) {
          const pg = owner.pages[at.page];
          addRule('page', -1, '出现条件 · ' + describer.pageConditions(cond).join(' 且 '), impact.pageTest(cond), { trigger: pg.trigger, preview: preview() });
        }
        for (const t of terms) if (t.kind === 'item' || t.kind === 'actor') add(t.kind, t.id, 'check', at, -1, '出现条件');
      }
      if (at.type === 'troop' && cond?.switchValid) {
        const groups = [[impact.switchTest(cond.switchId)]];
        if (cond.turnEnding || cond.turnValid || cond.enemyValid || cond.actorValid) groups[0].push(impact.unknownTest);
        addRule('battle', -1, '敌群事件页条件 · ' + P.label('switch', cond.switchId) + ' 为开', groups, { preview: preview() });
      }
      // 事件图像（行走图）
      if (at.type === 'map') {
        const pg = (owner.pages || [])[at.page];
        if (pg?.moveType === 3) moveRoute(pg.moveRoute, -1);
        const im = pg && pg.image;
        if (im && im.characterName) add('sprite', im.characterName + '#' + (im.characterIndex || 0), 'show', at, -1, '事件图像');
      }
      if (at.type === 'ce' && owner.trigger > 0) addRule('common', -1, '触发开关（' + (owner.trigger === 1 ? '自动执行' : '并行处理') + '）', [[impact.switchTest(owner.switchId)]], { trigger: owner.trigger, preview: preview() });
      list.forEach((c, i) => {
        if (!c) return;
        const p = c.parameters || [];
        const t = () => describer.describe(c);
        const readVars = (...ids) => { for (const id of new Set(ids)) add('var', id, 'check', at, i, t()); };
        switch (c.code) {
          case 111: {
            const groups = impact.commandTest(p, describer);
            if (groups) {
              let end = i + 1, otherwise = -1;
              while (end < list.length && list[end]?.indent >= c.indent) {
                if (list[end].indent === c.indent && list[end].code === 412) break;
                if (list[end].indent === c.indent && list[end].code === 411) otherwise = end;
                end++;
              }
              addRule('branch', i, t(), groups, { preview: preview(i + 1, otherwise < 0 ? end : otherwise, c.indent + 1), alternative: otherwise < 0 ? null : preview(otherwise + 1, end, c.indent + 1) });
            } else if (p[0] === 4) add('actor', p[1], 'check', at, i, t());
            else if (p[0] === 7) add('gold', 1, 'check', at, i, t());
            else if ([8, 9, 10].includes(p[0])) add(catalog[p[0] - 8], p[1], 'check', at, i, t());
            else if (p[0] === 12) scan(String(p[1] || ''), at, i, 'script');
            break;
          }
          case 121: case 122: {
            const kind = c.code === 121 ? 'switch' : 'var', text = t();
            const end = Math.min(Number(p[1]), P.count(kind));
            for (let k = Math.max(1, Number(p[0])); k <= end; k++) add(kind, k, 'set', at, i, text);
            if (c.code === 121) break;
            if (p[3] === 1) add('var', p[4], 'check', at, i, t());
            if (p[3] === 4) scan(String(p[4] || ''), at, i, 'script');
            break;
          }
          case 103: case 104: add('var', p[0], 'set', at, i, t()); break;
          case 285: add('var', p[0], 'set', at, i, t()); if (p[2] === 1) readVars(p[3], p[4]); break;
          case 117: add('ce', p[0], 'call', at, i, t()); break;
          case 125: add('gold', 1, 'set', at, i, t()); if (p[1] === 1) readVars(p[2]); break;
          case 126: case 127: case 128:
            add(catalog[c.code - 126], p[0], 'set', at, i, t());
            if (p[2] === 1) readVars(p[3]);
            break;
          case 129: add('actor', p[0], 'set', at, i, t()); break;
          case 201: if (p[0] === 0) add('map', p[1], 'go', at, i, t()); else readVars(p[1], p[2], p[3]); break;
          case 202: if (p[1] === 1) readVars(p[2], p[3], p[4]); break;
          case 203: if (p[1] === 1) readVars(p[2], p[3]); break;
          case 205: moveRoute(p[1], i); break;
          case 231: case 232:
            if (c.code === 231) {
              const portrait = layered.readPicture(p[1]);
              if (portrait) add('actor', portrait.actor, 'show', at, i, t());
              else add('picture', p[1], 'show', at, i, t());
            }
            if (p[3] === 1) readVars(p[4], p[5]);
            break;
          case 301: if (p[0] === 1) readVars(p[1]); break;
          case 302: case 605:
            if (catalog[p[0]]) add(catalog[p[0]], p[1], 'show', at, i, '商店商品');
            break;
          case 314: case 315: case 318:
            if (p[0] === 1) readVars(p[1]);
            else add(p[1] ? 'actor' : 'party', p[1] || 1, 'set', at, i, t());
            if (c.code === 315 && p[3] === 1) readVars(p[4]);
            if (c.code === 318) add('skill', p[3], 'set', at, i, t());
            break;
          case 355: case 655: {
            const shop = readShop(c);
            if (!shop) { scan(String(p[0] || ''), at, i, 'script'); break; }
            for (const row of shop.goods) {
              if (catalog[row.kind]) add(catalog[row.kind], row.id, 'show', at, i, '商店商品');
              if (row.currency) add('var', row.currency, row.price == null ? 'read' : 'set', at, i, row.price == null ? '商店金币定价' : '商店代币结算');
              if (row.conditions) addRule('shop', i, '商品购买条件', row.conditions.map(group => group.map(p => impact.commandTest(p, describer)[0][0])));
            }
            break;
          }
          case 322:
            if (p[1]) add('sprite', p[1] + '#' + (p[2] || 0), 'set', at, i, '更改角色图像');
            if (p[3]) add('face', p[3] + '#' + (p[4] || 0), 'set', at, i, '更改角色图像');
            break;
          case 323: if (p[1]) add('sprite', p[1] + '#' + (p[2] || 0), 'set', at, i, '更改载具图像'); break;
          case 356: case 357: {
            const action = readQuestInstruction(c);
            if (action) {
              const quest = quests.find(q => q.id === action.id);
              add('quest', action.id, 'set', at, i, action.action + (action.step ? ' · 第 ' + action.step + ' 步' : ''));
              if (quest) add('var', quest.variable, 'set', at, i, '任务 · ' + quest.name);
              break;
            }
            const stage = parseStageCmd(c);
            if (stage?.cmd === 'as' && stage.args?.sheet) add('sprite', stage.args.sheet + '#' + (Number(stage.args.index) || 0), 'set', at, i, '场景 · 扮演');
            if (stage?.cmd === 'look') {
              const aid = Number(stage.args?.actor) || 0;
              if (aid) add('actor', aid, 'set', at, i, `换装：${stage.args.look || '默认'}`);
              if (stage.args?.sheet) add('sprite', stage.args.sheet + '#' + (Number(stage.args.index) || 0), 'set', at, i, `换装：${stage.args.look || '默认'}`);
              if (stage.args?.face) add('face', stage.args.face + '#' + (Number(stage.args.faceIndex) || 0), 'set', at, i, `换装：${stage.args.look || '默认'}`);
            }
            break;
          }
          case 101: if (p[0]) add('face', p[0] + '#' + (p[1] || 0), 'say', at, i, t()); if (p[4]) for (const m of String(p[4]).matchAll(/\\N\[(\d+)\]/gi)) add('actor', m[1], 'say', at, i, t()); break;
          case 102:
            for (const label of p[0] || []) {
              const { text, disable, hide } = choicecond.split(label);
              for (const [type, src] of [['choiceLock', disable], ['choiceHide', hide]]) {
                if (src) addRule(type, i, '选项「' + P.expandN(text.trim()) + '」 · ' + choicecond.describe(src, (kind, id) => P.name(kind, id)), impact.choiceTest(src));
              }
            }
            break;
          case 401: case 405:
            for (const m of String(p[0] || '').matchAll(/\\V\[(\d+)\]/gi)) add('var', m[1], 'say', at, i, t());
            break;
        }
      });
    });
    for (const quest of quests) {
      const at = { type: 'quest', quest: quest.id };
      if (quest.reward) add('ce', quest.reward, 'call', at, -1, '任务完成奖励');
      if (quest.acceptSwitch) add('switch', quest.acceptSwitch, 'check', at, -1, '任务接取条件');
      if (quest.finishSwitch) add('switch', quest.finishSwitch, 'check', at, -1, '任务完成条件');
    }
    for (const id of clockVariables(system)) add('var', id, 'set', { type: 'world-time' }, -1, '世界时间同步');
    const variableRules = rulesOf(system);
    for (const [key, passive] of Object.entries(variableRules.passive)) {
      const id = Number(key);
      if (passive && P.has('var', id)) add('var', id, 'set', { type: 'var-rule', rule: 'passive', id }, -1, describePassive(passive));
    }
    for (const [key, group] of Object.entries(variableRules.groups)) {
      const id = Number(key);
      if (!group?.terms?.length || !P.has('switch', id)) continue;
      const at = { type: 'var-rule', rule: 'group', id };
      const tests = group.terms.map(t => [1, t.id, 0, t.value, t.op]);
      const terms = tests.map(t => impact.commandTest(t, describer)[0][0]);
      const rule = { type: 'booleanGroup', groups: group.mode === 'any' ? terms.map(t => [t]) : [terms] };
      const text = tests.map(describer.condText).join(group.mode === 'any' ? ' 或者 ' : ' 并且 ');
      add('switch', id, 'set', at, -1, '条件决定布尔结果 · ' + text);
      for (const target of impact.targets(rule.groups)) add('var', target.id, 'check', at, -1, text, rule);
    }
    for (const [name, pose] of Object.entries(diagonalSheets(system))) {
      add('sprite', name + '#0', 'show', { type: 'system' }, -1, '绑定斜向站姿「' + pose + '」');
      add('sprite', pose + '#0', 'show', { type: 'system' }, -1, '「' + name + '」的斜向站姿');
    }
    // 数据库角色的行走图 / 头像及关联造型
    const lookMap = actorLooks.all(system);
    for (const a of project.read('Actors.json') || []) {
      if (!a) continue;
      const at = { type: 'actor', actor: a.id };
      if (a.characterName) add('sprite', a.characterName + '#' + (a.characterIndex || 0), 'actor', at, -1, '角色的行走图');
      if (a.faceName) add('face', a.faceName + '#' + (a.faceIndex || 0), 'actor', at, -1, '角色的头像');
      for (const look of lookMap[String(a.id)] || []) {
        if (look.characterName) add('sprite', look.characterName + '#' + (look.characterIndex || 0), 'actor', at, -1, `角色关联小人「${look.name}」`);
        if (look.faceName) add('face', look.faceName + '#' + (look.faceIndex || 0), 'actor', at, -1, `角色造型「${look.name}」头像`);
      }
    }
    for (const [key, label] of [['boat', '小船'], ['ship', '大船'], ['airship', '飞艇']]) {
      const vehicle = system?.[key];
      if (vehicle?.characterName) add('sprite', vehicle.characterName + '#' + (vehicle.characterIndex || 0), 'show', { type: 'system' }, -1, label + '的图像');
    }
    function scan(code, at, i, use) {
      for (const [re, kind] of SCRIPT_REFS) for (const m of code.matchAll(re)) add(kind, m[1], kind === 'ce' ? 'call' : use, at, i, '脚本：' + code.replace(/\s+/g, ' ').slice(0, 60));
      // 纸娃娃 NPC 的互动攻击以及写成字面量的行走图切换。
      for (const m of code.matchAll(/\.(setImage|setCharacterImage)\(\s*("(?:[^"\\]|\\.)*")\s*,\s*(\d+)\s*\)/g)) {
        let name;
        try { name = JSON.parse(m[2]); } catch { continue; }
        if (name) add('sprite', name + '#' + m[3], 'script', at, i, '脚本 · 切换行走图');
      }
    }
    // 按 kind:id 分组
    const by = new Map(), bySheet = new Map();
    for (const r of refs) {
      const k = r.kind + ':' + r.id;
      if (!by.has(k)) by.set(k, []);
      by.get(k).push(r);
      if (r.kind === 'sprite' || r.kind === 'face') {
        const key = sheetKey(r.kind, r.id.slice(0, r.id.lastIndexOf('#')));
        if (!bySheet.has(key)) bySheet.set(key, []);
        bySheet.get(key).push(r);
      }
    }
    return { refs, by, bySheet };
  }

  const index = () => P.memoize('xref', build);

  function of(kind, id) {
    const key = kind + ':' + (STR_KINDS.has(kind) ? String(id) : Number(id));
    return (index().by.get(key) || []).slice();
  }
  function sheetRefs(sub, name) {
    return (index().bySheet.get(sheetKey(sub === 'faces' ? 'face' : 'sprite', name)) || []).slice();
  }
  // 一类东西的使用次数：{ id → { check, set, call, ... , total } }
  function counts(kind) {
    const out = {};
    for (const [k, list] of index().by) {
      if (!k.startsWith(kind + ':')) continue;
      const id = k.slice(kind.length + 1);
      const o = out[id] = { total: list.length };
      for (const r of list) o[r.use] = (o[r.use] || 0) + 1;
    }
    return out;
  }

  // 全文搜索
  function gameEntrances(query, limit) {
    const normalize = text => text.normalize('NFKC').toLowerCase().replace(/\s+/g, '');
    const needle = normalize(query);
    const definitions = new Map(Games.games(P.read('System.json')).filter(g =>
      [g.name, g.kind].some(label => normalize('#游戏 ' + label).includes(needle))
    ).map(g => [g.id, g]));
    if (!definitions.size) return [];

    const common = P.read('CommonEvents.json') || [];
    const calls = new Map(), parents = new Map(), pending = [];
    function remember(ce, id) {
      if (!calls.has(ce)) calls.set(ce, new Set());
      if (calls.get(ce).has(id)) return;
      calls.get(ce).add(id);
      pending.push([ce,id]);
    }
    function launched(c) {
      const m = Games.read(c);
      return m && m[2] !== 'failEnd' && definitions.get(Number(m[1]));
    }
    for (const ce of common) if (ce) for (const c of ce.list || []) {
      const game = launched(c);
      if (game) remember(ce.id, game.id);
      if (c?.code === 117) {
        const target = c.parameters[0];
        if (!parents.has(target)) parents.set(target,new Set());
        parents.get(target).add(ce.id);
      }
    }
    for (let i=0; i<pending.length; i++) {
      const [ce,id]=pending[i];
      for (const parent of parents.get(ce)||[]) remember(parent,id);
    }
    const hits=[];
    function inspect(at, list, owner) {
      for (const [line,c] of list.entries()) {
        const game=launched(c), ce=c?.code===117 ? c.parameters[0] : 0;
        for (const id of game ? [game.id] : calls.get(ce)||[]) {
          if(hits.length>=limit) return;
          const g=definitions.get(id);
          hits.push({type:'game-entry',at,line,text:'#游戏 '+g.name,kind:g.kind,
            ...(at.type==='map'?{x:owner.x,y:owner.y}:{}),via:ce ? common[ce]?.name || '公共事件 '+ce : ''});
        }
      }
    }
    each((at,list,cond,owner)=>{if(at.type!=='troop' && hits.length<limit)inspect(at,list,owner);});
    return hits;
  }
  function search(q, limit = 200) {
    const want = String(q || '').trim().toLowerCase();
    if (!want) return [];
    const hits = gameEntrances(want,limit);
    const push = h => { if (hits.length < limit) hits.push(h); };
    const match = s => String(s || '').toLowerCase().includes(want);
    for (const kind of ['switch', 'var']) for (const r of P.rows(kind)) if (r.name && match(r.name)) push({ type: kind, id: r.id, text: r.name });
    for (const r of P.rows('ce')) if (match(r.name)) push({ type: 'ce-name', at: { type: 'ce', ce: r.id }, text: r.name });
    for (const m of P.mapList()) if (match(m.name)) push({ type: 'map-name', at: { type: 'map', map: m.id }, text: m.name });
    each((at, list, cond, owner) => {
      if (hits.length >= limit) return;
      if (at.type === 'map' && at.page === 0 && match(owner.name)) push({ type: 'event-name', at, text: owner.name });
      let speaker = '';
      list.forEach((c, i) => {
        if (!c) return;
        const p = c.parameters || [];
        if (c.code === 101) speaker = P.expandN(p[4] || '');
        if (c.code === 401 || c.code === 405) { const s = P.expandN(p[0]); if (match(s) || (speaker && match(speaker) && c.code === 401 && list[i - 1] && list[i - 1].code === 101)) push({ type: 'line', at, line: i, speaker, text: s }); }
        else if (c.code === 102) { const s = (p[0] || []).join(' / '); if (match(s)) push({ type: 'choice', at, line: i, text: s }); }
        else if ((c.code === 108 || c.code === 408 || c.code === 355 || c.code === 655) && match(p[0])) push({ type: c.code < 300 ? 'comment' : 'script', at, line: i, text: String(p[0]).slice(0, 80) });
        else if (c.code === 357 && match(JSON.stringify(p))) push({ type: 'plugin', at, line: i, text: describer.describe(c) });
      });
    });
    return hits;
  }

  // 没人用的、只写不读的、只读不写的开关 / 变量（剧情排查用）
  function audit(kind) {
    const names = P.rows(kind);
    const c = counts(kind);
    const out = { unusedNamed: [], neverSet: [], neverChecked: [], unnamedUsed: [] };
    const all = new Set([...names.map(r => String(r.id)), ...Object.keys(c)]);
    for (const id of all) {
      const nm = P.name(kind, id);
      const u = c[id] || {};
      if (nm && !u.total) out.unusedNamed.push(Number(id));
      if (u.total && !nm) out.unnamedUsed.push(Number(id));
      if (u.check && !u.set && !u.script) out.neverSet.push(Number(id));
      if (u.set && !u.check && !u.script) out.neverChecked.push(Number(id));
    }
    for (const k of Object.keys(out)) out[k].sort((a, b) => a - b);
    return out;
  }

  return { index, of, sheetRefs, counts, search, audit, each };
}

module.exports = { createXref };
