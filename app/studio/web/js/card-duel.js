'use strict';
// 牌局·弱点：配置页面。左边排练牌局，右边在立绘预览图上点弱点位置。
// 配置的写盘、校验在 routes/plugins.js + core/card-duel.js；运行时在 web/card-duel-runtime.js。
const CD_PLUGIN_ID = 'RpgStudio_CardDuel';

function viewCardDuel(main) {
  main.innerHTML = '<div class="loading">正在读取牌局配置…</div>';
  return (async () => {
    let initial;
    try { initial = await api('plugin/card-duel'); }
    catch (error) { main.innerHTML = `<div class="empty">${esc(error.message)}</div>`; return; }
    if (route().name !== 'plugins' || route().a !== 'market' || route().b !== CD_PLUGIN_ID) return;

    const clone = value => JSON.parse(JSON.stringify(value));
    const S = {
      r: initial, enabled: !!initial.enabled, duels: clone(initial.duels || []), sel: 0, phase: 0, activeWeak: '', dirty: false, saving: false,
      screen: initial.screen || { width: 816, height: 624 },
    };
    const template = initial.template || { cards: [], deck: [], phases: [], name: '新牌局' };
    const images = initial.images || [];
    const uid = () => Math.max(0, ...S.duels.map(d => Number(d.id) || 0)) + 1;
    const uniqueName = base => {
      const taken = new Set(S.duels.map(d => d.name));
      if (!taken.has(base)) return base;
      for (let n = 2; ; n++) if (!taken.has(base + ' ' + n)) return base + ' ' + n;
    };
    // 只按当前工程返回的图片列表取，不假定任何作品/目录的命名习惯。
    const firstPortrait = () => images[0] || '';
    const draft = () => S.duels[S.sel] || null;

    function fixSelection() {
      if (!S.duels.length) { S.sel = 0; S.phase = 0; S.activeWeak = ''; return; }
      S.sel = Math.max(0, Math.min(S.sel, S.duels.length - 1));
      const d = draft();
      S.phase = Math.max(0, Math.min(S.phase, d.phases.length - 1));
      if (!weakRefValid(S.activeWeak, d)) S.activeWeak = '0:0';
    }
    function weakRefValid(ref, d) {
      const m = /^(\d+):(\d+)$/.exec(String(ref || '')); if (!m) return false;
      return Number(m[1]) === S.phase && !!d.phases[Number(m[1])]?.weakPoints?.[Number(m[2])];
    }

    function addDuel() {
      const d = clone(template);
      d.id = uid(); d.name = uniqueName(d.name || '新牌局');
      if (!d.title) d.title = d.name;
      if (d.phases?.[0] && !d.phases[0].portrait) d.phases[0].portrait = firstPortrait();
      if (!Array.isArray(d.phases) || !d.phases.length) {
        d.phases = [{ label: '强作镇定', portrait: firstPortrait(), line: '', threshold: 4, attack: 2, weakPoints: [{ label: '弱点', x: 50, y: 45 }] }];
      }
      S.duels.push(d); S.sel = S.duels.length - 1; S.phase = 0; S.activeWeak = '0:0'; S.dirty = true; render();
    }
    function duplicateDuel() {
      const d = draft(); if (!d) return;
      const c = clone(d); c.id = uid(); c.name = uniqueName(d.name + ' 副本');
      S.duels.push(c); S.sel = S.duels.length - 1; S.phase = 0; S.activeWeak = '0:0'; S.dirty = true; render();
    }
    async function deleteDuel() {
      const d = draft(); if (!d) return;
      if (!await confirmDialog('删除牌局', `将删除本地草稿「${d.name}」。保存后才会从工程里消失。`, '删除')) return;
      S.duels.splice(S.sel, 1); S.dirty = true; if (S.sel >= S.duels.length) S.sel = Math.max(0, S.duels.length - 1); S.phase = 0; fixSelection(); render();
    }
    function addPhase() {
      const d = draft(); if (!d) return;
      const old = d.phases[S.phase];
      d.phases.push({ label: '第 ' + (d.phases.length + 1) + ' 幕', portrait: old?.portrait || firstPortrait(), line: '', threshold: Math.min(20, (old?.threshold || 4) + 1), attack: Math.min(20, (old?.attack || 2) + 1), weakPoints: [{ label: '动摇的破绽', x: 50, y: 45 }] });
      S.phase = d.phases.length - 1; S.activeWeak = S.phase + ':0'; S.dirty = true; render();
    }
    async function deletePhase() {
      const d = draft(); if (!d) return;
      if (d.phases.length <= 1) { toast('至少保留一幕立绘'); return; }
      if (!await confirmDialog('删除这一幕？', `「${d.phases[S.phase].label}」以及它的大弱点会从草稿里删除。`, '删除')) return;
      d.phases.splice(S.phase, 1); S.phase = Math.max(0, Math.min(S.phase, d.phases.length - 1)); S.activeWeak = S.phase + ':0'; S.dirty = true; render();
    }
    function addWeak() {
      const d = draft(); const p = d.phases[S.phase];
      if (p.weakPoints.length >= 4) { toast('每一幕最多 4 个弱点'); return; }
      p.weakPoints.push({ label: '弱点 ' + (p.weakPoints.length + 1), x: 50, y: 55 });
      S.activeWeak = S.phase + ':' + (p.weakPoints.length - 1); S.dirty = true; render();
    }
    function deleteWeak(i) {
      const p = draft().phases[S.phase];
      if (p.weakPoints.length <= 1) { toast('每一幕至少保留 1 个弱点'); return; }
      p.weakPoints.splice(i, 1); S.activeWeak = S.phase + ':0'; S.dirty = true; render();
    }
    function addCard() {
      const d = draft(); if (d.cards.length >= 24) { toast('最多 24 种牌'); return; }
      let n = 1; const ids = new Set(d.cards.map(c => c.id)); while (ids.has('c' + n)) n++;
      const id = 'c' + n;
      d.cards.push({ id, name: '新卡牌', cost: 1, pressure: 1, shield: 0, draw: 0, text: '干扰：点击对方立绘，动摇 +1。' });
      d.deck.push(id); S.dirty = true; render();
    }
    function deleteCard(i) {
      const d = draft(), id = d.cards[i]?.id; if (!id) return;
      d.cards.splice(i, 1); d.deck = d.deck.filter(x => x !== id); S.dirty = true; render();
    }
    function sampleCards() {
      const d = draft();
      d.cards = clone(template.cards || []); d.deck = clone(template.deck || []);
      S.dirty = true; render();
    }
    function rebuildDeck() {
      const d = draft(); if (!d) return;
      const counts = {};
      $$('[data-deckcount]', main).forEach(el => { counts[el.dataset.deckcount] = Math.max(0, Math.min(60, Number(el.value) || 0)); });
      d.deck = d.cards.flatMap(c => Array(counts[c.id] || 0).fill(c.id));
    }

    function updateInfo() {
      const d = draft(); if (!d) return;
      const tab = $(`[data-act="pickduel"][data-i="${S.sel}"]`, main); if (tab) tab.textContent = d.name || '未命名牌局';
      const code = $('#cdCommand', main);
      if (code) code.textContent = '#插件 RpgStudio_CardDuel start' + (d.name ? '（' + d.name + '）' : '');
      const deck = $('#cdDeckSummary', main);
      if (deck) deck.textContent = `牌组共 ${d.deck.length} 张 · 手牌上限 ${d.handSize} · 能量 ${d.energy} · 集中力 ${d.maxFocus}`;
      const save = $('#cdSave', main); if (save) save.textContent = S.saving ? '保存中…' : (S.enabled ? '保存并启用' : '保存设置');
    }

    function stageHTML() {
      const d = draft(); if (!d) return '';
      const p = d.phases[S.phase]; if (!p) return '';
      const validImage = images.includes(p.portrait);
      const points = (p.weakPoints || []).map((w, j) => {
        const sel = S.activeWeak === `${S.phase}:${j}`;
        return `<span class="cd-hot ${sel ? 'sel' : ''}" style="left:${Number(w.x) || 0}%;top:${Number(w.y) || 0}%"><b>X</b><i>${esc(w.label || '弱点')}</i></span>`;
      }).join('');
      return `${p.portrait && validImage ? `<img src="${img('pictures', p.portrait)}" alt="${esc(p.portrait)}" draggable="false">` : `<div class="cd-missing">${p.portrait ? '找不到立绘：' + esc(p.portrait) : '还没有选择立绘'}</div>`}
        ${points}
        <div class="cd-stagebar"><span>第 ${S.phase + 1} 幕 · ${esc(p.label)}</span><span>在图像上点任意位置 → 放下选中的弱点</span></div>`;
    }
    function tabsHTML() {
      const d = draft(); if (!d) return '';
      return d.phases.map((p, i) => `<button type="button" class="cd-ptab ${i === S.phase ? 'on' : ''}" data-act="showphase" data-i="${i}">${i + 1} · ${esc(p.label)}</button>`).join('');
    }
    function renderPreview() {
      const host = $('#cdPreviewBody', main); if (!host) return;
      const d = draft(); if (!d) { host.innerHTML = ''; return; }
      const p = d.phases[S.phase];
      const active = /^(\d+):(\d+)$/.exec(S.activeWeak || '');
      const aw = active && p.weakPoints[Number(active[2])];
      host.innerHTML = `<div class="cd-stage" id="cdStage" style="--cd-screen:${Number(S.screen.width) || 816} / ${Number(S.screen.height) || 624}" title="点击立绘坐标，把选中的弱点放到那里">${stageHTML()}</div>
        <div class="cd-ptabs">${tabsHTML()}</div>
        <p class="dim cd-previewhint">${aw ? `当前选中：<b>${esc(aw.label || '弱点')}</b>（X ${Number(aw.x).toFixed(1)}% · Y ${Number(aw.y).toFixed(1)}%）——可直接在图上点选新位置` : '先在左侧点「选点」，再在预览图上点任意位置。'}</p>
        <p class="dim cd-previewnote">预览按当前工程画面 ${Number(S.screen.width) || 816}×${Number(S.screen.height) || 624}；弱点是画面坐标百分比，实际游戏里同一比例落在立绘同一位置。</p>`;
    }

    function phaseHTML(d, p, i) {
      const weak = p.weakPoints.map((w, j) => {
        const active = S.activeWeak === `${i}:${j}`;
        return `<div class="cd-weak ${active ? 'sel' : ''}">
          <button type="button" class="cd-weakpick" data-act="pickweak" data-i="${i}" data-j="${j}" title="选中这个弱点，然后在右侧预览里点击定位">选点</button>
          <input type="text" data-path="phases.${i}.weakPoints.${j}.label" value="${esc(w.label)}" aria-label="弱点名称" placeholder="弱点名称">
          <label class="cd-inline">X <input type="number" data-path="phases.${i}.weakPoints.${j}.x" value="${Number(w.x)}" min="0" max="100" step="0.5"></label>
          <label class="cd-inline">Y <input type="number" data-path="phases.${i}.weakPoints.${j}.y" value="${Number(w.y)}" min="0" max="100" step="0.5"></label>
          <button type="button" class="cd-mini quiet" data-act="delweak" data-j="${j}" title="删除这个弱点">×</button>
        </div>`;
      }).join('');
      return `<section class="cd-phase ${i === S.phase ? 'active' : ''}" data-phase="${i}">
        <div class="cd-blockhead"><b>第 ${i + 1} 幕</b><span class="dim">${esc(p.label)}</span><span class="sp"></span>
          <button type="button" class="cd-mini ${i === S.phase ? 'acc' : ''}" data-act="showphase" data-i="${i}">在右侧预览</button>
          <button type="button" class="cd-mini quiet danger" data-act="delphase">删除</button></div>
        <div class="cd-grid">
          <label class="cd-field"><span>幕标签</span><input data-path="phases.${i}.label" value="${esc(p.label)}" maxlength="20"></label>
          <label class="cd-field cd-span2"><span>立绘（img/pictures 下，不带扩展名）</span><input data-path="phases.${i}.portrait" value="${esc(p.portrait)}" list="cdPortraitChoices" placeholder="从当前工程的图片里选择"></label>
          <label class="cd-field"><span>动摇门槛（打几次干扰）</span><input type="number" data-path="phases.${i}.threshold" value="${Number(p.threshold)}" min="1" max="20"></label>
          <label class="cd-field"><span>反驳伤害（回合结束扣集中力）</span><input type="number" data-path="phases.${i}.attack" value="${Number(p.attack)}" min="0" max="20"></label>
          <label class="cd-field cd-span3"><span>这一幕的台词</span><textarea data-path="phases.${i}.line" rows="2" maxlength="180">${esc(p.line)}</textarea></label>
        </div>
        <div class="cd-weaktray"><span class="cd-label">弱点标记 <small>（先点左侧「选点」，再在右侧预览图上点任意位置；透明描边，不遮住立绘）</small></span>
          <div class="cd-weaks">${weak}</div>
          <button type="button" class="cd-mini" data-act="addweak">＋ 添加弱点</button></div>
      </section>`;
    }

    function cardHTML(c, i, count) {
      return `<div class="cd-cardrow">
        <div class="cd-cardmain">
          <label class="cd-field"><span>牌名</span><input data-path="cards.${i}.name" value="${esc(c.name)}" maxlength="20"></label>
          <label class="cd-field cd-num"><span>费用</span><input type="number" data-path="cards.${i}.cost" value="${Number(c.cost)}" min="0" max="9"></label>
          <label class="cd-field cd-num"><span>干扰</span><input type="number" data-path="cards.${i}.pressure" value="${Number(c.pressure)}" min="0" max="9"></label>
          <label class="cd-field cd-num"><span>护盾</span><input type="number" data-path="cards.${i}.shield" value="${Number(c.shield)}" min="0" max="30"></label>
          <label class="cd-field cd-num"><span>抽牌</span><input type="number" data-path="cards.${i}.draw" value="${Number(c.draw)}" min="0" max="4"></label>
          <label class="cd-field cd-num"><span>张数</span><input type="number" data-deckcount="${esc(c.id)}" value="${count}" min="0" max="60"></label>
          <button type="button" class="cd-mini quiet danger" data-act="delcard" data-i="${i}" title="删除这种牌">×</button>
        </div>
        <label class="cd-field"><span>说明（空白会自动写成效果）</span><textarea data-path="cards.${i}.text" rows="1" maxlength="100">${esc(c.text || '')}</textarea></label>
      </div>`;
    }

    function shellHTML() {
      const d = draft();
      const tabs = `<div class="cd-duels card">
        <span class="cd-label">牌局</span>${S.duels.map((x, i) => `<button type="button" class="cd-duel-tab ${i === S.sel ? 'on' : ''}" data-act="pickduel" data-i="${i}">${esc(x.name || '未命名')}</button>`).join('')}
        <span class="sp"></span>
        <button type="button" class="cd-mini" data-act="addduel">＋ 新建</button>
        <button type="button" class="cd-mini" data-act="dupeduel" ${d ? '' : 'disabled'}>复制</button>
        <button type="button" class="cd-mini quiet danger" data-act="delduel" ${d ? '' : 'disabled'}>删除</button>
      </div>`;
      const guide = `<div class="card cd-guide">
        <div class="cd-pipeline"><b>①</b> 选「干扰」牌 → <b>②</b> 点对方立绘 → <b>③</b> 动摇满后立绘上出现 <b class="cd-x">X</b> 弱点 → <b>④</b> 按 X 键或点 X 击破 → <b>⑤</b> 更换下一幕立绘。</div>
        <div class="cd-guidefoot"><span>回合结束会受到对手反驳（扣集中力）；归0就输。</span><span id="cdDeckSummary"></span></div>
      </div>`;
      if (!d) {
        main.innerHTML = pluginPage('market', `<div class="crumbs"><a href="#/plugins/market">插件市场</a><span>›</span><span>牌局·弱点</span></div>
          <div class="titlebar"><h2>牌局·弱点</h2><span class="tag">未启用</span></div>${guide}
          <div class="card cd-empty"><h3>还没有牌局</h3><p class="dim">新建一场牌局，选择对手立绘的阶段和弱点位置，再用 <code>#插件 RpgStudio_CardDuel start（牌局名）</code> 在事件里开始。</p><button type="button" class="primary" data-act="addduel">＋ 新建第一场牌局</button></div>`);
        return;
      }
      const phases = d.phases.map((p, i) => phaseHTML(d, p, i)).join('');
      const cards = d.cards.map((c, i) => cardHTML(c, i, d.deck.filter(id => id === c.id).length)).join('');
      const named = initial.variables.filter(v => v.name);
      const varHint = named.length ? `已有的变量可直接填编号；当前这些可用：${named.slice(0, 6).map(v => '#' + v.id + ' ' + esc(v.name)).join('、')}${named.length > 6 ? '…' : ''}` : '0 = 不写入结果变量。';
      const emptyVar = initial.variables.find(v => !v.name)?.id;
      main.innerHTML = pluginPage('market', `<div class="crumbs"><a href="#/plugins/market">插件市场</a><span>›</span><span>牌局·弱点</span></div>
        <div class="titlebar"><h2>牌局·弱点</h2><span class="tag ${S.r.enabled ? 'acc' : ''}">${S.r.enabled ? (S.r.issue ? esc(S.r.issue) : '已启用') : '未启用'}</span>
          <span class="dim">打牌干扰、立绘弱点标记、按 X 击破换立绘。支持 RPG Maker MZ。</span></div>
        ${guide}
        <label class="cd-enabled"><input type="checkbox" id="cdEnabled" ${S.enabled ? 'checked' : ''}> <b>在工程里启用「牌局·弱点」</b><span class="dim">保存后会安装或更新 <code>js/plugins/${CD_PLUGIN_ID}.js</code>${S.r.enabled ? '' : '（当前没有启用）'}。</span></label>
        <div class="cd-actions"><button type="button" class="primary" id="cdSave" data-act="save" ${S.saving ? 'disabled' : ''}>${S.enabled ? '保存并启用' : '保存设置'}</button><span class="dim">${S.dirty ? '有未保存的修改' : '未改动的草稿'}</span></div>
        ${tabs}
        <div class="cd-shell">
          <div class="cd-left">
            <section class="card cd-section"><h3>牌局设定</h3>
              <div class="cd-grid">
                <label class="cd-field"><span>牌局名称（指令里用的名字）</span><input data-path="name" value="${esc(d.name)}" maxlength="40"></label>
                <label class="cd-field"><span>标题（左上角显示）</span><input data-path="title" value="${esc(d.title)}" maxlength="60"></label>
                <label class="cd-field"><span>对手名</span><input data-path="opponent" value="${esc(d.opponent)}" maxlength="30"></label>
                <label class="cd-field"><span>结果变量（1 胜利 / -1 失败；0 不写入）</span><input type="number" data-path="resultVariable" value="${Number(d.resultVariable)}" min="0" max="9999" title="${esc(varHint)}"></label>
                <label class="cd-field"><span>集中力上限</span><input type="number" data-path="maxFocus" value="${Number(d.maxFocus)}" min="5" max="99"></label>
                <label class="cd-field"><span>每回合能量</span><input type="number" data-path="energy" value="${Number(d.energy)}" min="1" max="9"></label>
                <label class="cd-field"><span>手牌上限</span><input type="number" data-path="handSize" value="${Number(d.handSize)}" min="3" max="8"></label>
                <label class="cd-field cd-span2"><span>开场白（可选）</span><input data-path="opening" value="${esc(d.opening)}" maxlength="240"></label>
                <label class="cd-field"><span>胜利台词</span><input data-path="winText" value="${esc(d.winText)}" maxlength="240"></label>
                <label class="cd-field"><span>失败台词</span><input data-path="loseText" value="${esc(d.loseText)}" maxlength="240"></label>
              </div>
              <p class="fnote">${emptyVar ? '有未命名的空变量，例如 #' + emptyVar + '。' : ''}${esc(varHint)}</p>
            </section>
            <section class="card cd-section"><div class="cd-sechead"><h3>立绘阶段 <small>每一幕一张立绘；击破弱点后换下一张</small></h3><span class="sp"></span><button type="button" class="cd-mini" data-act="addphase">＋ 加一幕</button></div>
              ${phases}
            </section>
            <section class="card cd-section"><div class="cd-sechead"><h3>牌组 <small>压力 &gt;0 是干扰牌，要先选牌再点立绘；其余牌立即生效</small></h3><span class="sp"></span><button type="button" class="cd-mini quiet" data-act="samplecards">换回示例牌组</button><button type="button" class="cd-mini" data-act="addcard">＋ 加一张牌</button></div>
              <div class="cd-cards">${cards}</div>
              <p class="fnote">「张数」是这种牌在牌组里的数量。每回合会把上回合没打出的牌洗回牌堆；抽牌堆耗尽时重洗弃牌堆。</p>
            </section>
          </div>
          <aside class="cd-right">
            <section class="card cd-previewcard"><h3>立绘 · 弱点预览</h3><div id="cdPreviewBody"></div></section>
            <section class="card cd-cmd"><h3>在事件里开始</h3><code id="cdCommand"></code>
              <p class="dim">把这一行写进事件页。不写牌局名会用第一场。</p>
              <p class="dim">结束后，结果变量 = <b>1</b>（全部击破）或 <b>-1</b>（认输/集中力归零）。开始时会先归零。</p>
              <p class="dim">安装后在试玩/导出中加载；文件 <code>${CD_PLUGIN_ID}.js</code> 会随工程保存。</p>
            </section>
            <section class="card cd-caveat"><h3>玩法小抄</h3>
              <ul><li>点干扰牌后，点右侧对手立绘任意位置：每张牌增加对应「动摇」。点错位置也生效；立绘上会留下「动摇」标记。</li>
                <li>动摇满了，真正的弱点会用 <b class="cd-x">X</b> 圈在立绘上。按键盘 <kbd>X</kbd> 或点击 X 圈即可击破并换立绘。</li>
                <li>「结束回合」后对手反驳：伤害先由护盾抵消，余下扣集中力；然后抽新手牌。</li>
                <li>「认输 / 离开」算失败。点击任意处离开结算画面。</li></ul>
            </section>
            <section class="card cd-files"><h3>保存到哪里</h3><p class="dim">配置存 <code>data/System.json → rpgStudioCardDuels</code>；启用时安装 <code>js/plugins/${CD_PLUGIN_ID}.js</code>，不覆盖工程原有插件。</p></section>
          </aside>
        </div>
        <datalist id="cdPortraitChoices">${images.map(n => `<option value="${esc(n)}"></option>`).join('')}</datalist>`);
    }

    function markDirty() { S.dirty = true; }
    function refreshStateLabels() {
      const save = $('#cdSave', main); if (save) save.textContent = S.saving ? '保存中…' : (S.enabled ? '保存并启用' : '保存设置');
    }

    async function save() {
      if (S.saving) return;
      S.saving = true; refreshStateLabels();
      const saveBtn = $('#cdSave', main); if (saveBtn) saveBtn.disabled = true;
      try {
        const res = await api('plugin/card-duel', { enabled: S.enabled, duels: S.duels });
        S.duels = clone(res.duels); S.enabled = res.enabled; S.dirty = false;
        try { S.r = await api('plugin/card-duel'); } catch { S.r.enabled = S.enabled; S.r.issued = ''; S.r.active = S.enabled; }
        S.saving = false;
        toast(S.enabled ? '牌局已保存，插件已启用。' : '牌局已保存（插件当前未启用）。');
        render();
      } catch (error) {
        S.saving = false; if (saveBtn) saveBtn.disabled = false; refreshStateLabels(); toast(error.message, true);
      }
    }

    function applyPreviewClick(event) {
      const stage = event.target.closest('#cdStage'); if (!stage) return;
      const d = draft(), p = d?.phases?.[S.phase]; if (!p) return;
      let ref = /^(\d+):(\d+)$/.exec(S.activeWeak || '');
      if (!ref || Number(ref[1]) !== S.phase) { S.activeWeak = S.phase + ':0'; ref = null; }
      const j = Number((ref || [0, S.phase, '0'])[2]);
      const w = p.weakPoints[j]; if (!w) { toast('先在左边添加一个弱点，再点预览定位'); return; }
      const rect = stage.getBoundingClientRect();
      const x = Math.max(0, Math.min(100, ((event.clientX - rect.left) / rect.width) * 100));
      const y = Math.max(0, Math.min(100, ((event.clientY - rect.top) / rect.height) * 100));
      w.x = Math.round(x * 10) / 10; w.y = Math.round(y * 10) / 10;
      const xi = $(`[data-path="phases.${S.phase}.weakPoints.${j}.x"]`, main), yi = $(`[data-path="phases.${S.phase}.weakPoints.${j}.y"]`, main);
      if (xi) xi.value = w.x; if (yi) yi.value = w.y;
      markDirty(); renderPreview(); updateInfo();
    }

    async function clickAction(act, el, event) {
      switch (act) {
        case 'addduel': addDuel(); break;
        case 'dupeduel': duplicateDuel(); break;
        case 'delduel': await deleteDuel(); break;
        case 'pickduel': S.sel = Number(el.dataset.i) || 0; S.phase = 0; S.activeWeak = '0:0'; render(); break;
        case 'addphase': addPhase(); break;
        case 'delphase': await deletePhase(); break;
        case 'showphase': S.phase = Number(el.dataset.i) || 0; S.activeWeak = S.phase + ':0'; render(); break;
        case 'pickweak': S.activeWeak = (Number(el.dataset.i) || 0) + ':' + (Number(el.dataset.j) || 0); S.phase = Number(el.dataset.i) || 0; render(); break;
        case 'addweak': addWeak(); break;
        case 'delweak': deleteWeak(Number(el.dataset.j) || 0); break;
        case 'addcard': addCard(); break;
        case 'delcard': deleteCard(Number(el.dataset.i) || 0); break;
        case 'samplecards': sampleCards(); break;
        case 'save': await save(); break;
      }
    }

    function bindRoot() {
      // 只挂在本页自己的 .page.wide 上。路由切走后这个节点会被替换，旧的点击/输入处理不会留在 main 上。
      const root = $('.page.wide', main); if (!root) return;
      root.onclick = event => {
        if (S.r.canWrite === false) return;
        if (event.target.closest('#cdStage')) { applyPreviewClick(event); return; }
        const el = event.target.closest('[data-act]'); if (!el) return;
        clickAction(el.dataset.act, el, event).catch(error => toast(error.message, true));
      };
      root.oninput = event => {
        if (S.r.canWrite === false) return;
        const el = event.target;
        if (el.id === 'cdEnabled') { S.enabled = el.checked; markDirty(); refreshStateLabels(); return; }
        if (el.dataset.deckcount) { rebuildDeck(); markDirty(); updateInfo(); return; }
        if (!el.dataset.path) return;
        const path = el.dataset.path.split('.'), d = draft(); if (!d) return;
        let target = d; for (let i = 0; i < path.length - 1; i++) target = target[path[i]];
        target[path[path.length - 1]] = el.type === 'number' ? Number(el.value || 0) : el.value;
        markDirty(); updateInfo(); renderPreview();
      };
    }

    function render() {
      fixSelection();
      shellHTML();
      const d = draft();
      if (S.duels.length) {
        renderPreview(); updateInfo();
      }
      if (!S.r.canWrite) { $$('input,textarea,select,button', main).forEach(el => { if (!el.closest('.crumbs')) el.disabled = true; }); }
      bindRoot();
    }

    render();
  })();
}
