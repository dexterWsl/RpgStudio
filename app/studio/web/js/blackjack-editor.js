'use strict';
function blackjackDrawCondition(hook, card, round = '') {
  const who = hook === 'enemyDraw' ? '对手' : '主角';
  return '#如果 ' + (round ? '小游戏 21点 当前轮次 = ' + round + ' 并且 ' : '') + '小游戏 21点 ' + who + '手牌数 = ' + card;
}
// 共享库与方案分开编辑。所有引用都使用稳定 ID，改名不会改变触发顺序。
function blackjackEditor(S, D, scheme, render, main, stageEditor) {
  const byId = (rows, id) => rows.find(r => r.id === id);
  const views = { schemes: '对局方案', skills: '技能库', effects: '效果库' };
  const panes = { rules: '方案与规则', layout: '画面与按钮', loadout: '双方技能', weak: '弱点击破', scripts: '事件与台词', advanced: '轮次与判定' };
  const tabs = (key, names) => `<div class="bj-tabs bj-${key}">${Object.entries(names).map(([id, name]) =>
    `<button class="${S[key] === id ? 'on' : ''}" data-act="bj-tab" data-key="${key}" data-id="${id}">${name}${key === 'view' ? ' <small>' + (id === 'schemes' ? S.schemes : S.library[id]).length + '</small>' : ''}</button>`).join('')}</div>`;
  const idOf = (rows, prefix) => {
    let n = 1;
    while (byId(rows, prefix + n)) n++;
    return prefix + n;
  };
  function insert(rows, data, prefix) {
    const entry = JSON.parse(JSON.stringify(data));
    entry.id = idOf(rows, prefix);
    for (let n = 2; rows.some(x => x.name === entry.name); n++) entry.name = data.name.slice(0, 24) + '·' + n;
    rows.push(entry);
    return entry.id;
  }
  const option = (value, name, current) => `<option value="${esc(value)}" ${value === current ? 'selected' : ''}>${esc(name)}</option>`;
  const pick = (path, value, choices, attrs = '') => `<select data-path="${path}" data-rerender="1" ${attrs}>${choices.map(([v, name]) => option(v, name, value)).join('')}</select>`;
  const number = (path, value, min, max) => `<input type="number" data-kind="number" data-path="${path}" value="${Number(value)}" min="${min}" max="${max}">`;
  const field = (label, input) => `<label class="cd-field"><span>${label}</span>${input}</label>`;
  const jump = (view, id, label) => `<button class="cd-mini" data-act="bj-open" data-key="${view}" data-id="${esc(id || '')}">${label}</button>`;
  function describe(e) {
    if (!e) return '缺少效果';
    if (e.kind === 'scry') return '查看牌顶 ' + e.count + ' 张' + (e.reorder ? '、重排' : '') + (e.swap ? '、主角可换手牌' : '');
    if (e.kind === 'silence') return '对方沉默 ' + e.value + (e.unit === 'turn' ? ' 回合' : ' 轮');
    if (e.kind === 'forceDraw') return '对方接下来 ' + e.count + ' 次抽牌 ' + (e.op === 'exact' ? '=' : '≥') + ' ' + e.value + ' 点';
    return '对方之后 ' + e.rounds + ' 轮最大牌 −' + e.amount;
  }
  const summary = skill => (skill?.effectIds || []).map(id => describe(byId(S.library.effects, id))).join(' · ');
  function scriptsOf(d) {
    return [...Object.values(d.scripts || {}), ...d.screens.flatMap(screen =>
      [screen.enter, ...screen.buttons.filter(b => b.bind.type === 'script').map(b => b.bind)])].filter(s => s?.text);
  }
  // 库条目用 ID 装配。编辑器中的指令使用可读名称，改名时只替换技能指令中的引用。
  function visitSkills(text, visit) {
    return text.split('\n').map(line => !/^\s*[#＃]\s*(?:发动|获得)?技能/.test(line) ? line :
      line.replace(/([#＃]\s*(?:发动|获得)?技能[\s:：]+)(.*?)(?=\s*[#＃]\s*(?:发动|获得)?技能|\s*$)/g, (all, prefix, name) =>
        prefix + (visit(name) ?? name))).join('\n');
  }
  function refers(text, name) {
    let found = false;
    visitSkills(text, n => { if (n === name) found = true; });
    return found;
  }
  const isAddressable = (key, name) => key === 'skills' || !S.library.skills.some(s => s.name === name);
  function uses(key, id) {
    const row = byId(S.library[key], id);
    const hits = key === 'skills' ? [] : S.library.skills.filter(s => s.effectIds.includes(id));
    return hits.concat(S.schemes.filter(s => (key === 'skills' &&
      (s.loadout.some(c => c.skillId === id) || s.weak?.breakSkillIds?.includes(id))) ||
      (isAddressable(key, row.name) && scriptsOf(s).some(script => refers(script.text, row.name)))));
  }
  function renameRefs(el, key, previous, next) {
    if (!el.bjLinks) {
      const scripts = isAddressable(key, previous) ? S.schemes.flatMap(scriptsOf) : [];
      el.bjLinks = scripts.filter(s => refers(s.text, previous)).map(s => ({ s, original: s.text, previous }));
    }
    for (const { s, original, previous } of el.bjLinks) {
      s.text = visitSkills(original, n => n === previous ? next : n);
    }
  }
  function conflicts(d, text) {
    return d.loadout.map((c, i) => {
      const card = byId(S.library.skills, c.skillId);
      if (!card || !c.enabled || c.owner !== 'player' || !refers(text, card.name)) return '';
      return `<p class="bj-notice">「${esc(card.name)}」也会在${c.when === 'turnStart' ? '主角行动前' : '每轮开始时'}自动发动。 <button class="cd-mini" data-act="bj-disable" data-i="${i}">停用这张常驻技能</button></p>`;
    }).join('');
  }
  function effectFields(e, path) {
    const num = (key, label, min, max) => field(label, number(path + key, e[key], min, max));
    const bool = (key, label) => field(label, pick(path + key, e[key] ? '是' : '否', [['是', '允许'], ['否', '不允许']], 'data-kind="bool"'));
    const type = field('效果类型', pick(path + 'kind', e.kind, Object.entries(D.types).map(([k, t]) => [k, t.name])));
    let attrs;
    if (e.kind === 'scry') attrs = num('count', '查看张数', 1, 5) + bool('reorder', '重排牌序') + bool('swap', '主角用手牌替换');
    if (e.kind === 'silence') attrs = num('value', '持续时长', 1, 9) + field('计时单位', pick(path + 'unit', e.unit, [['turn', '行动回合'], ['round', '整轮']]));
    if (e.kind === 'forceDraw') attrs = field('点数条件', pick(path + 'op', e.op, [['exact', '等于'], ['atLeast', '不小于']])) + num('value', '点数', 2, 11) + num('count', '抽牌次数', 1, 9);
    if (e.kind === 'maxDebuff') attrs = num('amount', '上限减少点数', 1, 9) + num('rounds', '持续轮数', 1, 10);
    return `<div class="cd-grid">${type}${attrs}</div><p class="fnote">${e.kind === 'scry' ? '主角可打开牌堆操作。对手会根据看见的牌决定要牌或停牌。允许重排时，可在方案的「双方技能」中设置对手能重排哪一方的牌。' : '减益作用于对方。沉默会拦截尚未发动的技能，强制抽牌不消耗牌堆，压低上限从下一轮开始。'}</p>`;
  }
  function references(mode, list, base) {
    const isEffect = mode === 'effect', key = isEffect ? 'effects' : 'skills', rows = S.library[key];
    const title = isEffect ? '效果' : '技能';
    const parts = list.map((ref, i) => {
      const id = mode === 'card' ? ref.skillId : ref;
      const entry = byId(rows, id), path = base + '.' + i;
      const opts = rows.map(r => [r.id, r.name]);
      if (!entry) opts.unshift([id, '请选择' + title]);
      const selection = pick(path + (mode === 'card' ? '.skillId' : ''), id, opts);
      const canSort = mode === 'card' && ref.owner === 'enemy' && entry?.effectIds.some(key => {
        const effect = byId(S.library.effects, key);
        return effect?.kind === 'scry' && effect.reorder !== false;
      });
      const sorting = canSort ? `<div class="bj-tools"><label>重排范围
        ${pick(path + '.pressure', ref.pressure ? '是' : '否', [['否', '仅对手自己的牌堆'], ['是', '双方牌堆（压制主角）']], 'data-kind="bool"')}</label></div>
        <p class="fnote">${ref.when === 'turnStart' ? '对手每次行动前重新看牌' : '对手只在每轮开始时看一次牌'}，会组合多张凑 21 点，看到必爆就停牌。${ref.pressure ? '还会优先让主角下一张爆牌，否则尽量压低主角能拿到的点数。双方各排各的牌顶，指定牌序不受影响。' : '主角的牌序不变。'}</p>` : '';
      const controls = mode === 'card' ? `<div class="cd-grid bj-grid4">
        ${field('发动方', pick(path + '.owner', ref.owner, [['enemy', '对手 NPC'], ['player', '主角']]))}
        ${field('生效阶段', pick(path + '.gate', ref.gate || 'always', [['always', '始终'], ['before', '击破前'], ['after', '击破后']]))}
        ${field('发动时机', pick(path + '.when', ref.when, [['roundStart', '每轮开始'], ['turnStart', '自己行动前']]))}
        ${field('优先级', number(path + '.order', ref.order, 0, 999))}</div>` : '';
      return `<div class="bj-ref"><div class="bj-tools"><b>${i + 1}</b>${selection}
        ${mode === 'card' ? pick(path + '.enabled', ref.enabled ? '是' : '否', [['是', '启用'], ['否', '停用']], 'data-kind="bool"') : ''}
        ${mode === 'card' ? pick(path + '.silent', ref.silent ? '是' : '否', [['否', '显示提示'], ['是', '隐藏提示']], 'data-kind="bool" aria-label="技能发动提示"') : ''}
        ${jump(key, id, '编辑' + title)}
        ${i ? `<button class="cd-mini" data-act="bj-up" data-key="${mode}" data-i="${i}">上移</button>` : ''}
        <button class="cd-mini quiet danger" data-act="bj-remove" data-key="${mode}" data-i="${i}">移除</button></div>
        <p class="dim">${esc(isEffect ? describe(entry) : summary(entry))}</p>${controls}${sorting}</div>`;
    });
    return parts.join('') + `<div class="bj-tools"><button class="cd-mini" data-act="bj-add" data-key="${mode}" ${!rows.length ? 'disabled' : ''}>＋ 添加${title}</button>${jump(key, '', '打开' + title + '库')}</div>`;
  }
  function libraryHTML() {
    const key = S.view, rows = S.library[key], isEffect = key === 'effects';
    const title = isEffect ? '效果' : '技能';
    const i = Math.max(0, rows.findIndex(r => r.id === S[key])), entry = rows[i], path = 'library.' + key + '.' + i + '.';
    S[key] = entry?.id;
    const refs = entry ? uses(key, entry.id) : [];
    return `<div class="bj-library">
      <aside class="card cd-section"><div class="bj-tools"><b>${title}库</b><button data-act="bj-new" class="cd-mini">＋ 新建${title}</button></div>
      ${rows.map(r => `<button class="bj-entry ${r === entry ? 'on' : ''}" data-act="bj-open" data-key="${key}" data-id="${esc(r.id)}">
        <strong>${esc(r.name)}</strong><small>${isEffect ? (r.kind === 'scry' ? '增益 · ' : '减益 · ') + D.types[r.kind].name : r.effectIds.length + ' 项效果'} · ${uses(key, r.id).length} 处引用</small></button>`).join('')}</aside>
      <section class="card cd-section">${entry ? `<div class="bj-tools"><h3>${esc(entry.name)}</h3><span class="sp"></span>
        <button class="cd-mini" data-act="bj-copy">复制为新${title}</button>
        <button class="cd-mini quiet danger" data-act="bj-delete" ${refs.length ? 'disabled title="请先移除下方引用"' : ''}>删除</button></div>
        <p class="bj-notice">${refs.length ? '保存后会同步更新以下引用「' + refs.map(r => esc(r.name)).join('」「') + '」。想单独改动可先复制。' : '当前工程内共享，尚未被引用。'}</p>
        ${field(title + '名称', `<input data-path="${path}name" maxlength="30" value="${esc(entry.name)}">`)}
        ${isEffect ? effectFields(entry, path) : `<h3>按顺序结算效果</h3>${references('effect', entry.effectIds, path + 'effectIds')}`}` : `<p class="dim">新建一个${title}，即可跨方案使用。</p>`}
      </section></div>`;
  }

  function summaryHTML(d) {
    const buttons = d.screens.flatMap(s => s.buttons);
    const player = d.screens.find(s => s.slot === 'playerTurn');
    const events = Object.values(d.scripts).filter(e => e.text?.trim()).length;
    const skillCount = owner => d.loadout.filter(c => c.enabled !== false && c.owner === owner).length;
    const links = [
      ['layout', d.screens.length + ' 张画面 · ' + buttons.length + ' 个按钮'],
      ['loadout', '对手 ' + skillCount('enemy') + ' 项 · 主角 ' + skillCount('player') + ' 项'],
      ['weak', buttons.some(b => b.bind.type === 'break') ? '点击弱点 → 击破事件' : d.weak.items.length ? '干扰 → 信心归零 → 击破判定' : '可选 · 设置看穿与反制'],
      ['scripts', events ? '已编写 ' + events + ' 个事件' : '可选 · 拿牌、换立绘、台词'],
    ];
    return `<section class="card cd-section">
      <h3>制作这场对局</h3>
      <div class="bj-overview">${links.map(([id, detail]) =>
        `<button data-act="bj-tab" data-key="pane" data-id="${id}"><b>${panes[id]}</b><span>${esc(detail)}</span></button>`).join('')}</div>
      <p class="fnote">普通牌局用默认规则即可。保存并启用后，把顶部的调用行复制到地图事件、公共事件或场景里。</p>
      ${!player ? '<p class="bj-notice">没有玩家回合画面。请添加一张，并放置要牌、停牌按钮。</p>' :
        !['hit', 'stand'].every(action => player.buttons.some(b => b.bind.type === 'rule' && b.bind.action === action)) ? '<p class="bj-notice">玩家回合缺少「要牌」或「停牌」按钮，请确认普通牌局能继续操作。</p>' : ''}
    </section>`;
  }
  function imageTools(target) {
    return `<div class="bj-tools bj-media">
      ${[['background', '＋ 背景'], ['portrait', '＋ 立绘'], ['pic', '＋ 图片'], ['clear', '＋ 清图']].map(([key, label]) =>
        `<button type="button" class="cd-mini" data-act="bj-insert" data-target="${target}" data-key="${key}">${label}</button>`).join('')}
      <select class="bj-restore" aria-label="插入隐藏或恢复指令" data-target="${target}"><option value="">隐藏 / 恢复…</option>${['背景 隐藏','背景 恢复','立绘 隐藏','立绘 恢复'].map(x => option('#' + x, '#' + x)).join('')}</select>
    </div>`;
  }
  function insertLine(area, text) {
    if (!area?.isConnected) return;
    if (!area.selectionStart && !area.selectionEnd && area.value && !area.dataset.placed) area.setSelectionRange(area.value.length, area.value.length);
    const start = area.selectionStart, end = area.selectionEnd;
    area.setRangeText((start && area.value[start - 1] !== '\n' ? '\n' : '') + text +
      (end < area.value.length && area.value[end] !== '\n' ? '\n' : ''), start, end, 'end');
    area.dispatchEvent(new Event('input', { bubbles: true })); area.focus();
  }
  function eventEditor(d, hook) {
    d.scripts[hook] ||= { text: '' };
    const names = [...new Set([...S.library.skills, ...S.library.effects].map(r => r.name))];
    const onDraw = hook === 'playerDraw' || hook === 'enemyDraw';
    const example = onDraw ? blackjackDrawCondition(hook, 2) + '\n#立绘 图片2\n对手：你确定还要继续吗？\n#结束' : '#发动技能 沉默\n#获得技能 观星';
    return `<div class="bj-event">
      <h3>${esc(D.hooks[hook])}事件</h3>
      ${onDraw ? `<p class="fnote">每拿一张牌就执行一次。插入条件后，点「＋ 立绘」或「＋ 台词」。也可以先选中已有台词再加条件。</p>
        <div class="bj-tools bj-draw">
          <select id="bjDrawRound" aria-label="触发轮次"><option value="">每轮</option>${Array.from({ length: d.rules.rounds }, (_, i) => option(i + 1, '第 ' + (i + 1) + ' 轮')).join('')}</select>
          <label>第 <input id="bjDrawCard" aria-label="第几张牌" type="number" min="1" max="21" value="2" required> 张牌</label>
          <button type="button" class="cd-mini acc" data-act="bj-insert" data-key="draw">＋ 插入拿牌条件</button>
        </div>` : ''}
      <div class="bj-tools">
        <select id="bjSkill" aria-label="技能或单项效果">${names.map(n => option(n, n)).join('')}</select>
        <button class="cd-mini acc" data-act="bj-insert" data-key="cast">＋ 发动技能</button>
        <button class="cd-mini" data-act="bj-insert" data-key="learn">＋ 获得技能</button>
      </div>
      <div class="bj-tools">
        <button class="cd-mini" data-act="bj-insert" data-key="say">＋ 台词</button>
        <button class="cd-mini" data-act="bj-insert" data-key="if">＋ 如果</button>
      </div>
      ${imageTools('bjScript')}
      <textarea id="bjScript" rows="${hook === 'broken' ? 6 : 9}" spellcheck="false" data-path="scripts.${hook}.text" maxlength="6000" placeholder="${esc(example)}">${esc(d.scripts[hook].text || '')}</textarea>
      <div id="bjConflicts">${conflicts(d, d.scripts[hook].text || '')}</div>
      <p class="fnote">${onDraw ? '双方每轮各自从第 1 张起算。先手、加倍和自动补牌都算，换牌和结算调整不算。想在下轮换回原图，可在「每轮开始」写 #立绘 恢复。' : '发动技能只执行一次。获得技能从下一轮起每轮自动发动，本局结束后失效。' + (hook === 'broken' ? '击破时发动的观星从下一轮可用。' : '')}</p>
    </div>`;
  }
  function scriptsHTML(d) {
    const groups = [['开局与技能', ['opening','roundStart','enemySkill','playerSkill']], ['轮内拿牌', ['playerDraw','enemyDraw']], ['看穿与击破', ['exposed','broken']],
      ['本轮结果', ['roundWin','roundLose','roundPush']], ['整局结果', ['victory','defeat','draw','abort']]];
    return `<section class="card cd-section"><h3>事件演出 <small>选一个触发时机，● 表示已写剧本</small></h3>
        <div class="bj-event-list">${groups.map(([title, keys]) => `<div class="bj-hooks"><span>${title}</span>${keys.map(key =>
          `<button class="cd-mini ${key === S.hook ? 'acc' : ''}" data-act="bj-tab" data-key="hook" data-id="${key}">${esc(D.hooks[key])}${d.scripts[key]?.text?.trim() ? ' ●' : ''}</button>`).join('')}</div>`).join('')}</div>
        ${eventEditor(d, S.hook)}
        <p class="fnote">这里插入的换图指令在试玩时执行，持续到再次换图、恢复或离场。#图片 放在立绘上方，#清图 只移除临时图片。进入指定画面时的剧本在「画面与按钮」里编辑。</p>
      </section>`;
  }
  function preset(d) {
    const defaults = D.presets, ids = {};
    for (const e of defaults.effects) {
      const found = S.library.effects.find(item => Object.keys(e).every(k => k === 'id' || item[k] === e[k]));
      ids[e.id] = found?.id || insert(S.library.effects, e, 'e');
    }
    for (const skill of defaults.skills) {
      const effectIds = skill.effectIds.map(id => ids[id]);
      const found = S.library.skills.find(s => JSON.stringify(s.effectIds) === JSON.stringify(effectIds) && s.name.startsWith(skill.name));
      ids[skill.id] = found?.id || insert(S.library.skills, { ...skill, effectIds }, 'k');
    }
    d.loadout = [{ id: 'sk1', skillId: ids.top3, owner: 'enemy', when: 'roundStart', order: 100, enabled: true }];
    d.weak.items = [{ id: 'read', label: '看穿', damage: 1 }];
    d.weak.click.item = 'read'; d.weak.confidenceMax = 2;
    d.screens[0].buttons.push({ id: 'b_break', label: 'X', x: 85, y: 40, style: 'circle', h: 9, w: 9,
      bind: { type: 'break' }, showIf: '#如果 小游戏 21点 弱点暴露' });
    d.screens[0].buttons.push({ id: 'b_read', label: '看穿', x: 72, y: 91, w: 12, h: 7, style: 'button', bind: { type: 'weak', item: 'read' } });
    d.scripts = {
      opening: { text: '对手：先猜猜，我怎么知道下一张牌？\n主角：看穿两次，再点圆圈击破弱点。' },
      broken: { text: `主角：你看的，是牌堆顶的三张牌。\n#发动技能 ${byId(S.library.skills, ids.counter).name}\n#获得技能 ${byId(S.library.skills, ids.top3).name}\n对手：……被发现了。` },
      victory: { text: '对手：这局是你赢了。' },
    };
  }
  async function action(act, el) {
    const { key, id } = el.dataset, i = Number(el.dataset.i), d = scheme();
    const rows = S.library[S.view], entry = rows && byId(rows, S[S.view]);
    if (act === 'bj-tab' || act === 'bj-open') {
      if (act === 'bj-open') { S.view = key; if (id) S[key] = id; }
      else S[key] = id;
      if (d && (key === 'hook' || (key === 'pane' && (id === 'weak' || id === 'scripts')))) {
        const slot = S.pane === 'weak' ? 'playerTurn' : S.hook;
        const fallback = { victory: 'roundWin', defeat: 'roundLose', draw: 'roundPush', abort: 'defeat' };
        const match = [slot, fallback[slot], ...(slot === 'abort' ? ['roundLose'] : []), 'playerTurn']
          .map(k => d.screens.findIndex(s => s.slot === k)).find(i => i >= 0);
        S.screenIdx = match ?? 0; S.buttonIdx = -1;
      }
      S.placing = ''; render(); return;
    }
    if (act === 'bj-disable') {
      d.loadout[i].enabled = false; S.dirty = true; render(); return;
    }
    if (act === 'bj-insert') {
      const area = $('#' + (el.dataset.target || 'bjScript'), main);
      if (key === 'draw') {
        const card = $('#bjDrawCard', main);
        if (!card.reportValidity()) return;
        const condition = blackjackDrawCondition(S.hook, card.valueAsNumber, $('#bjDrawRound', main).value);
        const selected = area.value.slice(area.selectionStart, area.selectionEnd);
        // 连续添加不同张数时默认并列，避免把第 3 张条件套进第 2 张。
        if (!selected) area.setSelectionRange(area.value.length, area.value.length);
        insertLine(area, condition + '\n' + selected + '\n#结束');
        // 保留选中的台词，光标落在条件内，可接着点「＋ 立绘」。
        const pos = area.value.lastIndexOf('\n#结束', area.selectionEnd - 1);
        if (pos >= 0) area.setSelectionRange(pos, pos);
        return;
      }
      const media = { background: '背景', portrait: '立绘', pic: '图片' }[key];
      if (media) {
        const name = await stageEditor.pick(media);
        if (!name) return;
        const literal = media !== '图片' && ['恢复','隐藏'].includes(name) ? '"' + name + '"' : name;
        return insertLine(area, '#' + media + ' ' + literal);
      }
      const skill = $('#bjSkill', main)?.value;
      if (['cast', 'learn'].includes(key) && !skill) return toast('请先在技能库或效果库中添加一个条目。');
      const snippets = { cast: (area.id === 'buttonScript' ? '#技能 ' : '#发动技能 ') + skill, learn: '#获得技能 ' + skill, say: (d.opponent || '对手') + '：', if: '#如果 小游戏 21点 弱点击破\n主角：我看穿了。\n#否则\n主角：再观察一轮。\n#结束', clear: '#清图' };
      return insertLine(area, snippets[key]);
    }
    if (act === 'bj-copy' || act === 'bj-new') {
      const isEffect = S.view === 'effects';
      if (!isEffect && !S.library.effects.length) return toast('请先在效果库新建一个效果。');
      const data = isEffect ? { ...D.types.scry, kind: 'scry', name: '新效果' } : { name: '新技能', effectIds: [S.library.effects[0].id] };
      S[S.view] = insert(rows, act === 'bj-copy' ? entry : data, isEffect ? 'e' : 'k');
    } else if (act === 'bj-delete') {
      if (uses(S.view, entry.id).length) return toast('请先移除引用。');
      rows.splice(rows.indexOf(entry), 1);
    } else {
      const list = key === 'effect' ? entry.effectIds : d.loadout;
      if (act === 'bj-remove') {
        list.splice(i, 1);
      } else if (act === 'bj-up' && i > 0) [list[i], list[i - 1]] = [list[i - 1], list[i]];
      else if (act === 'bj-add') {
        if (key === 'card') {
          if (list.length >= 20) return toast('一套方案最多装配 20 张技能卡。');
          list.push({ id: idOf(list, 'sk'), skillId: S.library.skills[0].id, owner: 'enemy', when: 'roundStart', order: 100 - list.length, enabled: true });
        } else if (key === 'effect') {
          if (list.length >= 8) return toast('每个技能最多 8 个效果。');
          list.push(S.library.effects[0].id);
        }
      }
    }
    S.dirty = true; render();
  }
  function loadoutHTML(d) {
    return `<section class="card cd-section"><h3>常驻技能</h3>
      <p class="fnote">双方按优先级从高到低发动，同级按列表顺序。可让对手的观星只在击破前生效，或让主角在击破后每轮获得能力。击破时的技能和台词在「弱点击破」事件中编写。</p>
      ${d.rules.turnMode === 'classic' ? '<p class="bj-notice">同步模式不发动常驻技能。请在方案与规则中选择轮流行动。</p>' : ''}
      ${references('card', d.loadout, 'loadout')}</section>`;
  }
  return { action, tabs: () => tabs('view', views), panes: () => tabs('pane', panes), libraryHTML, loadoutHTML,
    scriptsHTML, preset, eventEditor, conflicts, renameRefs, imageTools, insertLine, summaryHTML };
}

// 语法速查只读当前工程的草稿。参数、查询、时机和按钮动作沿用玩法声明。
function blackjackSyntaxGuide(S, D, scheme, main) {
  let expanded = '';
  const groups = { all: '全部写法', start: '外部调用', play: '牌局事件', query: '条件查询', button: '按钮与时机' };
  const command = () => '#小游戏 21点' + (scheme()?.name ? ' ' + scheme().name : '');
  const exampleRef = rows => {
    const row = rows?.find(r => r.name && !/\s/.test(r.name));
    return row && rows.filter(r => r.name === row.name).length === 1 ? row.name : (row?.id || rows?.[0]?.id || 1);
  };
  function content(key) {
    const call = command();
    const sw = exampleRef(S.r.switches), variable = exampleRef(S.r.variables);
    const selected = scheme()?.screens?.[S.screenIdx];
    const bg = selected?.image?.replace(/^#图片\s*/, '') || scheme()?.background || S.images[0] || '背景图名';
    const portrait = selected?.portrait || scheme()?.portrait || S.images.find(n => n.startsWith('立绘/')) || '立绘图名';
    const pic = scheme()?.portrait || S.images[0] || '图片名';
    const literal = name => ['隐藏', '恢复'].includes(name) ? '"' + name + '"' : name;
    const names = [...S.library.skills, ...S.library.effects].map(x => x.name).filter(Boolean);
    const cast = '#发动技能 ' + (names.includes('沉默') ? '沉默' : names[0] || '技能名');
    const learn = '#获得技能 ' + (names.includes('观星') ? '观星' : names[1] || names[0] || '技能名');
    const row = (source, help) => `<div class="bj-syntax-row"><code>${esc(source)}</code><span>${esc(help)}</span>
      <button type="button" class="cd-mini" data-act="copy-syntax" aria-label="复制 ${esc(source.split('\n')[0])}">复制</button></div>`;
    const note = text => `<p class="fnote">${esc(text)}</p>`;
    const heading = (text, anchor = '') => `<h4 data-section="${anchor}">${esc(text)}</h4>`;
    const aliases = names => names.length > 1 ? '，也可写「' + names.slice(1).join('」「') + '」' : '';
    const condition = '#如果 小游戏 21点 ';
    if (key === 'start') {
      return heading('从地图事件、公共事件或场景开始')
        + row(call, scheme()?.name ? '打开当前方案。更名或新建后请先保存启用。' : '不写方案名就使用第一套已保存的方案。')
        + row('#小游戏 21点', '使用第一套方案。玩法名也可用「黑杰克」或 blackjack。')
        + row(call + ' 轮数=4 允许加倍=否', '空格分隔多个参数，只覆盖本次对局。底注不能大于起始筹码。')
        + row(call + '\n' + condition + '胜利\n主角：这局赢了。\n#否则\n主角：下次再试。\n#结束', '回到原事件后，查询刚结束的牌局。')
        + heading('可追加的参数 · ' + D.params.length + ' 项')
        + note('复制参数并用空格接在调用行后。目标筹码或最多负局写 0 可关闭对应判定。')
        + note('是 / 否也可写开 / 关、1 / 0、true / false、yes / no 或 on / off。支持 = 和 ＝。')
        + D.params.map(p => {
          const v = scheme()?.rules?.[p.key] ?? p.default;
          const values = p.type === 'enum' ? p.options.map(o => o.label).join(' / ')
            : p.type === 'bool' ? '是 / 否' : p.min + '～' + p.max;
          const example = p.type === 'enum' ? p.options.find(o => o.value === v)?.label
            : p.type === 'bool' ? (v ? '是' : '否') : v;
          return row(p.names[0] + '=' + example, values + aliases(p.names));
        }).join('');
    }
    if (key === 'play') {
      return heading('立绘点击区域 · 画面与按钮', 'regions')
        + note('在预览上方选矩形或圆形，再点「框选立绘区域」并拖动。选中区域后可以从素材库添加图标，留空时完全透明。图标大小不改变点击范围。')
        + note('可选不限次数、每轮一次、整局一次。普通区域各自执行自己的剧本，选「弱点击破」才共用击破事件。')
        + row('张三：你刚才换牌了。\n#立绘 ' + literal(portrait) + '\n李四：……被看穿了吗？\n#技能 ' + (names.includes('沉默') ? '沉默' : names[0] || '技能名'), '独立事件 · 点击后依次对话、换立绘、发动技能。#技能 是 #发动技能 的简写，#立绘 图片名 也可写 #立绘 切换 图片名。')
        + heading('轮内拿牌 · 事件与台词', 'draw')
        + note('先选「主角拿牌后」或「对手拿牌后」。双方各自从第 1 张开始计数，拿牌后先播完台词，再补牌或结算。')
        + row(blackjackDrawCondition('playerDraw', 2) + '\n#立绘 ' + literal(portrait) + '\n对手：你确定还要继续吗？\n#结束', '主角拿牌后 · 每轮第 2 张换立绘并对话。用「＋ 立绘」选择工程图片。')
        + row(blackjackDrawCondition('enemyDraw', 2, 3) + '\n对手：这张牌……怎么会在这里？\n#结束', '对手拿牌后 · 仅第 3 轮的第 2 张触发。自动补牌也能逐张判断。')
        + heading('发动或获得技能', 'skills')
        + note('在「双方技能」给对手装配可重排的观星。选「自己行动前」每次都能看牌。重排默认只影响对手自己，选「双方牌堆」还会压制主角。只调整看见的牌，无法保证每轮获胜。')
        + note('可写在事件演出、画面台词和语法按钮中。使用技能库名称，也可以写单项效果名。同名时优先使用技能。')
        + row(cast, '主角发动一次。击破事件中发动的观星在下一轮可用。')
        + row(learn, '主角从下一轮开始每轮自动发动。本局有效，重复获得不叠加。')
        + row('主角：看穿了！\n' + cast + '\n' + learn, '填进弱点击破事件，按顺序执行。两条技能指令也能用空格写在同一行。')
        + heading('判断、变量与开关', 'logic')
        + row(condition + '弱点击破\n' + cast + '\n#否则\n主角：再观察一下。\n#结束', '支持嵌套，可省略 #否则。条件也可写 ■如果、■否则、■条件结束。')
        + note('同义写法包括 #条件、#不然、#条件结束（也可写 #结束条件、#endif）。支持半角 # 和全角 ＃。')
        + row('#如果 开关 ' + sw + ' 开 并且 变量 ' + variable + ' >= 1\n' + learn + '\n#结束', '支持「并且」「或者」组合。变量和开关可写工程名称或编号。')
        + row('#变量 ' + variable + ' +1', '修改游戏变量。运算可用 =、+、-、*、/、%，右侧填写整数。')
        + row('#开关 ' + sw + ' 开', '设为开或关。变量和开关离开牌桌后仍保留。')
        + heading('台词、配音、图片与等待', 'media')
        + note('预览上方设置画面素材。剧本中的换图持续到再次换图、恢复或离场。#图片 在立绘上方临时叠加。')
        + row('#背景 ' + literal(bg), '换牌桌背景，保留立绘和交互。图片取自工程 img/pictures。')
        + row('#立绘 ' + literal(portrait), '换对手立绘，保持位置与点击区。选透明图片可透出背景。')
        + row('#立绘 人物 表情', '优先取同名图片，其次取「立绘/人物_表情」。只写人物时默认表情为「默认」。')
        + row('#背景 隐藏', '隐藏背景图，露出默认牌桌。图片名是「隐藏」或「恢复」时用半角双引号括住。')
        + row('#立绘 隐藏', '隐藏对手图片，按钮和点击区仍按原规则生效。')
        + row('#汗珠 58 38\n#汗珠 关', '在立绘上添加或关闭汗珠。两个数分别是距原图左、上边缘的百分比，范围 0～100。可在本轮获胜时添加，在下一轮开始时关闭。')
        + row('#背景 恢复', '解除剧本换图，重新跟随当前画面的背景设置。')
        + row('#立绘 恢复', '解除剧本换图，重新跟随当前画面的立绘设置。')
        + row('主角：轮到我了。\n+我要再拿一张。', '角色名后写冒号。单独一行可写旁白，行首 + 续写台词。')
        + row('主角：看穿了！@文件名.ogg', '将文件名换成工程 audio/se 中的配音。支持 .ogg、.m4a 后缀，也兼容 .org 写法。')
        + row('#图片 ' + pic, '取 img/pictures 下的图片名，省略扩展名。也可写 #图、#显示图片 或 #CG。')
        + row('#等待 0.5秒', '按秒等待，支持小数，单次最多 60 秒。')
        + row('#清图 ' + pic, '按名称移除一张牌局图片。')
        + row('#清图 图片1', '按当前牌桌图片的显示顺序移除，从 1 开始。')
        + row('#清图', '清除全部剧本图片，保留底图与独立立绘。也可写 #清除图片、#关闭图片、#关图、#不要图。');
    }
    if (key === 'query') {
      const thresholds = { chips: '>= 18', net: '> 0', confidence: '<= 1', roundsPlayed: '>= 2' };
      return heading('查询当前局或最近一局 · ' + D.queries.length + ' 项')
        + note('牌桌内读取当前局，返回地图后读取最近一局。显示条件只需一行，剧本分支要用 #结束 收尾。')
        + note('数值支持 =、==、!=、>、<、>=、<= 和整数。是非条件直接写查询名。')
        + note('也可写等于、不等于、大于等于（不小于）、小于等于（不大于）。')
        + ['bool', 'int'].map(type => heading(type === 'bool' ? '是非条件' : '数值条件') +
          D.queries.filter(q => q.type === type).map(q => row(condition + q.names[0] +
            (type === 'bool' ? '' : ' ' + (thresholds[q.id] || '>= 1')), q.desc + aliases(q.names))).join('')).join('');
    }
    return heading('按钮显示条件')
      + row(condition + '弱点暴露', '信心归零后显示，配合「直接击破弱点」使用。')
      + row(condition + '主角手牌数 >= 1', '要到第一张牌后显示。')
      + row('#如果 开关 ' + sw + ' 开', '打开指定开关后显示。可省略 #如果，留空表示始终显示。')
      + heading('弱点与画面')
      + note('「＋ 弱点圈」可在立绘上放多个按钮，任意一个被击破后其余隐藏。「每轮一次」会在新一轮重置信心与击破状态，击破数始终累加。显示条件可用全部牌局查询。')
      + row('#图片 ' + pic, '在「手写当前画面的背景」中用这行设底图。留空跟随共用背景。')
      + heading('轮次与判定')
      + row('*', '每轮生效，也可写「每轮」。单轮写 2，指定多轮写 1,3，连续轮次写 2-4。')
      + heading('事件时机 · 在界面中选择')
      + note(Object.values(D.hooks).join('、'))
      + heading('画面时机 · 在界面中选择')
      + note(D.slots.map(s => s.names[0]).join('、'))
      + heading('规则动作 · 在按钮绑定中选择')
      + note(D.actions.map(a => a.names[0]).join('、'));
  }
  function html() {
    if (scheme()?.dark) return `<div class="bj-syntax-bar"><b>事件调用</b><code id="mgCommand">${esc(command())}</code>
      <button class="cd-mini" data-act="copycmd">复制调用</button><span class="dim">返回地图后可用「#如果 小游戏 21点 胜利」接剧情。试玩与离线版不写回结果。</span></div>`;
    const selected = expanded === 'all' ? Object.keys(groups).slice(1) : expanded ? [expanded] : [];
    return `<div class="bj-syntax-bar"><b>写法速查</b><code id="mgCommand">${esc(command())}</code>
      <button class="cd-mini" data-act="copycmd">复制调用</button><span class="sp"></span>
      ${Object.entries(groups).map(([key, label]) => `<button class="cd-mini ${key === expanded ? 'acc' : ''}" data-act="syntax" data-key="${key}" aria-expanded="${key === expanded}" aria-controls="bjSyntaxBody">${label}</button>`).join('')}</div>
      <div class="bj-syntax-bar bj-syntax-short">
        <button data-act="syntax" data-key="play" data-jump="regions">立绘点击 · #技能</button>
        <button data-act="syntax" data-key="play" data-jump="draw">第几张牌触发</button>
        <button data-act="syntax" data-key="play" data-jump="skills">#发动技能　#获得技能</button>
        <button data-act="syntax" data-key="play" data-jump="media">台词@配音　#背景　#立绘　#汗珠　#图片　#清图　#等待</button>
        <button data-act="syntax" data-key="play" data-jump="logic">#变量　#开关　#如果　#否则　#结束</button>
      </div>
      <div id="bjSyntaxBody" ${expanded ? '' : 'hidden'}>${selected.map(content).join('')}</div>`;
  }
  function refresh() {
    const guide = $('#bjSyntax', main);
    if (guide) guide.innerHTML = html();
  }
  async function action(act, el) {
    if (act === 'syntax') {
      const { key, jump } = el.dataset;
      expanded = !jump && expanded === key ? '' : key;
      refresh();
      if (jump) {
        const pane = $('#bjSyntaxBody', main);
        const target = pane.querySelector('[data-section="' + jump + '"]');
        pane.scrollTop = target.getBoundingClientRect().top - pane.getBoundingClientRect().top - 8;
      }
      return;
    }
    const code = act === 'copycmd' ? $('#mgCommand', main) : el.closest('.bj-syntax-row').querySelector('code');
    try { await navigator.clipboard.writeText(code.textContent); toast('写法已复制'); }
    catch {
      const range = document.createRange();
      range.selectNodeContents(code);
      const selection = window.getSelection();
      selection.removeAllRanges(); selection.addRange(range);
      toast('已选中写法，请按 Ctrl+C 复制。');
    }
  }
  return { html, refresh, action };
}
