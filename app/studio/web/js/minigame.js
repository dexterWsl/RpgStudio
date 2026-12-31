'use strict';
// 小游戏·21点：插件编辑页。方案（多画面 + #图片 + 按钮 + 绑定事件 + 规则参数）全部保存到当前工程，
// 插件源码/市场包里不内置角色。保存/校验走 routes/plugins.js + core/minigame-blackjack.js；
// 拆分后：宿主是 web/minigame-host-runtime.js（RpgStudio_Minigame），21点玩法是 web/minigame-blackjack-runtime.js（RpgStudio_Minigame_Blackjack）。
const MG_PLUGIN_ID = 'RpgStudio_Minigame_Blackjack';

function viewMinigame(main) {
  main.innerHTML = '<div class="loading">正在读取小游戏配置…</div>';
  return (async () => {
    let initial;
    try { initial = await api('plugin/minigame-blackjack'); }
    catch (error) { main.innerHTML = `<div class="empty">${esc(error.message)}</div>`; return; }
    if (route().name !== 'plugins' || route().a !== 'market' || route().b !== MG_PLUGIN_ID) return;

    if (!initial.library || !initial.descriptors?.regionIcons) {
      main.innerHTML = '<div class="empty">后台仍在运行旧版 21 点插件。请重启本地版后再打开此页，原方案会自动载入。</div>';
      return;
    }
    const clone = v => JSON.parse(JSON.stringify(v));
    const S = {
      view: 'schemes', pane: 'rules', hook: 'opening', library: clone(initial.library),
      r: initial, enabled: !!initial.enabled, schemes: clone(initial.schemes || []), sel: 0, screenIdx: 0, buttonIdx: -1,
      placing: '', regionShape: 'rect', dirty: false, saving: false, images: initial.images || [], screen: initial.screen || { width: 816, height: 624 },
    };
    const D = initial.descriptors || { actions: [], slots: [], queries: [], params: [], names: ['21点'] };
    const actionDef = id => (D.actions || []).find(a => a.id === id) || { id, names: [id], desc: '' };
    const slotDef = id => (D.slots || []).find(s => s.id === id) || { id, names: [id] };
    const actionName = id => (actionDef(id).names || [id])[0];
    const slotName = id => (slotDef(id).names || [id])[0];
    const scheme = () => S.schemes[S.sel] || null;
    const scr = () => scheme()?.screens[S.screenIdx] || null;
    const btn = () => scr()?.buttons[S.buttonIdx] || null;
    const uid = () => Math.max(0, ...S.schemes.map(s => Number(s.id) || 0)) + 1;
    const uniqueName = base => {
      const taken = new Set(S.schemes.map(s => s.name));
      if (!taken.has(base)) return base;
      for (let n = 2; ; n++) if (!taken.has(base.slice(0, 26) + n)) return base.slice(0, 26) + n;
    };
    const uniqueScreenId = () => { const used = new Set((scheme()?.screens || []).map(s => s.id)); let n = 1; while (used.has('s' + n)) n++; return 's' + n; };
    const uniqueButtonId = () => { const used = new Set((scr()?.buttons || []).map(b => b.id)); let n = 1; while (used.has('b' + n)) n++; return 'b' + n; };
    const stageEditor = blackjackStage(S, D, scheme, scr, parseImage, render, main);
    const editor = blackjackEditor(S, D, scheme, render, main, stageEditor);
    const darkEditor = hiddenTableEditor(S, scheme, stageEditor, render, main);
    const guide = blackjackSyntaxGuide(S, D, scheme, main);

    function fixSelection() {
      if (!S.schemes.length) { S.sel = 0; S.screenIdx = 0; S.buttonIdx = -1; return; }
      S.sel = Math.max(0, Math.min(S.sel, S.schemes.length - 1));
      const d = scheme(); if (!d.screens?.length) { d.screens = [{ id: uniqueScreenId(), name: '玩家回合', slot: 'playerTurn', image: '', lines: [], buttons: [] }]; }
      if (!Array.isArray(d.outcomes)) d.outcomes = [];
      // 旧草稿的 roundCaps（每轮最大牌）自动迁移成新的每轮抽牌条件 roundRules。
      if (!Array.isArray(d.roundRules)) {
        d.roundRules = (Array.isArray(d.roundCaps) ? d.roundCaps : []).map(c => ({
          rounds: c.rounds || '*',
          player: [{ kind: 'cap', value: Number(c.playerMax) || 11 }],
          enemy: [{ kind: 'cap', value: Number(c.enemyMax) || 11 }],
        }));
        delete d.roundCaps;
      }
      d.roundRules.forEach(rr => { if (!Array.isArray(rr.player)) rr.player = []; if (!Array.isArray(rr.enemy)) rr.enemy = []; });
      if (!d.rules || typeof d.rules !== 'object') d.rules = {};
      if (!['alternate', 'classic'].includes(d.rules.turnMode)) d.rules.turnMode = 'alternate';
      if (!['enemy', 'player'].includes(d.rules.firstActor)) d.rules.firstActor = 'enemy';
      d.loadout ||= [];
      d.scripts ||= {};
      d.scripts[S.hook] ||= { text: '' };
      if (!d.weak || typeof d.weak !== 'object') d.weak = { confidenceMax: 3, breakResult: 'normal', after: 'end', items: [] };
      if (!Array.isArray(d.weak.items)) d.weak.items = [];
      if (!d.weak.click || typeof d.weak.click !== 'object') d.weak.click = {};
      const ck = d.weak.click;
      if (!Number.isFinite(Number(ck.x))) ck.x = 79; if (!Number.isFinite(Number(ck.y))) ck.y = 46;
      if (!Number.isFinite(Number(ck.w))) ck.w = 36; if (!Number.isFinite(Number(ck.h))) ck.h = 74;
      if (typeof ck.item !== 'string') ck.item = '';
      d.weak.breakSkillIds ||= [];
      if (!['normal', 'win', 'lose', 'effects'].includes(d.weak.breakResult)) d.weak.breakResult = 'normal';
      if (!['auto', 'keyX', 'holdX', 'clickX'].includes(d.weak.breakTrigger)) d.weak.breakTrigger = 'auto';
      if (!Number.isFinite(Number(d.weak.holdMs))) d.weak.holdMs = 700;
      if (!Number.isFinite(Number(d.weak.clicks))) d.weak.clicks = 3;
      if (!['continue', 'end'].includes(d.weak.after)) d.weak.after = 'end';
      if (!Number.isFinite(Number(d.weak.confidenceMax)) || Number(d.weak.confidenceMax) < 1) d.weak.confidenceMax = 3;
      S.screenIdx = Math.max(0, Math.min(S.screenIdx, d.screens.length - 1));
      if (S.buttonIdx >= (d.screens[S.screenIdx].buttons || []).length) S.buttonIdx = -1;
    }
    function parseImage(line) {
      const m = /^[#＃]\s*(?:图片|图|显示图片|CG|cg)\s*[:：]?\s*(.+?)\s*$/.exec(String(line || '').trim());
      return m ? m[1].trim() : '';
    }
    function newButtonAction(slotId) {
      const pref = { playerTurn: ['hit', 'stand', 'double', 'forfeit'], roundWin: ['next', 'forfeit'], roundLose: ['next', 'forfeit'], roundPush: ['next', 'forfeit'], victory: ['leave'], defeat: ['leave'], draw: ['leave'], abort: ['leave'] }[slotId] || ['hit'];
      const used = new Set((scr()?.buttons || []).filter(b => b.bind.type === 'rule').map(b => b.bind.action));
      return pref.find(a => !used.has(a)) || pref[0];
    }
    const varExample = (S.r.variables || []).find(v => !v.name)?.id || 2;
    const swExample = (S.r.switches || []).find(s => s.name)?.name || 1;

    function addScheme(example = false, imported = null) {
      const d = clone(S.r.template || {});
      d.id = uid(); d.name = uniqueName(d.name || '新方案');
      if (!d.screens?.length) d.screens = [{ id: 's1', name: '玩家回合', slot: 'playerTurn', image: '', lines: [], buttons: [] }];
      if (example === 'dark') {
        d.name = uniqueName('暗牌对决'); d.title = '暗牌对决'; d.dark = window.RpgStudioHidden21.defaults();
        Object.assign(d.rules, { startChips: 8, bet: 3, allowDouble: false });
        if (imported) {
          d.name = uniqueName(imported.name); d.title=imported.title; d.background=imported.background;
          d.dark=imported.dark; Object.assign(d.rules, imported.rules);
        }
        d.screens[0].buttons = [];
        S.enabled = true;
      } else if (example) { d.name = uniqueName('看穿牌局'); editor.preset(d); }
      S.pane = 'rules'; S.hook = 'opening';
      S.schemes.push(d); S.sel = S.schemes.length - 1; S.screenIdx = 0; S.buttonIdx = -1; S.placing = ''; S.dirty = true; render();
    }
    function duplicateScheme() {
      const d = scheme(); if (!d) return;
      const c = clone(d); c.id = uid(); c.name = uniqueName(d.name.slice(0, 27) + '副本');
      S.schemes.push(c); S.sel = S.schemes.length - 1; S.screenIdx = 0; S.buttonIdx = -1; S.dirty = true; render();
    }
    async function deleteScheme() {
      const d = scheme(); if (!d) return;
      if (!await confirmDialog('删除方案', `将删除本地草稿「${d.name}」。保存后才会从工程里消失。`, '删除')) return;
      S.schemes.splice(S.sel, 1); S.dirty = true; if (S.sel >= S.schemes.length) S.sel = Math.max(0, S.schemes.length - 1); S.screenIdx = 0; S.buttonIdx = -1; fixSelection(); render();
    }
    async function addScreen() {
      const d = scheme(); if (!d) return;
      const used = new Set(d.screens.map(s => s.slot));
      const free = D.slots.filter(s => !used.has(s.id));
      if (!free.length) return toast('每个出现时机都有画面了。');
      const name = await chooseDialog('什么时候切换到这张画面？', free.map(s => s.names[0]));
      const slot = free.find(x => x.names[0] === name);
      if (!slot || d !== scheme()) return;
      const next = slot.id.startsWith('round') ? 'next' : 'leave';
      const buttons = slot.id === 'playerTurn' ? clone(S.r.template.screens[0].buttons) : [
        { id: 'b_' + next, label: actionName(next), style: 'button', x: 50, y: 91, w: 16, h: 7, bind: { type: 'rule', action: next } },
      ];
      d.screens.push({ id: uniqueScreenId(), name, slot: slot.id, image: '', lines: [], buttons });
      S.pane = 'layout';
      S.screenIdx = d.screens.length - 1; S.buttonIdx = -1; S.placing = ''; S.dirty = true; render();
    }
    async function deleteScreen() {
      const d = scheme(); if (!d) return;
      if (d.screens.length <= 1) { toast('至少保留一张画面'); return; }
      if (!await confirmDialog('删除这张画面？', `「${scr().name}」连同它上面的 ${scr().buttons.length} 个按钮会从草稿里删除。`, '删除')) return;
      d.screens.splice(S.screenIdx, 1); S.screenIdx = Math.max(0, Math.min(S.screenIdx, d.screens.length - 1)); S.buttonIdx = -1; S.placing = ''; S.dirty = true; render();
    }
    function startPlace(mode = 'new') {
      if (!scr()) return;
      if (scr().buttons.length >= 32) return toast('每张画面最多放 32 个按钮或区域。');
      if (mode === 'break' && scr().slot !== 'playerTurn') return toast('请在「玩家回合」画面上放置弱点圈。');
      S.placing = mode; S.buttonIdx = -1; render();
    }
    const framing = () => S.placing === 'region' || S.placing === 'redraw';
    const frameShape = () => S.placing === 'redraw' ? (btn()?.shape || 'rect') : S.regionShape;
    const shapeOptions = shape => `<option value="rect" ${shape === 'circle' ? '' : 'selected'}>矩形</option><option value="circle" ${shape === 'circle' ? 'selected' : ''}>圆形</option>`;
    function frameRegion(redraw = false) {
      if (!stageEditor.current('portrait').value) return toast('请先在牌桌预览上方选择立绘。');
      S.pane = 'layout';
      if (redraw) { S.placing = 'redraw'; render(); }
      else startPlace('region');
    }
    function saveRegion(area) {
      const buttons = scr().buttons;
      if (S.placing === 'region') {
        const used = new Set(buttons.map(b => b.label));
        let n = 1; while (used.has('区域' + n)) n++;
        buttons.push({ id: uniqueButtonId(), label: '区域' + n, bind: { type: 'script', text: '' } });
        S.buttonIdx = buttons.length - 1;
      }
      Object.assign(btn(), area, { style: 'portrait' });
      S.placing = ''; S.dirty = true; render();
      $('#mgButtonEditor', main)?.scrollIntoView({ block: 'nearest' });
      $('#buttonScript', main)?.focus({ preventScroll: true });
    }
    function deleteButton(index) {
      const s = scr(); if (!s) return;
      const i = index == null ? S.buttonIdx : index;
      if (i < 0 || i >= s.buttons.length) return;
      s.buttons.splice(i, 1); S.buttonIdx = -1; S.placing = ''; S.dirty = true; render();
    }
    function addOutcome() {
      const d = scheme(); if (!d) return;
      if (d.outcomes.length >= 30) { toast('轮次结果条件最多 30 条'); return; }
      const firstSwitch = (S.r.switches || []).find(v => Number(v.id) >= 1);
      d.outcomes.push({ kind: 'switch', target: Number(firstSwitch?.id) || 1, value: true, rounds: '*', result: 'win', after: 'continue' });
      S.dirty = true; render();
    }
    function deleteOutcome(i) {
      const d = scheme(); if (!d || !d.outcomes[i]) return;
      d.outcomes.splice(i, 1); S.dirty = true; render();
    }
    function addWeakItem() {
      const d = scheme(); if (!d) return;
      if (d.weak.items.length >= 8) { toast('干扰项最多 8 个'); return; }
      const used = new Set(d.weak.items.map(it => it.id)); let n = 1; while (used.has('w' + n)) n++;
      d.weak.items.push({ id: 'w' + n, label: '看穿', damage: 1 });
      if (d.weak.items.length === 1) d.weak.click.item = 'w' + n;
      if (!Number.isFinite(Number(d.weak.confidenceMax)) || Number(d.weak.confidenceMax) < 1) d.weak.confidenceMax = 3;
      S.dirty = true; render();
    }
    function deleteWeakItem(i) {
      const d = scheme(); if (!d || !d.weak.items[i]) return;
      const id = d.weak.items[i].id;
      for (const screen of d.screens) {
        const linked = screen.buttons.find(b => b.bind.type === 'weak' && b.bind.item === id);
        if (linked) return toast('「' + screen.name + '」的「' + linked.label + '」按钮还在用这个干扰项，请先修改按钮绑定。');
      }
      d.weak.items.splice(i, 1);
      if (d.weak.click?.item === id) d.weak.click.item = '';
      S.dirty = true; render();
    }
    function addRoundRule() {
      const d = scheme(); if (!d) return;
      if (!Array.isArray(d.roundRules)) d.roundRules = [];
      if (d.roundRules.length >= 30) { toast('每轮抽牌条件最多 30 条'); return; }
      // 新行优先落在还没被任何规则覆盖的轮次，避免被 * / 范围行抢先命中。
      const maxR = Math.max(1, Number(d.rules.rounds) || 6), covered = new Set();
      for (const c of d.roundRules) {
        const spec = String(c.rounds || '*').replace(/\s+/g, '');
        for (let k = 1; k <= maxR; k++) {
          if (!spec || spec === '*' || spec === '每轮') { covered.add(k); continue; }
          const hit = spec.split(/[,，]/).some(part => { const m = /^(\d+)(?:-(\d+))?$/.exec(part); if (!m) return false; const a = Number(m[1]), b = m[2] ? Number(m[2]) : a; return k >= a && k <= b; });
          if (hit) covered.add(k);
        }
      }
      let n = 1; while (covered.has(n) && n < 99) n++;
      d.roundRules.push({ rounds: String(n), player: [{ kind: 'cap', value: 10 }], enemy: [{ kind: 'cap', value: 10 }] });
      S.dirty = true; render();
    }
    function deleteRoundRule(i) {
      const d = scheme(); if (!d || !d.roundRules[i]) return;
      d.roundRules.splice(i, 1); S.dirty = true; render();
    }
    function addCardCond(i, side) {
      const d = scheme(), rr = d && d.roundRules[i]; if (!rr || !['player', 'enemy'].includes(side)) return;
      if (!Array.isArray(rr[side])) rr[side] = [];
      if (rr[side].length >= 12) { toast('每方条件最多 12 个'); return; }
      rr[side].push({ kind: 'cap', value: 10 });
      S.dirty = true; render();
    }
    function deleteCardCond(i, side, j) {
      const d = scheme(), rr = d && d.roundRules[i]; if (!rr || !Array.isArray(rr[side]) || !rr[side][j]) return;
      rr[side].splice(j, 1); S.dirty = true; render();
    }
    function startPortraitPlace() {
      const d = scheme(); if (!d || !d.screens.length) return;
      S.placing = 'portrait'; S.buttonIdx = -1; render();
    }

    function updateSaveLabel() {
      const b = $('#mgSave', main); if (b) b.textContent = S.saving ? '保存中…' : (S.enabled ? '保存并启用' : '保存设置');
      const tag = $('#mgStateTag', main); if (tag) tag.textContent = S.r.enabled ? (S.r.issue || '已启用') : '未启用';
      const dirty = $('#mgDirty', main); if (dirty) dirty.textContent = S.saving ? '正在保存…' : (S.dirty ? '有未保存的修改' : S.r.migrated ? '待保存升级' : '已与工程同步');
    }

    function buttonSize(b) {
      if (b.style !== 'circle') return { w: Number(b.w), h: Number(b.h) };
      const { width, height } = S.screen;
      const size = Math.min(width, height) * Number(b.h);
      return { w: size / width, h: size / height };
    }
    function positionButton(b, x, y) {
      const { w, h } = buttonSize(b);
      const fit = (pos, extent) => {
        const edge = Math.ceil(extent * 5) / 10;
        return Math.max(edge, Math.min(100 - edge, Math.round(pos * 10) / 10));
      };
      b.x = fit(x, w); b.y = fit(y, h);
    }
    function bindingLabel(b) {
      if (b.bind.type === 'break') return '直接击破';
      if (b.bind.type === 'script') return '语法事件';
      if (b.bind.type === 'weak') return '干扰 · ' + (scheme().weak.items.find(it => it.id === b.bind.item)?.label || '未选择');
      return actionName(b.bind.action);
    }
    function stageHTML() {
      const s = scr(); if (!s) return '';
      const pic = stageEditor.current('background').value;
      const portrait = stageEditor.current('portrait').value;
      let body = '';
      if (pic && S.images.includes(pic)) body += `<img src="${img('pictures', pic)}" alt="${esc(pic)}" draggable="false">`;
      else if (pic) body += `<div class="cd-missing">找不到图片：${esc(pic)}（请确认它在本工程 img/pictures 里）</div>`;
      const area = scheme().weak.click;
      if (portrait) body += stageEditor.portraitHTML(portrait, area);
      (s.buttons || []).forEach((b, i) => {
        if (b.style === 'portrait') return;
        const { w, h } = buttonSize(b);
        const cls = [b.style === 'hotspot' ? 'hot' : b.style === 'circle' ? 'circle' : '', b.bind.type, i === S.buttonIdx ? 'sel' : ''].join(' ');
        const tip = bindingLabel(b) + (b.showIf ? ' · ' + b.showIf : '');
        body += `<span class="mg-hot ${cls}" data-b="${i}" title="${esc(tip)}" style="left:${Number(b.x) || 0}%;top:${Number(b.y) || 0}%;width:${w}%;height:${h}%">${esc(b.label || '按钮')}</span>`;
      });
      const ck = scheme().weak && scheme().weak.click;
      if (ck && (ck.item || (portrait && ['weak', 'layout'].includes(S.pane)))) body += `<span class="mg-portrait-zone" style="left:${Number(ck.x) - Number(ck.w) / 2}%;top:${Number(ck.y) - Number(ck.h) / 2}%;width:${Number(ck.w)}%;height:${Number(ck.h)}%" title="点击对方立绘的命中区（中心 X ${Number(ck.x)}% · Y ${Number(ck.y)}% · 宽 ${Number(ck.w)}% × 高 ${Number(ck.h)}%）">${ck.item ? '立绘点击区' : '立绘位置'}</span>`;
      const regions = s.buttons.filter(b => b.style === 'portrait').length;
      return `${body}<div class="cd-stagebar"><span>${esc(slotName(s.slot))} · ${s.buttons.length - regions} 个按钮 · ${regions} 个区域</span><span>${S.placing === 'portrait' ? '点图选中心' : S.placing ? '点图放置按钮' : '拖动调整位置'}</span></div>`;
    }
    function renderPreview() {
      const host = $('#mgPreviewBody', main); if (!host) return;
      const s = scr(); if (!s) { host.innerHTML = ''; return; }
      host.innerHTML = `<div class="cd-stage mg-stage ${S.placing ? 'placing' : ''} ${framing() ? 'bj-framing' : ''}" id="mgStage" style="--cd-screen:${Number(S.screen.width) || 816} / ${Number(S.screen.height) || 624}">${stageHTML()}</div>
        <p class="mg-previewhint dim">${framing() ? `<b>在立绘上按住鼠标拖出${frameShape() === 'circle' ? '圆形' : '矩形'}，松开后编辑事件。</b>` : S.placing === 'portrait' ? '点预览图设置立绘点击区中心。' : S.placing === 'break' ? '<b>点击立绘放置弱点圈，再设置出现条件。</b>' : S.placing ? '点预览图设置按钮中心。' : btn() ? `选中 ${esc(btn().label)} · ${esc(bindingLabel(btn()))} · ${btn().shape === 'circle' ? '圆形区域' : btn().style === 'circle' ? '直径 ' + Number(btn().h) + '%' : '宽 ' + Number(btn().w) + '% × 高 ' + Number(btn().h) + '%'}` : '拖动按钮、立绘或区域调整位置。区域的边框和名称仅在编辑时显示。'}</p>`;
      stageEditor.fitPortrait($('#mgStage', host));
    }

    function schemeTabsHTML() {
      return `<div class="cd-duels card"><span class="cd-label">方案</span>${S.schemes.map((x, i) => `<button type="button" class="cd-duel-tab ${i === S.sel ? 'on' : ''}" data-act="pickscheme" data-i="${i}">${esc(x.name || '未命名')}</button>`).join('')}<span class="sp"></span>
        <button type="button" class="cd-mini acc" data-act="dark-new">＋ 暗牌对决</button><button type="button" class="cd-mini" data-act="dark-import">导入暗牌方案</button><button type="button" class="cd-mini" data-act="addscheme">＋ 新建方案</button><button class="cd-mini" data-act="example">＋ 看穿示例</button><button type="button" class="cd-mini" data-act="dupscheme" ${scheme() ? '' : 'disabled'}>复制</button><button type="button" class="cd-mini quiet danger" data-act="delscheme" ${scheme() ? '' : 'disabled'}>删除</button></div>`;
    }
    function rulesHTML(rules) {
      const cols = (D.params || []).map(p => {
        const v = rules[p.key];
        const hint = p.hint ? ` title="${esc(p.hint)}"` : '';
        if (p.type === 'bool') {
          return `<label class="cd-field"${hint}><span>${esc(p.label)}</span><select data-path="rules.${p.key}" data-kind="bool"><option value="是" ${v ? 'selected' : ''}>是</option><option value="否" ${!v ? 'selected' : ''}>否</option></select></label>`;
        }
        if (p.type === 'enum') {
          return `<label class="cd-field"${hint}><span>${esc(p.label)}</span><select data-path="rules.${p.key}">${p.options.map(o => `<option value="${esc(o.value)}" ${o.value === v ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}</select></label>`;
        }
        return `<label class="cd-field"${hint}><span>${esc(p.label)}</span><input type="number" data-kind="number" data-path="rules.${p.key}" value="${Number(v)}" min="${p.min}" max="${p.max}"></label>`;
      }).join('');
      return `<div class="cd-grid">${cols}</div>`;
    }
    function screenSelectHTML(d) {
      return `<div class="bj-screen-switch">
        <select id="bjScreen" aria-label="预览和编辑的画面">${d.screens.map((s, i) =>
          `<option value="${i}" ${i === S.screenIdx ? 'selected' : ''}>${esc(slotName(s.slot))}${s.name === slotName(s.slot) ? '' : ' · ' + esc(s.name)}</option>`).join('')}</select>
        ${d.screens.length < D.slots.length ? '<button type="button" class="cd-mini" data-act="addscreen">＋ 加画面</button>' : ''}
      </div>`;
    }
    const showPresets = [
      ['始终', ''], ['弱点暴露', '#如果 小游戏 21点 弱点暴露'],
      ['信心 ≤ 1', '#如果 小游戏 21点 剩余信心 <= 1'],
      ['要牌后', '#如果 小游戏 21点 主角手牌数 >= 1'],
      ['开关', '#如果 开关 ' + swExample + ' 开'],
      ['变量', '#如果 变量 ' + ((S.r.variables || []).find(v => v.name)?.name || varExample) + ' >= 1'],
    ];
    function showEditorHTML(b) {
      return `<div class="bj-show-if">
        <label class="cd-field"><span>${b.style === 'portrait' ? '触发条件 <small>留空即可点击，可写一行 #如果</small>' : '显示条件 <small>留空始终显示，可写一行 #如果</small>'}</span>
          <input id="bjShowIf" data-preview="1" data-path="screens.${S.screenIdx}.buttons.${S.buttonIdx}.showIf" maxlength="500"
            value="${esc(b.showIf || '')}" placeholder="#如果 小游戏 21点 剩余信心 <= 1" list="bjConditions"></label>
        <datalist id="bjConditions">${(S.r.switches || []).filter(row => row.name).map(row => `<option value="#如果 开关 ${esc(row.name)} 开"></option>`).join('')}${(S.r.variables || []).filter(row => row.name).map(row => `<option value="#如果 变量 ${esc(row.name)} &gt;= 1"></option>`).join('')}</datalist>
        <div class="bj-tools">${showPresets.map(([title, value], i) => `<button type="button" class="cd-mini ${(b.showIf || '') === value ? 'acc' : ''}" data-act="showpreset" data-i="${i}" title="${esc(value || '清空条件')}">${title}</button>`).join('')}</div>
        <p class="fnote">可用「并且」「或者」组合条件。无需写 #结束。</p>
      </div>`;
    }
    function bindEditorHTML(b) {
      const rule = b.bind.type === 'rule', weak = b.bind.type === 'weak', direct = b.bind.type === 'break';
      const items = scheme()?.weak?.items || [];
      return `<div class="mg-bindline">
          <label>绑定事件类型 <select data-path="screens.${S.screenIdx}.buttons.${S.buttonIdx}.bind.type" data-rerender="1"><option value="rule" ${rule ? 'selected' : ''}>规则动作（由插件规则处理）</option><option value="weak" ${weak ? 'selected' : ''}>干扰/弱点（降低对手信心）</option><option value="break" ${direct ? 'selected' : ''}>直接击破弱点</option><option value="script" ${b.bind.type === 'script' ? 'selected' : ''}>语法事件（台词、图片、条件等）</option></select></label>
        </div>
        ${direct ? '<p class="fnote">点击触发「弱点击破」事件。多个弱点圈共用次数，可在「弱点击破」里设为每轮一次。</p>' : rule
          ? `<label class="cd-field" style="margin-top:6px"><span>规则动作</span><select data-path="screens.${S.screenIdx}.buttons.${S.buttonIdx}.bind.action">${(D.actions || []).map(a => `<option value="${esc(a.id)}" ${a.id === b.bind.action ? 'selected' : ''}>${esc(actionName(a.id))} — ${esc(a.desc || '')}</option>`).join('')}</select></label>`
          : weak
            ? (items.length
              ? `<label class="cd-field" style="margin-top:6px"><span>干扰项（在「弱点击破」中配置；每次点击降低对手信心）</span><select data-path="screens.${S.screenIdx}.buttons.${S.buttonIdx}.bind.item">${items.map(it => `<option value="${esc(it.id)}" ${it.id === b.bind.item ? 'selected' : ''}>${esc(it.label)} — 信心 -${Number(it.damage) || 1}</option>`).join('')}</select></label>`
              : '<p class="fnote">还没有干扰项：先在「弱点击破」里添加一个，再回来绑定。</p>')
            : `<label class="cd-field" style="margin-top:6px"><span>点击时执行的剧本</span><textarea id="buttonScript" data-path="screens.${S.screenIdx}.buttons.${S.buttonIdx}.bind.text" rows="3" maxlength="2000" placeholder="#变量 ${varExample} +1&#10;#开关 ${esc(swExample)} 开">${esc(b.bind.text || '')}</textarea></label>
             ${editor.imageTools('buttonScript')}
             <p class="fnote">点击时执行。支持台词、技能、换图和条件，写法与「事件与台词」相同。</p>`}`;
    }
    function regionEditorHTML(b, d) {
      const path = 'screens.' + S.screenIdx + '.buttons.' + S.buttonIdx;
      const direct = b.bind.type === 'break';
      const names = [...new Set([...S.library.skills, ...S.library.effects].map(r => r.name))];
      return `<section class="mg-bedit bj-region-edit" id="mgButtonEditor">
        <div class="cd-blockhead"><b>立绘点击区域</b><span class="sp"></span>
          <button type="button" class="cd-mini" data-act="redrawregion">重新框选</button>
          <button type="button" class="cd-mini quiet danger" data-act="delbtn">删除区域</button>
        </div>
        <p class="fnote">框线仅在编辑时可见。区域跟随当前画面的立绘移动和换图，隐藏立绘后无法点击。多个区域重叠时，后放的优先。</p>
        <div class="cd-grid">
          <label class="cd-field"><span>区域名称</span><input data-preview="1" data-path="${path}.label" value="${esc(b.label)}" maxlength="20"></label>
          <label class="cd-field"><span>点击时执行</span><select data-rerender="1" data-path="${path}.bind.type">
            <option value="script" ${direct ? '' : 'selected'}>独立事件</option><option value="break" ${direct ? 'selected' : ''}>弱点击破</option></select></label>
          ${direct ? '' : `<label class="cd-field"><span>触发次数</span><select data-path="${path}.once">
            <option value="">不限次数</option><option value="round" ${b.once === 'round' ? 'selected' : ''}>每轮一次</option>
            <option value="game" ${b.once === 'game' ? 'selected' : ''}>整局一次</option></select></label>`}
        </div>
        <div class="bj-tools bj-region-look">
          <label>形状 <select aria-label="区域形状" data-preview="1" data-path="${path}.shape">${shapeOptions(b.shape)}</select></label>
          ${b.icon ? `<img class="bj-icon-sample" src="${esc(img('pictures', b.icon))}" alt="${esc(b.icon)}" title="${esc(b.icon)}">` : ''}
          <button type="button" class="cd-mini" data-act="region-icon">${b.icon ? '更换图标' : '从素材库选图标'}</button>
          ${b.icon ? `<label>大小 <input aria-label="图标大小" type="number" min="10" max="100" data-kind="number" data-preview="1" data-path="${path}.iconSize" value="${Number(b.iconSize) || 80}"> %</label>
            <button type="button" class="cd-mini quiet" data-act="region-clear-icon">移除图标</button>` : '<small class="dim">不选图标时完全透明</small>'}
        </div>
        ${b.icon ? '<p class="fnote">图标居中显示，大小只影响图片。区域可以点击时才显示图标。</p>' : ''}
        ${showEditorHTML(b)}
        ${direct ? `<p class="fnote">与本方案其他弱点共用击破事件，${d.weak.perRound ? '每轮' : '整局'}一次。切换到「独立事件」可单独写台词或技能。</p>${editor.eventEditor(d, 'broken')}` : `
          <h3>点击事件</h3>
          <div class="bj-tools">
            <button type="button" class="cd-mini" data-act="bj-insert" data-key="say" data-target="buttonScript">＋ 台词</button>
            <button type="button" class="cd-mini" data-act="bj-insert" data-key="if" data-target="buttonScript">＋ 如果</button>
            <select id="bjSkill" aria-label="技能或效果">${names.map(n => `<option>${esc(n)}</option>`).join('')}</select>
            <button type="button" class="cd-mini" data-act="bj-insert" data-key="cast" data-target="buttonScript">＋ 技能</button>
          </div>
          ${editor.imageTools('buttonScript')}
          <textarea id="buttonScript" aria-label="点击事件" data-path="${path}.bind.text" rows="8" maxlength="2000" spellcheck="false" placeholder="张三：你刚才换牌了。&#10;#立绘 图片2&#10;李四：……被看穿了吗？&#10;#技能 沉默">${esc(b.bind.text || '')}</textarea>
          <p class="fnote">从上到下执行。#技能 沉默 和 #发动技能 沉默 都能用。仅执行这里写的内容，不消耗弱点击破次数。</p>`}
      </section>`;
    }
    function buttonListHTML(s) {
      if (!s.buttons.length) return '<p class="dim" style="margin:6px 0">还没有按钮或立绘区域。</p>';
      const rows = s.buttons.map((b, i) => {
        const badge = bindingLabel(b);
        const typeCls = b.bind.type === 'break' ? 'weak' : b.bind.type;
        return `<div class="mg-brow ${i === S.buttonIdx ? 'sel' : ''}" data-act="pickbtn" data-i="${i}">
          ${b.style === 'portrait' ? '<span class="mg-btype bj-region-tag">立绘区域</span>' : ''}<span class="mg-bname">${i + 1}. ${esc(b.label || '按钮')}</span>${b.showIf ? `<span class="mg-bact" title="${esc(b.showIf)}">有条件</span>` : ''}<span class="mg-btype ${typeCls}">${esc(badge)}</span>
          <button type="button" class="cd-mini quiet danger" data-act="delbtn" data-i="${i}" title="删除${b.style === 'portrait' ? '区域' : '按钮'}">×</button></div>`;
      }).join('');
      return rows;
    }
    function roundRulesSectionHTML(d) {
      const rules = Array.isArray(d.roundRules) ? d.roundRules : [];
      const kinds = [['cap', '每张最多（不超过）'], ['floor', '每张至少（不低于）'], ['max', '最大牌正好是'], ['min', '最小牌正好是'], ['exact', '指定某张正好是']];
      const sideHTML = (rr, i, side, label) => {
        const conds = Array.isArray(rr[side]) ? rr[side] : [];
        const rows = conds.map((c, j) => `<div class="mg-brow" style="cursor:default;align-items:center;gap:5px;padding:4px 6px;flex-wrap:wrap">
          <span class="mg-btype">${label}</span>
          <select data-path="roundRules.${i}.${side}.${j}.kind" data-rerender="1" title="条件类型">${kinds.map(([k, t]) => `<option value="${k}" ${c.kind === k ? 'selected' : ''}>${t}</option>`).join('')}</select>
          ${c.kind === 'exact' ? `<label class="cd-inline" title="本轮抽到的第几张牌（从 1 开始）">第 <input type="number" data-kind="number" data-path="roundRules.${i}.${side}.${j}.draw" value="${Number(c.draw) || 1}" min="1" max="10" style="width:44px"> 张</label>` : ''}
          <label class="cd-inline" title="2–10；11=A">点数 <input type="number" data-kind="number" data-path="roundRules.${i}.${side}.${j}.value" value="${Number(c.value) || 11}" min="2" max="11" style="width:52px"></label>
          <span class="sp" style="flex:1"></span>
          <button type="button" class="cd-mini quiet danger" data-act="delcardcond" data-i="${i}" data-side="${side}" data-j="${j}" title="删除这个条件">×</button>
        </div>`).join('');
        return `<div class="mg-condgroup"><div class="cd-blockhead"><b>${label}条件</b><span class="dim">${conds.length ? '全部同时成立' : '未设：默认 2–11'}</span><span class="sp"></span><button type="button" class="cd-mini" data-act="addcardcond" data-i="${i}" data-side="${side}">＋ 条件</button></div>
          <div class="mg-btnlist">${rows || '<p class="dim" style="margin:2px 0">未设条件</p>'}</div></div>`;
      };
      const rows = rules.map((rr, i) => `<div class="mg-roundrule">
        <div class="cd-blockhead"><b>第 ${i + 1} 条</b><label class="cd-inline" title="* = 每轮；也可写 1、1,3、2-4">生效轮次 <input data-path="roundRules.${i}.rounds" value="${esc(rr.rounds || '*')}" style="width:72px"></label><span class="sp"></span>
          <button type="button" class="cd-mini quiet danger" data-act="delroundrule" data-i="${i}" title="删除这一轮的抽牌条件">删除这一轮</button></div>
        <div class="mg-condcols">${sideHTML(rr, i, 'player', '主角')}${sideHTML(rr, i, 'enemy', '敌人')}</div>
      </div>`).join('');
      return `<section class="card cd-section"><div class="cd-sechead"><h3>每轮抽牌条件 · 轮流抽牌 <small>每一轮分别控制主角 / 敌人抽到的牌点，不再只有“最大牌”</small></h3><span class="sp"></span><button type="button" class="cd-mini" data-act="addroundrule">＋ 加一轮</button></div>
        ${rows || '<p class="dim" style="margin:4px 0">还没有条件；未配置的轮次每张牌 2–11（A）随机。</p>'}
        <p class="fnote">每轮开局双方 <b>0 张</b>：点一次「要牌」= 一轮抽牌（你先 1 张，对手再 1 张）。同一轮按顺序命中第一条；主角和敌人各自的条件<b>全部同时成立</b>。条件类型：<b>每张最多</b>（每张 ≤ x）、<b>每张至少</b>（每张 ≥ x）、<b>最大牌正好是</b>（本轮最大一张 = x）、<b>最小牌正好是</b>（本轮最小一张 = x）、<b>指定某张</b>（指定本轮第 N 张 = x）。点数 <b>2–10</b>，<b>11=A</b>；J/Q/K 都算 10 点。例：主角“每张≤7 + 指定第 1 张=6”、敌人“每张≥8 + 每张≤10”。冲突条件保存时会报错；若玩家提前停牌导致“最大/最小/第 N 张”还没抽到，该条件不算满足。剧情杀改写也会在允许的点数范围内生成牌面。</p></section>`;
    }
    function outcomesSectionHTML(d) {
      const outs = Array.isArray(d.outcomes) ? d.outcomes : [];
      const rows = outs.map((o, i) => {
        const isVar = o.kind === 'var';
        const list = (isVar ? S.r.variables : S.r.switches) || [];
        const current = Number(o.target);
        const opts = list.filter(x => Number(x.id) >= 1).map(x => `<option value="${Number(x.id)}" ${Number(x.id) === current ? 'selected' : ''}>#${Number(x.id)} ${esc(x.name || '未命名')}</option>`).join('');
        return `<div class="mg-brow" style="cursor:default;align-items:flex-start;flex-wrap:wrap;gap:5px;padding:6px">
          <b>${i + 1}</b>
          <select data-path="outcomes.${i}.kind" data-rerender="1" title="条件来源"><option value="switch" ${!isVar ? 'selected' : ''}>开关</option><option value="var" ${isVar ? 'selected' : ''}>变量</option></select>
          <select data-path="outcomes.${i}.target" data-kind="number" title="条件对象" style="max-width:150px">${opts || '<option value="">（没有可用的开关/变量）</option>'}</select>
          ${isVar
            ? `<select data-path="outcomes.${i}.op" title="比较"><option value=">=" ${o.op === '>=' ? 'selected' : ''}>≥</option><option value=">" ${o.op === '>' ? 'selected' : ''}>&gt;</option><option value="<=" ${o.op === '<=' ? 'selected' : ''}>≤</option><option value="<" ${o.op === '<' ? 'selected' : ''}>&lt;</option><option value="=" ${o.op === '=' ? 'selected' : ''}>=</option><option value="!=" ${o.op === '!=' ? 'selected' : ''}>≠</option></select><input type="number" data-kind="number" data-path="outcomes.${i}.amount" value="${Number.isFinite(Number(o.amount)) ? Number(o.amount) : 0}" style="width:64px" title="比较值">`
            : `<select data-path="outcomes.${i}.value" data-kind="bool" title="开关状态"><option value="是" ${o.value !== false ? 'selected' : ''}>开</option><option value="否" ${o.value === false ? 'selected' : ''}>关</option></select>`}
          <label class="cd-inline" title="* = 每轮；也可写 1、1,3、2-4">轮次 <input data-path="outcomes.${i}.rounds" value="${esc(o.rounds || '*')}" style="width:64px"></label>
          <select data-path="outcomes.${i}.result" title="触发后锁定结果"><option value="win" ${o.result !== 'lose' ? 'selected' : ''}>必赢</option><option value="lose" ${o.result === 'lose' ? 'selected' : ''}>必输</option></select>
          <select data-path="outcomes.${i}.after" title="锁定结果后是否继续整局"><option value="continue" ${o.after === 'continue' ? 'selected' : ''}>继续游戏（按牌局逻辑）</option><option value="end" ${o.after !== 'continue' ? 'selected' : ''}>本轮后结束整局</option></select>
          <button type="button" class="cd-mini quiet danger" data-act="deloutcome" data-i="${i}" title="删除这条条件">×</button>
        </div>`;
      }).join('');
      return `<section class="card cd-section"><div class="cd-sechead"><h3>轮次结果条件 · 剧情杀 <small>每轮结算前判定；从上到下第一条命中生效</small></h3><span class="sp"></span><button type="button" class="cd-mini" data-act="addoutcome">＋ 加条件</button></div>
        <div class="mg-btnlist">${rows || '<p class="dim" style="margin:4px 0">还没有轮次条件。加一条后，满足条件的轮次可以锁定为必赢/必输。</p>'}</div>
        <p class="fnote">轮次写 <code>*</code> 表示每轮，也可写 <code>1</code>、<code>1,3</code>、<code>2-4</code>。触发时在本轮「每轮抽牌条件」允许的点数范围内改写牌面（尽量 21 对 20；范围逼仄时自动退到仍成立的组合）并走正常结算（仍办胜局/负局/筹码）；选「继续游戏」后照常检查整局结束，选「结束整局」则强制以该结果收尾。</p></section>`;
    }
    function portraitFields(area) {
      return `<div class="cd-grid bj-grid4">${Object.entries({ x: '中心 X', y: '中心 Y', w: '宽', h: '高' }).map(([key, label]) =>
        `<label class="cd-field"><span>${label} %</span><input type="number" data-kind="number" data-path="weak.click.${key}" data-preview="1" value="${Number(area[key])}" min="${key === 'x' || key === 'y' ? 0 : 3}" max="100" step="0.1"></label>`).join('')}</div>`;
    }
    function weakSectionHTML(d) {
      const w = d.weak;
      const ck = w.click || {};
      const buttons = d.screens.find(s => s.slot === 'playerTurn')?.buttons || [];
      const circles = buttons.filter(b => b.bind.type === 'break');
      const canExpose = ck.item || buttons.some(b => b.bind.type === 'weak');
      const explanation = circles.length
        ? '已设置 ' + circles.length + ' 处弱点。点击任意一处即可击破。' + (w.perRound ? '新一轮恢复信心和击破机会。' : '整局只触发一次。')
        : canExpose ? '通过干扰降低信心。信心归零后，按下方方式击破。'
        : '在立绘上框选区域，选择「弱点击破」即可直接触发。也可以选「独立事件」手写台词和技能。';
      const items = (w.items || []).map((it, i) => `<div class="mg-brow" style="cursor:default">
        <input data-path="weak.items.${i}.label" value="${esc(it.label)}" maxlength="20" placeholder="干扰名称，如 偷窥" style="flex:1;min-width:80px">
        <label class="cd-inline">信心伤害 <input type="number" data-kind="number" data-path="weak.items.${i}.damage" value="${Number(it.damage) || 1}" min="1" max="9" style="width:54px"></label>
        <button type="button" class="cd-mini quiet danger" data-act="delweakitem" data-i="${i}" title="删除这个干扰项">×</button>
      </div>`).join('');
      return `<section class="card cd-section"><div class="cd-sechead"><h3>弱点击破</h3><span class="sp"></span><button type="button" class="cd-mini" data-act="addweakitem">＋ 加干扰项</button></div>
        <p class="fnote">${explanation}</p>
        ${!canExpose && circles.some(b => /弱点暴露|信心归零待击破/.test(b.showIf)) ? '<p class="bj-notice">有按钮需要「弱点暴露」才显示，但还没有降低信心的操作。请添加干扰项并绑定立绘或按钮。</p>' : ''}
        <div class="cd-grid">
          <label class="cd-field"><span>击破次数</span><select data-path="weak.perRound" data-kind="bool" data-rerender="1"><option value="否" ${!w.perRound ? 'selected' : ''}>整局一次</option><option value="是" ${w.perRound ? 'selected' : ''}>每轮一次</option></select></label>
          <label class="cd-field"><span>对手信心上限</span><input type="number" data-kind="number" data-path="weak.confidenceMax" value="${Number(w.confidenceMax) || 3}" min="1" max="99"></label>
          <label class="cd-field"><span>击破后结果</span><select data-path="weak.breakResult" data-rerender="1"><option value="normal" ${w.breakResult === 'normal' ? 'selected' : ''}>继续牌局</option><option value="win" ${w.breakResult === 'win' ? 'selected' : ''}>直接判本轮胜利</option><option value="lose" ${w.breakResult === 'lose' ? 'selected' : ''}>直接判本轮失败</option></select></label>
          ${['win','lose'].includes(w.breakResult) ? `<label class="cd-field"><span>判定胜负后</span><select data-path="weak.after"><option value="continue" ${w.after === 'continue' ? 'selected' : ''}>结束本轮次（按锁定胜负结算，整局继续）</option><option value="end" ${w.after !== 'continue' ? 'selected' : ''}>直接结束整局</option></select></label>` : ''}
          ${circles.length ? '' : `<label class="cd-field"><span>信心归零后的击破方式</span><select data-rerender="1" data-path="weak.breakTrigger"><option value="auto" ${w.breakTrigger === 'auto' ? 'selected' : ''}>信心归零立即击破</option><option value="keyX" ${w.breakTrigger === 'keyX' ? 'selected' : ''}>按 X 键击破</option><option value="holdX" ${w.breakTrigger === 'holdX' ? 'selected' : ''}>长按 X 键击破</option><option value="clickX" ${w.breakTrigger === 'clickX' ? 'selected' : ''}>连续点击立绘区域击破</option></select></label>
          ${w.breakTrigger === 'holdX' ? `<label class="cd-field"><span>长按时间（毫秒）</span><input type="number" data-kind="number" data-path="weak.holdMs" value="${Number(w.holdMs) || 700}" min="200" max="3000" step="50"></label>` : ''}
          ${w.breakTrigger === 'clickX' ? `<label class="cd-field"><span>连续点击次数</span><input type="number" data-kind="number" data-path="weak.clicks" value="${Number(w.clicks) || 3}" min="1" max="9"></label>` : ''}`}
        </div>
        <div class="bj-tools"><button class="cd-mini acc" data-act="weak-region">框选立绘区域</button><button class="cd-mini" data-act="weak-layout">在牌桌放弱点圈</button>
        ${circles.map(b => `<button class="cd-mini" data-act="weak-edit" data-i="${buttons.indexOf(b)}">编辑「${esc(b.label)}」</button>`).join('')}
        <button class="cd-mini" data-act="bj-tab" data-key="pane" data-id="scripts" data-exposed>编辑暴露时的演出</button></div>
        <div class="mg-btnlist">${items || '<p class="dim" style="margin:4px 0">还没有干扰项。添加后可设为「立绘点击干扰」，也可绑到按钮。</p>'}</div>
        <div class="mg-clickblock">
          <div class="cd-blockhead"><b>点击对手立绘</b><span class="dim">在下面选一个干扰项，并框定对手立绘的点击区；游戏里点这个区域就会触发它</span><span class="sp"></span>
            ${S.placing === 'portrait' ? '<button type="button" class="cd-mini acc" data-act="cancelplace">取消选点</button>' : '<button type="button" class="cd-mini" data-act="placeportrait">在图上选点击区中心</button>'}</div>
          <div class="cd-grid">
            <label class="cd-field"><span>点击时使用的干扰项</span><select data-path="weak.click.item" data-preview="1"><option value="">不启用（只用按钮）</option>${(w.items || []).map(it => `<option value="${esc(it.id)}" ${it.id === ck.item ? 'selected' : ''}>${esc(it.label)}（信心 -${Number(it.damage) || 1}）</option>`).join('')}</select></label>
            <div class="cd-span3">${portraitFields(ck)}</div>
          </div>
        </div>
        <div class="mg-clickblock">${editor.eventEditor(d, 'broken')}</div></section>`;
    }
    function shellHTML() {
      const d = scheme();
      const header = `<div class="titlebar bj-tools"><a class="small" href="#/plugins/market">‹ 插件市场</a><h2>小游戏 · 21 点</h2><span class="tag" id="mgStateTag"></span>
          <span class="sp"></span><label><input type="checkbox" id="mgEnabled" ${S.enabled ? 'checked' : ''}> 在当前工程启用</label>
          <span class="dim" id="mgDirty" title="${S.r.migrated ? '旧击破技能已在草稿中转换为弱点击破事件。保存后更新工程。' : ''}"></span><button class="primary" id="mgSave" data-act="save">保存设置</button></div>
        <section class="card" id="bjSyntax" aria-label="21 点写法速查">${guide.html()}</section>
        <div class="bj-workviews">${editor.tabs()}${S.view === 'schemes' ? schemeTabsHTML() : ''}</div>`;
      if (S.view !== 'schemes') return header + editor.libraryHTML();
      if (d?.dark) return header + darkEditor.html(d);
      if (!d) return `${header}<section class="card mg-empty">
        <h3>从一场能玩的对局开始</h3><p>对手每轮查看并重排前三张牌。主角点击两次「看穿」，再点弱点圈使对手沉默，主角获得观星。</p>
        <button class="primary" data-act="example">使用「看穿」示例</button>
        <p class="dim">也可以新建空白方案，自带要牌、停牌、加倍和认输按钮。两种方案都能直接用默认牌桌。</p></section>`;
      const s = scr();
      const b = btn();
      const btnEditor = b?.style === 'portrait' ? regionEditorHTML(b, d) : b ? `<div class="mg-bedit" id="mgButtonEditor">
          <div class="cd-blockhead"><b>按钮 ${S.buttonIdx + 1} · ${esc(b.label || '按钮')}</b><span class="dim">${esc(bindingLabel(b))}</span><span class="sp"></span>
            <button type="button" class="cd-mini quiet danger" data-act="delbtn">删除</button></div>
          <div class="cd-grid">
            <label class="cd-field cd-span2"><span>按钮文字</span><input data-kind="str" data-preview="1" data-path="screens.${S.screenIdx}.buttons.${S.buttonIdx}.label" value="${esc(b.label)}" maxlength="20"></label>
            <label class="cd-field"><span>样式</span><select data-rerender="1" data-path="screens.${S.screenIdx}.buttons.${S.buttonIdx}.style"><option value="button" ${b.style === 'button' ? 'selected' : ''}>实心按钮</option><option value="circle" ${b.style === 'circle' ? 'selected' : ''}>圆圈</option><option value="hotspot" ${b.style === 'hotspot' ? 'selected' : ''}>透明热点</option></select></label>
            <label class="cd-inline" style="align-self:end;padding-bottom:5px">X% <input type="number" data-kind="number" data-preview="1" data-path="screens.${S.screenIdx}.buttons.${S.buttonIdx}.x" value="${Number(b.x)}" min="0" max="100" step="0.5" style="width:78px"></label>
            <label class="cd-inline" style="align-self:end;padding-bottom:5px">Y% <input type="number" data-kind="number" data-preview="1" data-path="screens.${S.screenIdx}.buttons.${S.buttonIdx}.y" value="${Number(b.y)}" min="0" max="100" step="0.5" style="width:78px"></label>
            ${b.style === 'circle' ? `<label class="cd-inline" title="直径按画面短边的百分比计算">直径 % <input type="number" data-kind="number" data-preview="1" data-path="screens.${S.screenIdx}.buttons.${S.buttonIdx}.h" value="${Number(b.h)}" min="3" max="100" step="0.5" style="width:78px"></label>` : `<label class="cd-inline" style="align-self:end;padding-bottom:5px">宽% <input type="number" data-kind="number" data-preview="1" data-path="screens.${S.screenIdx}.buttons.${S.buttonIdx}.w" value="${Number(b.w)}" min="3" max="100" step="0.5" style="width:78px"></label>
            <label class="cd-inline" style="align-self:end;padding-bottom:5px">高% <input type="number" data-kind="number" data-preview="1" data-path="screens.${S.screenIdx}.buttons.${S.buttonIdx}.h" value="${Number(b.h)}" min="3" max="100" step="0.5" style="width:78px"></label>
            `}
          </div>
          ${bindEditorHTML(b)}
          ${showEditorHTML(b)}
          ${b.bind.type === 'break' ? editor.eventEditor(d, 'broken') : ''}
          ${['break', 'script'].includes(b.bind.type) && stageEditor.current('portrait').value ? '<button type="button" class="cd-mini" data-act="redrawregion">改为立绘区域并保留事件</button>' : ''}
          <div class="mg-btnhed" style="margin-top:7px"><span class="dim">位置是按钮中心；点图重新选点：</span><button type="button" class="cd-mini" data-act="movebtn">在图上重新选位置</button></div>
        </div>` : '';
      const screenEditor = `<section class="card cd-section">
        <h3>进入画面时 <small>${esc(slotName(s.slot))} · ${esc(s.name)}</small></h3>
        <p class="fnote">切到这张画面时执行一次。每轮都要执行的内容写在「事件与台词 → 每轮开始」。</p>
        ${editor.imageTools('bjEnter')}
        <textarea id="bjEnter" class="bj-area" aria-label="进入画面时的剧本" data-lines="1" rows="4" maxlength="6000" placeholder="对手：请坐。">${esc(s.enter?.text ?? (s.lines || []).join('\n'))}</textarea>
      </section>`;
      return `${header}${editor.panes()}
        <div class="mg-shell ${S.pane === 'layout' ? 'bj-layout' : ''}"><div class="mg-left">
          ${S.pane === 'rules' ? `
          <section class="card cd-section"><h3>方案设定</h3> <div class="cd-grid">
            <label class="cd-field"><span>方案名（#小游戏 21点 后面写它）</span><input data-path="name" value="${esc(d.name)}" maxlength="30"></label>
            <label class="cd-field"><span>标题（左上角显示）</span><input data-path="title" value="${esc(d.title)}" maxlength="60"></label>
            <label class="cd-field"><span>对手显示名</span><input data-path="opponent" value="${esc(d.opponent)}" maxlength="30"></label>
          </div></section>
          ${editor.summaryHTML(d)}
          <section class="card cd-section"><h3>轮次、筹码与结束条件 <small>规则参数属于这套方案；事件里可写 轮数=4 之类覆盖本次</small></h3>${rulesHTML(d.rules)}
            <p class="fnote">默认结束顺序：先看目标筹码/破产/负局上限，再看是否打满轮数，最后按「打满轮数仍未结束」处理；中途认输/离开记为「中途退出」。全部数字都保存在方案里，不是插件常量。</p></section>
          ` : S.pane === 'advanced' ? roundRulesSectionHTML(d) + outcomesSectionHTML(d)
            : S.pane === 'loadout' ? editor.loadoutHTML(d)
            : S.pane === 'weak' ? weakSectionHTML(d)
            : S.pane === 'scripts' ? editor.scriptsHTML(d)
            : `
          ${btnEditor}
          <section class="card cd-section">
            <div class="bj-tools"><h3>当前画面 · ${esc(slotName(s.slot))}</h3><span class="sp"></span>
              ${d.screens.length > 1 ? '<button class="cd-mini quiet danger" data-act="delscreen">删除画面</button>' : ''}
            </div>
            <div class="cd-grid">
              <label class="cd-field"><span>画面名</span><input data-path="screens.${S.screenIdx}.name" value="${esc(s.name)}" maxlength="30"></label>
              <label class="cd-field cd-span2"><span>出现时机</span><select data-path="screens.${S.screenIdx}.slot" data-rerender="1">${D.slots.map(x => `<option value="${esc(x.id)}" ${x.id === s.slot ? 'selected' : d.screens.some(other => other.slot === x.id) ? 'disabled' : ''}>${esc(x.names[0])} · ${esc(x.desc || '')}</option>`).join('')}</select></label>
            </div>
            <p class="fnote">在牌桌预览上方选图。没有单独画面时，结算沿用对应的本轮画面，再回到玩家回合画面。</p>
            <details class="bj-extra"><summary>手写当前画面的背景</summary>
              <label class="cd-field"><span>背景图片 <small>留空跟随共用背景</small></span><input data-preview="1" data-path="screens.${S.screenIdx}.image" value="${esc(s.image || '')}" list="mgPictures" placeholder="#图片 图片名"></label>
            </details>
            <details class="bj-extra" ${stageEditor.current('portrait').value ? 'open' : ''}><summary>立绘大小与位置 · 整套方案</summary>${portraitFields(d.weak.click)}
              <p class="fnote">可拖动预览里的立绘，点击区跟随移动。弱点圈的位置单独调整。</p>
            </details>
          </section>
          ${screenEditor}`}
        </div>
        <aside class="mg-right">
          <section class="card cd-previewcard">
            <div class="bj-tools"><h3>牌桌预览</h3><span class="dim">${Number(S.screen.width)} × ${Number(S.screen.height)}</span><span class="sp"></span>
              ${S.pane !== 'layout' ? '<button class="cd-mini" data-act="bj-tab" data-key="pane" data-id="layout">编辑画面与按钮</button>' : ''}
            </div>
            ${screenSelectHTML(d)}
            <div id="bjLayerControls">${stageEditor.controls()}</div>
            <div class="bj-tools bj-frame-tools">${framing() ? '<button type="button" class="cd-mini acc" data-act="cancelplace">取消框选</button>' :
              `<select id="bjNewShape" aria-label="新区域形状">${shapeOptions(S.regionShape)}</select><button type="button" class="cd-mini acc" data-act="placeregion">＋ 框选立绘区域</button><small class="dim">框线仅编辑时可见</small>`}</div>
            <div id="mgPreviewBody"></div>
            ${S.pane === 'layout' ? `
            <div class="mg-btnhed" style="margin-top:8px"><h4>按钮与区域（${(s.buttons || []).length}）</h4><span class="sp"></span>
              ${framing() ? '' : S.placing ? '<button type="button" class="cd-mini acc" data-act="cancelplace">取消选点</button>' :
                `<button type="button" class="cd-mini" data-act="placebtn">＋ 放按钮</button>
                ${s.slot === 'playerTurn' ? '<button class="cd-mini acc" data-act="placebreak">＋ 弱点圈</button>' : ''}`}
            </div>
            <div class="mg-btnlist">${buttonListHTML(s)}</div>
            ` : ''}
          </section>
        </aside></div>
        <datalist id="mgPictures">${S.images.map(n => `<option value="#图片 ${esc(n)}"></option>`).join('')}</datalist>`;
    }

    function applyPath(el) {
      if (el.dataset.lines) {
        const s = scr(); if (!s) return;
        s.enter = { text: el.value }; s.lines = [];
        S.dirty = true; updateSaveLabel(); return;
      }
      if (!el.dataset.path) return;
      const path = el.dataset.path.split('.');
      let target = path[0] === 'library' ? S : scheme(); if (!target) return;
      for (let i = 0; i < path.length - 1; i++) target = target[path[i]];
      if (!target) return;
      const key = path[path.length - 1];
      let value = el.value;
      if (el.dataset.kind === 'number') value = Number(value);
      else if (el.dataset.kind === 'bool') value = value === '是';
      if (path[0] === 'library' && key === 'name') editor.renameRefs(el, path[1], target.name, value);
      target[key] = value;
      if (path[0] === 'dark' && key === 'name' && path.length === 4) {
        $('[data-act="dark-tab"].acc', main).textContent = value || '未命名';
      }
      if (path[0] === 'screens' && key === 'image') {
        delete target.hideBackground;
        $('#bjLayerControls', main).innerHTML = stageEditor.controls();
        guide.refresh();
      }
      if (path[0] === 'screens' && path.length === 3 && key === 'name') {
        $('#bjScreen', main).selectedOptions[0].textContent = slotName(target.slot) + ' · ' + value;
      }
      if (path[0] === 'weak' && key === 'item') { S.dirty = true; render(); return; }
      if (el.id === 'bjScript') {
        $('#bjConflicts', main).innerHTML = editor.conflicts(scheme(), value);
        const tab = $('.bj-hooks .acc', main);
        if (tab) tab.textContent = D.hooks[S.hook] + (value.trim() ? ' ●' : '');
      }
      if (path[0] === 'screens' && path[2] === 'buttons') {
        const b = btn();
        if (key === 'label' || key === 'showIf') {
          const list = $('.mg-right .mg-btnlist', main);
          if (list) list.innerHTML = buttonListHTML(scr());
        }
        if (key === 'style' || key === 'h') {
          if (b.style === 'circle') b.w = b.h;
          if (key === 'style') positionButton(b, b.x, b.y);
        }
        if (key === 'showIf') for (const item of main.querySelectorAll('[data-act="showpreset"]')) {
          item.classList.toggle('acc', showPresets[Number(item.dataset.i)][1] === value);
        }
      }
      // 条件来源从开关换成变量（或反过来）时，给目标编号补一个当前工程里存在的对象。
      if (path[0] === 'outcomes' && path.length === 3 && path[2] === 'kind') {
        const o = scheme().outcomes[Number(path[1])];
        if (o) {
          const list = (o.kind === 'var' ? S.r.variables : S.r.switches) || [];
          if (!list.some(x => Number(x.id) === Number(o.target))) o.target = Number((list.find(x => Number(x.id) >= 1) || {}).id) || 0;
          if (o.kind === 'var') { if (!o.op) o.op = '>='; if (!Number.isFinite(Number(o.amount))) o.amount = 0; }
          else if (o.value === undefined) o.value = true;
        }
      }
      // 按钮切换到「干扰/弱点」或「规则动作」时，自动补第一个可用项，避免空绑定。
      if (path[0] === 'screens' && path.length === 6 && path[4] === 'bind' && path[5] === 'type') {
        if (value === 'weak' && !target.item) { const it = ((scheme().weak && scheme().weak.items) || [])[0]; target.item = it ? it.id : ''; }
        if (value === 'rule' && !target.action) target.action = 'hit';
        if (value === 'script' && target.text == null) target.text = '';
      }
      if (path[0] === 'roundRules' && path.length === 5 && path[4] === 'kind' && value === 'exact') {
        const rr = scheme().roundRules[Number(path[1])], c = rr && rr[path[2]] && rr[path[2]][Number(path[3])];
        if (c && !Number.isFinite(Number(c.draw))) c.draw = 1;
      }
      if (path[0] === 'library' && key === 'kind') {
        const { name, id } = target;
        S.library.effects[Number(path[2])] = { ...D.types[value], id, name, kind: value };
      }
      if (path[0] === 'rules' || key === 'portrait' || (path[0] === 'library' && key === 'name')) guide.refresh();
      if (key === 'name') {
        if (path.length === 1) {
          guide.refresh();
          $('.cd-duel-tab.on', main).textContent = value || '未命名';
        } else if (path[0] === 'library') {
          $('.bj-entry.on strong', main).textContent = value || '未命名';
          $('.bj-library section h3', main).textContent = value || '未命名';
        }
      }
      S.dirty = true; updateSaveLabel();
      if (el.dataset.rerender) { render(); return; }
      if (el.dataset.preview) { renderPreview(); }
    }
    async function save() {
      if (S.saving || !S.r.canWrite) return;
      S.saving = true; $('.bj-editor', main).inert = true; updateSaveLabel(); const b = $('#mgSave', main); if (b) b.disabled = true;
      try {
        const res = await api('plugin/minigame-blackjack', { enabled: S.enabled, schemes: S.schemes, library: S.library });
        S.library = clone(res.library); S.schemes = clone(res.schemes || []); S.enabled = res.enabled; S.dirty = false; S.placing = '';
        try { S.r = await api('plugin/minigame-blackjack'); S.images = S.r.images || S.images; } catch { S.r.enabled = S.enabled; }
        S.saving = false;
        if (!b?.isConnected) return;
        fixSelection(); render();
        toast(S.enabled ? '方案已保存，插件已启用。' : '方案已保存（插件当前未启用）。');
      } catch (error) { S.saving = false; const panel = $('.bj-editor', main); if (panel) panel.inert = false; if (b) b.disabled = false; updateSaveLabel(); toast(error.message, true); }
    }

    async function clickAction(act, el) {
      if (act === 'dark-new') return addScheme('dark');
      if (act === 'dark-import') return darkEditor.importPack(data => addScheme('dark', data));
      if (act.startsWith('dark-')) return darkEditor.action(act, el);
      if (act.startsWith('layer-')) return stageEditor.action(act, el);
      if (el.hasAttribute('data-exposed')) S.hook = 'exposed';
      if (act.startsWith('bj-')) return editor.action(act, el);
      switch (act) {
        case 'copycmd': case 'syntax': case 'copy-syntax': return guide.action(act, el);
        case 'example': addScheme(true); break;
        case 'addscheme': addScheme(); break;
        case 'dupscheme': duplicateScheme(); break;
        case 'delscheme': await deleteScheme(); break;
        case 'pickscheme': S.sel = Number(el.dataset.i) || 0; S.screenIdx = 0; S.buttonIdx = -1; S.placing = ''; fixSelection(); render(); break;
        case 'addscreen': await addScreen(); break;
        case 'delscreen': await deleteScreen(); break;
        case 'addoutcome': addOutcome(); break;
        case 'deloutcome': deleteOutcome(Number(el.dataset.i) || 0); break;
        case 'addroundrule': addRoundRule(); break;
        case 'delroundrule': deleteRoundRule(Number(el.dataset.i) || 0); break;
        case 'addcardcond': addCardCond(Number(el.dataset.i) || 0, el.dataset.side); break;
        case 'delcardcond': deleteCardCond(Number(el.dataset.i) || 0, el.dataset.side, Number(el.dataset.j) || 0); break;
        case 'addweakitem': addWeakItem(); break;
        case 'delweakitem': deleteWeakItem(Number(el.dataset.i) || 0); break;
        case 'pickscreen': S.screenIdx = Number(el.dataset.i ?? el.value) || 0; S.buttonIdx = -1; S.placing = ''; render(); break;
        case 'placebtn': startPlace(); break;
        case 'placeregion': frameRegion(); break;
        case 'redrawregion': frameRegion(true); break;
        case 'region-icon': {
          const target = btn();
          const icon = await stageEditor.pick('区域图标');
          if (!icon || !el.isConnected || btn() !== target) return;
          target.icon = icon;
          target.iconSize ??= 80;
          S.dirty = true; render(); break;
        }
        case 'region-clear-icon':
          delete btn().icon; delete btn().iconSize;
          S.dirty = true; render(); break;
        case 'weak-region':
        case 'weak-edit':
        case 'weak-layout': {
          const index = scheme().screens.findIndex(s => s.slot === 'playerTurn');
          if (index < 0) return toast('请先在「画面与按钮」添加玩家回合画面。');
          if (act === 'weak-region') {
            if (scheme().screens[index].hidePortrait || !(scheme().screens[index].portrait || scheme().portrait)) {
              return toast('请先在「画面与按钮」为玩家回合选择立绘。');
            }
            S.screenIdx = index; S.buttonIdx = -1; frameRegion(); break;
          }
          if (act === 'weak-edit') {
            S.pane = 'layout'; S.screenIdx = index; S.buttonIdx = Number(el.dataset.i); S.placing = ''; render(); break;
          }
          if (scheme().screens[index].buttons.length >= 32) return toast('每张画面最多放 32 个按钮。');
          S.pane = 'layout'; S.screenIdx = index; startPlace('break'); break;
        }
        case 'placebreak': startPlace('break'); break;
        case 'showpreset':
          btn().showIf = showPresets[Number(el.dataset.i)][1];
          S.dirty = true; render();
          if (Number(el.dataset.i) >= 4) { const input = $('#bjShowIf', main); input.focus(); input.select(); }
          break;
        case 'placeportrait': startPortraitPlace(); break;
        case 'movebtn': if (btn()) { S.placing = 'move'; render(); } break;
        case 'cancelplace': S.placing = ''; render(); break;
        case 'pickbtn': S.buttonIdx = Number(el.dataset.i); S.placing = ''; render(); break;
        case 'delbtn': deleteButton(el.dataset.i != null ? Number(el.dataset.i) : S.buttonIdx); break;
        case 'save': await save(); break;
      }
    }
    function placeAt(clientX, clientY) {
      const stage = $('#mgStage', main), s = scr(); if (!stage || !s || !S.placing) return;
      const rect = stage.getBoundingClientRect();
      const px = Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100));
      const py = Math.max(0, Math.min(100, ((clientY - rect.top) / rect.height) * 100));
      if (S.placing === 'portrait') {
        const ck = scheme().weak.click, w = Number(ck.w) || 36, h = Number(ck.h) || 74;
        ck.x = Math.round(Math.max(w / 2, Math.min(100 - w / 2, px)) * 10) / 10;
        ck.y = Math.round(Math.max(h / 2, Math.min(100 - h / 2, py)) * 10) / 10;
        S.placing = ''; S.dirty = true; render();
      } else if (S.placing === 'break') {
        const weak = scheme().weak;
        const canExpose = weak.click.item || s.buttons.some(b => b.bind.type === 'weak');
        const b = { id: uniqueButtonId(), label: 'X', style: 'circle', w: 8, h: 8, bind: { type: 'break' },
          showIf: showPresets[canExpose ? 1 : 3][1] };
        positionButton(b, px, py);
        s.buttons.push(b); S.buttonIdx = s.buttons.length - 1;
        S.placing = ''; S.dirty = true; render();
      } else if (S.placing === 'new') {
        const a = newButtonAction(s.slot);
        const w = 14, h = 7;
        const used = new Set(s.buttons.map(x => x.label));
        let label = actionName(a); for (let n = 2; used.has(label); n++) label = actionName(a) + ' ' + n;
        const x = Math.round(Math.max(w / 2, Math.min(100 - w / 2, px)) * 10) / 10;
        const y = Math.round(Math.max(h / 2, Math.min(100 - h / 2, py)) * 10) / 10;
        s.buttons.push({ id: uniqueButtonId(), label, x, y, w, h, style: 'button', bind: { type: 'rule', action: a } });
        S.buttonIdx = s.buttons.length - 1; S.placing = ''; S.dirty = true; render();
      } else if (S.placing === 'move') {
        const b = btn(); if (!b) { S.placing = ''; render(); return; }
        positionButton(b, px, py);
        S.placing = ''; S.dirty = true; render();
      }
    }

    // 用画面百分比存坐标。拖动只更新被抓住的图层，松手才重绘属性栏。
    function bindDrag(root) {
      let drag;
      root.onpointerdown = event => {
        if (!S.r.canWrite || S.saving || !event.isPrimary || event.button !== 0) return;
        if (S.placing) {
          const stage = event.target.closest('#mgStage');
          if (framing() && stage) stageEditor.startRegion(event, stage, frameShape(), saveRegion);
          return;
        }
        const object = event.target.closest('.mg-hot, .bj-portrait, .mg-portrait-zone');
        if (!object) return;
        const stage = object.closest('#mgStage'), index = object.dataset.b;
        const data = index == null ? scheme().weak.click : scr().buttons[Number(index)];
        drag = { id: event.pointerId, object, data, index, startX: event.clientX, startY: event.clientY,
          x: data.x, y: data.y, rect: (object.closest('.bj-regions') || stage).getBoundingClientRect(), moved: false };
        object.setPointerCapture(event.pointerId);
      };
      root.onpointermove = event => {
        if (!drag || drag.id !== event.pointerId) return;
        const { object, data, index, x, y, startX, startY, rect } = drag;
        const dx = event.clientX - startX, dy = event.clientY - startY;
        if (!drag.moved && Math.hypot(dx, dy) < 4) return;
        drag.moved = true;
        positionButton(data, x + dx * 100 / rect.width, y + dy * 100 / rect.height);
        if (index != null) {
          object.style.left = data.x + '%'; object.style.top = data.y + '%';
        } else {
          for (const el of root.querySelectorAll('.bj-portrait-box, .mg-portrait-zone')) {
            el.style.left = (data.x - data.w / 2) + '%'; el.style.top = (data.y - data.h / 2) + '%';
          }
        }
      };
      root.onpointerup = root.onpointercancel = event => {
        if (!drag || drag.id !== event.pointerId) return;
        const { index, data, x, y, moved } = drag;
        drag = null;
        if (!moved) return;
        if (event.type === 'pointercancel') { data.x = x; data.y = y; renderPreview(); return; }
        if (index != null) { S.pane = 'layout'; S.buttonIdx = Number(index); }
        S.dirty = true; render();
      };
    }

    function bindRoot() {
      const root = $('.page.wide', main); if (!root) return;
      root.onclick = event => {
        const actEl = event.target.closest('[data-act]');
        if (actEl) { clickAction(actEl.dataset.act, actEl).catch(error => toast(error.message, true)); return; }
        if (S.r.canWrite && S.placing && event.target.closest('#mgStage')) { placeAt(event.clientX, event.clientY); return; }
        const hot = event.target.closest('.mg-hot');
        if (hot && scr()) { S.pane = 'layout'; S.buttonIdx = Number(hot.dataset.b); S.placing = ''; render(); }
      };
      const onEdit = event => {
        const el = event.target;
        if (el.id === 'bjScreen') { clickAction('pickscreen', el); return; }
        if (S.r.canWrite === false) return;
        if (el.id === 'bjNewShape') { S.regionShape = el.value; return; }
        if (el.matches('.bj-restore') && el.value) {
          editor.insertLine($('#' + el.dataset.target, main), el.value); el.value = ''; return;
        }
        if (el.id === 'mgEnabled') { S.enabled = el.checked; S.dirty = true; updateSaveLabel(); return; }
        applyPath(el);
      };
      // 输入时已经更新草稿。失焦时重复渲染会移除鼠标刚按下的快捷按钮。
      root.oninput = onEdit;
      for (const script of root.querySelectorAll('textarea')) script.onfocus = () => { script.dataset.placed = '1'; };
      bindDrag(root);
    }

    function render() {
      fixSelection();
      main.innerHTML = '<div class="page wide"><div class="bj-editor">' + shellHTML() + '</div></div>';
      if (S.schemes.length) renderPreview();
      updateSaveLabel();
      if (!S.r.canWrite) { $$('input,textarea,select,button', main).forEach(el => { if (el.id !== 'bjScreen' && !['bj-tab', 'bj-open', 'pickscreen', 'pickscheme', 'pickbtn', 'copycmd', 'syntax', 'copy-syntax'].includes(el.dataset.act)) el.disabled = true; }); }
      bindRoot();
    }
    render();
  })();
}
