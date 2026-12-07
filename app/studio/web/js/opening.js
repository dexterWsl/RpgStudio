'use strict';

async function viewOpening(main, data, selectedPage) {
  if (!data) main.innerHTML = '<div class="loading">正在读取游戏开场…</div>';
  const v = data || await api('opening');
  const dirs = { 2: '下', 4: '左', 6: '右', 8: '上' };
  const names = Object.fromEntries(v.maps.map(m => [m.id, m.name]));
  const locationText = point => names[point.map] ? `${names[point.map]}（${point.x}, ${point.y}）` : '未选择';
  const state = { stage: { ...v.stage }, handoff: { ...v.handoff }, pages: v.pages, enabled: v.enabled };
  let serial = Math.max(0, ...state.pages.map(p => p.id));
  let selected = state.pages.some(p => p.id === selectedPage) ? selectedPage : state.pages[0]?.id;
  const dirty = () => { S.dirty = true; };
  main.innerHTML = `<div class="page">
    <div class="titlebar"><h1>游戏开场</h1><span class="sp"></span>
      <button type="button" id="openingPlay">▶ 从开场试玩</button>
      <button type="button" class="primary" id="openingSave">保存开场</button></div>
    ${v.existing.length ? `<div class="card"><h2>起始地图上的自动事件</h2>
      <div class="edbar">${v.existing.map(x => `<a href="#/event/${x.map}/${x.id}/${x.page}">${esc(x.name || '事件 ' + x.id)} · 第 ${x.page + 1} 页</a>`).join('')}</div></div>` : ''}
    ${v.missing ? '<p class="err">配置中的开场事件已找不到。启用并添加开场页后可以重新生成。</p>' : ''}
    <div class="card">
      <label class="switch"><input type="checkbox" id="openingEnabled" ${state.enabled ? 'checked' : ''}>启用多页开场</label>
      <p id="openingDefault" class="dim">当前新游戏起点 ${esc(locationText(v.stage))}</p>
      <div class="fgrid" id="openingPoints">
        <span>开场地图</span><div class="folder-input"><span data-opening-point="stage"></span><button type="button" class="small" data-opening-pick="stage">在地图上选</button></div>
        <span>玩家接管位置</span><div class="folder-input"><span data-opening-point="handoff"></span><button type="button" class="small" data-opening-pick="handoff">在地图上选</button></div>
      </div>
    </div>
    <div class="card scdlg" id="openingPages">
      <div class="edbar" aria-label="开场页" id="openingTabs"></div>
      <div class="edbar">
        <button type="button" class="small" id="openingName">＋ 改名页</button>
        <button type="button" class="small" id="openingChoice">＋ 设置页</button>
        <button type="button" class="small" id="openingScene">＋ 演出页</button>
      </div>
      <div id="openingEdit"></div>
      ${writingHelp()}
    </div>
    <div id="openingError" role="alert"></div>
  </div>`;
  const directions = { 上: 8, 下: 2, 左: 4, 右: 6 };
  const points = () => {
    for (const key of ['stage', 'handoff']) {
      const point = state[key], facing = key === 'handoff' ? ' · 朝' + dirs[point.dir] : '';
      $(`[data-opening-point="${key}"]`, main).textContent = locationText(point) + facing;
    }
  };
  const tabs = $('#openingTabs', main), edit = $('#openingEdit', main);
  const active = () => state.pages.find(p => p.id === selected);
  function drawPages() {
    tabs.innerHTML = state.pages.map(p => `<button type="button" class="small ${p.id === selected ? 'primary' : ''}" aria-pressed="${p.id === selected}" data-opening-page="${p.id}"></button>`).join('');
    $$('[data-opening-page]', tabs).forEach((b, i) => { b.textContent = (i + 1) + ' · ' + (state.pages[i].title || '未命名'); });
    const p = active();
    if (!p) {
      edit.innerHTML = '<p class="dim">添加一页，开始写玩家设置或地图演出。</p>';
      return;
    }
    const i = state.pages.indexOf(p);
    edit.innerHTML = `<div class="edbar">
      <label>页名 <input data-opening-title maxlength="80" value="${esc(p.title)}"></label>
      <button type="button" class="small" data-opening-move="-1" ${i === 0 ? 'disabled' : ''}>前移</button>
      <button type="button" class="small" data-opening-move="1" ${i === state.pages.length - 1 ? 'disabled' : ''}>后移</button>
      <button type="button" class="small" data-opening-delete>删除此页</button>
    </div>
    <div class="edbar"><button type="button" class="small" data-opening-insert="scene">插入场景</button>
      <button type="button" class="small" data-opening-insert="transfer">插入传送</button></div>
    <textarea data-opening-text aria-label="这页的开场脚本" spellcheck="false" placeholder="写台词，或使用 #场景、#弹窗、#移动 等指令">${esc(p.text)}</textarea>`;
  }
  function toggle() {
    $('#openingPoints', main).style.display = state.enabled ? '' : 'none';
    $('#openingPages', main).hidden = !state.enabled;
    $('#openingDefault', main).hidden = state.enabled;
    $('#openingSave', main).disabled = !state.enabled && !v.enabled && !v.missing;
  }
  function add(title, text) {
    if (state.pages.length >= 20) { toast('开场最多 20 页', true); return; }
    const p = { id: ++serial, title, text };
    state.pages.push(p);
    selected = p.id;
    dirty();
    drawPages();
    $('[data-opening-text]', edit).focus();
  }
  $('#openingEnabled', main).onchange = e => { state.enabled = e.target.checked; dirty(); toggle(); };
  $$('[data-opening-pick]', main).forEach(b => b.onclick = async () => {
    const key = b.dataset.openingPick, point = state[key];
    const result = await transferDialog(point.map, {
      title: key === 'stage' ? '选择开场地图' : '选择玩家接管位置',
      coordinateOnly: key === 'stage',
      initial: { ...point, dir: dirs[point.dir] },
    });
    if (!result) return;
    state[key] = { map: result.id, x: result.x, y: result.y, dir: directions[result.dir] || point.dir };
    points();
    dirty();
  });
  tabs.onclick = e => {
    const b = e.target.closest('[data-opening-page]');
    if (b) { selected = Number(b.dataset.openingPage); drawPages(); }
  };
  edit.oninput = e => {
    const p = active();
    if (e.target.matches('[data-opening-title]')) {
      p.title = e.target.value;
      const tab = $(`[data-opening-page="${selected}"]`, tabs);
      tab.textContent = (state.pages.indexOf(p) + 1) + ' · ' + (p.title || '未命名');
    } else if (e.target.matches('[data-opening-text]')) p.text = e.target.value;
    dirty();
  };
  edit.onclick = async e => {
    const button = e.target.closest('button'), p = active(), i = state.pages.indexOf(p);
    if (!button || !p) return;
    if (button.hasAttribute('data-opening-delete')) {
      if (p.text.trim() && !await confirmDialog('删除开场页', '删除「' + p.title + '」？', '删除')) return;
      state.pages.splice(i, 1);
      selected = state.pages[Math.min(i, state.pages.length - 1)]?.id;
    } else if (button.dataset.openingMove) {
      const j = i + Number(button.dataset.openingMove);
      [state.pages[i], state.pages[j]] = [state.pages[j], state.pages[i]];
    } else {
      let line;
      if (button.dataset.openingInsert === 'scene') {
        const scene = await pickDialog('插入场景', 'lookup?kind=ce');
        if (scene) line = '#场景 ' + scene;
      } else if (button.dataset.openingInsert === 'transfer') {
        const result = await transferDialog(state.stage.map, { title: '演出传送到哪里' });
        if (result) line = transferLine(result);
      }
      if (!line || active() !== p) return;
      const ta = $('[data-opening-text]', edit), pos = ta.selectionStart;
      const before = p.text.slice(0, pos), after = p.text.slice(ta.selectionEnd);
      p.text = before + (before && !before.endsWith('\n') ? '\n' : '') + line + (after.startsWith('\n') ? '' : '\n') + after;
    }
    dirty();
    drawPages();
  };
  $('#openingName', main).onclick = () => {
    const fallback = v.hero.replace(/[|｜\r\n]/g, ' ').trim().slice(0, 120);
    add('主角改名', '#弹窗 请输入主角名称' + (fallback ? ' | 默认 ' + fallback : '') + '\n@请输入名称\n#改名 主角=@请输入名称');
  };
  $('#openingChoice', main).onclick = async () => {
    const variable = await pickNameOrCreate('难度保存到哪个变量', 'var');
    if (variable) add('难度设置', '请选择游戏难度。\n#选项 普通 | 简单 | 使用默认\n#1 #变量 ' + variable + ' = 1\n#2 #变量 ' + variable + ' = 0\n#3 #变量 ' + variable + ' = 1');
  };
  $('#openingScene', main).onclick = () => add('地图演出', '');
  $('#openingPlay', main).onclick = () => playGame({ skipTitle: true });
  $('#openingSave', main).onclick = async () => {
    if (!state.enabled && v.enabled && !await confirmDialog('停用多页开场', '将移除这个开场流程，并把玩家接管位置设为新的游戏起点。', '停用')) return;
    const page = $('.page', main);
    page.inert = true;
    const error = $('#openingError', main);
    error.className = '';
    error.textContent = '';
    try {
      const result = await api('opening/save', { ...state, revision: v.revision });
      if (!page.isConnected) return;
      S.dirty = false;
      if (S.project) S.project.start = result.view.stage;
      await viewOpening(main, result.view, selected);
      toast('开场已保存');
    } catch (err) {
      error.className = 'err';
      error.textContent = err.message;
      page.inert = false;
    }
  };
  points();
  drawPages();
  toggle();
  bindWritingHelp(main);
}
