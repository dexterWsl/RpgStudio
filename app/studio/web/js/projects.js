'use strict';
// 工程：顶栏切换、工程列表、导入游戏（上传 zip / 本机文件夹）
let PROJ = null;   // 工程列表（没开工程列表的服务里是 null）
async function loadProjects() {
  try { PROJ = await api('projects'); } catch { PROJ = null; }
  drawProjSwitch();
  return PROJ;
}
function drawProjSwitch() {
  const P = S.project;
  const box = $('#proj');
  if (!box) return;
  const label = '<span class="gamepick-k">游戏</span>';
  if (!PROJ) {
    box.innerHTML = P ? `${label}<strong class="gamepick-name" title="${esc(P.gameDir || '')}">${esc(P.title)}</strong>` : `${label}<strong class="gamepick-name">还没有游戏</strong>`;
    return;
  }
  const cur = PROJ.current || '';
  box.innerHTML = `${label}<select id="gamePick" aria-label="选择游戏" title="${esc(P ? P.gameDir : '')}">
    ${PROJ.list.map(p => `<option value="${esc(p.id)}" ${p.id === cur ? 'selected' : ''} ${p.ok ? '' : 'disabled'}>${esc(p.name)}${p.ok ? '' : '（打不开）'}</option>`).join('')}
    <option value="__manage">管理工程…</option>
    <option value="__import">导入游戏…</option>
  </select>`;
  const sel = $('#gamePick', box);
  sel.onchange = () => {
    const v = sel.value;
    if (v === '__manage' || v === '__import') {
      sel.value = cur;
      location.hash = v === '__import' ? '#/projects/import' : '#/projects';
      return;
    }
    if (v !== cur) switchProject(v);
  };
}
async function switchProject(id) {
  if (S.dirty && !confirm('改的台词还没保存，确定切换工程？')) return;
  try { await api('projects/use', { id }); S.dirty = false; location.hash = '#/progress'; location.reload(); }
  catch (e) { toast(e.message, true); }
}
const fmtBytes = n => (n >= 1073741824 ? (n / 1073741824).toFixed(1) + ' GB' : n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');
// 上传一个文件（带进度）：XMLHttpRequest 才拿得到上传进度
function uploadFile(url, file, onProgress) {
  return new Promise((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open('POST', url);
    x.setRequestHeader('content-type', 'application/octet-stream');
    if (S.project && S.project.projectKey) x.setRequestHeader('x-studio-project', S.project.projectKey);
    x.upload.onprogress = e => { if (e.lengthComputable && onProgress) onProgress(e.loaded / e.total); };
    x.onload = () => {
      if (x.status === 401) { location.href = '/login'; return reject(new Error('需要登录')); }
      let j = null; try { j = JSON.parse(x.responseText); } catch { }
      if (x.status >= 200 && x.status < 300 && j) resolve(j); else reject(new Error((j && j.error) || '上传失败（' + x.status + '）'));
    };
    x.onerror = () => reject(new Error('网络断了，上传没完成'));
    x.send(file);
  });
}

async function viewProjects(main, sub) {
  main.innerHTML = '<div class="loading">正在读取工程…</div>';
  const v = await loadProjects();
  if (!v) { main.innerHTML = '<div class="page"><div class="empty">这个服务没有打开工程列表。</div></div>'; return; }
  const cur = v.list.find(p => p.id === v.current);
  main.innerHTML = `<div class="page">
    <div class="titlebar"><h1>选择游戏</h1><span class="dim">打开已有游戏，或导入你自己的 RPG Maker MZ / MV 文件夹</span></div>
    ${v.lighthouseExample ? `<div class="card projcard bundled-example">
      <div class="pc-main">
        <div class="pc-title"><b>${esc(v.lighthouseExample)}</b><span class="tag acc">随包演示</span></div>
        <div class="pc-meta">雨夜探案，体验地图图层、手电、配音、机关与追捕。</div>
        <div class="pc-meta" id="lighthouseError" role="status"></div>
      </div>
      <div class="pc-acts">
        <button type="button" class="small" data-lighthouse="open">查看工程</button>
        <button type="button" class="primary small" data-lighthouse="play">▶ 直接试玩</button>
      </div>
    </div>` : ''}
    ${S.noGame && (v.list.length || !v.lighthouseExample) ? `<div class="warnline">${esc(S.noGame)}。换一个工程，或者导入一个游戏。</div>` : ''}
    <div class="projlist">${v.list.map(p => `<div class="card projcard ${p.id === v.current ? 'cur' : ''} ${p.ok ? '' : 'bad'}">
      <div class="pc-main">
        <div class="pc-title"><b>${esc(p.name)}</b>${p.ok ? `<span class="tag">${esc(p.engine)}</span>` : ''}${p.id === v.current ? '<span class="tag acc">当前</span>' : ''}</div>
        <div class="pc-meta">${p.ok ? `${p.title && p.title !== p.name ? esc(p.title) + ' · ' : ''}${p.maps} 张地图${p.encryptedImages ? ' · 图片加密' : ''}` : `<span class="warnt">${esc(p.error)}</span>`}</div>
        <div class="pc-path" title="${esc(p.gameDir)}">${p.builtin ? '内置工程 · ' : p.mode === 'inplace' ? '直接改原文件夹 · ' : '复制进系统 · '}${p.builtin ? '' : (p.hasBaseline ? '已记下原版 · ' : '还没有原版 · ')}${esc(p.gameDir)}</div>
      </div>
      <div class="pc-acts">
        ${p.id === v.current ? (p.ok ? '<a class="tag" href="#/progress">打开编辑器</a>' : '') : `<button class="small ${p.ok ? 'primary' : ''}" data-use="${esc(p.id)}" ${p.ok ? '' : 'disabled'}>切换并打开</button>`}
        ${p.builtin ? '' : moreMenu([{ id: 'pr-' + p.id, label: '改名' }, v.canImportFolder ? { id: 'pb-' + p.id, label: '指定原版' } : null, v.canImportFolder ? { id: 'pm-' + p.id, label: '合进新版本' } : null, { id: 'pe-' + p.id, label: '导出改动（zip）' }, { id: 'pd-' + p.id, label: p.mode === 'copy' ? '移除（连复制的文件一起删）' : '从列表里移除（原文件夹不动）', danger: true }])}
      </div>
    </div>`).join('')}</div>
    <div class="section" id="newSec"><h2>新建游戏</h2><span class="dim">使用 MZ 引擎创建一张空地图和基础数据库</span></div>
    <div class="card importbox" id="newBox"><div class="loading">正在找引擎…</div></div>
    <div class="section" id="importSec"><h2>导入游戏</h2><span class="dim">RPG Maker MZ / MV 的工程或者部署好的游戏都行（要有 data 文件夹；只有 exe 的要先解包）</span></div>
    <div class="card importbox">
      <div class="seg" id="imTabs">${v.canImportFolder ? '<button data-im="folder" class="on">本机文件夹</button>' : ''}<button data-im="zip" ${v.canImportFolder ? '' : 'class="on"'}>上传压缩包</button></div>
      <div id="imZip" ${v.canImportFolder ? 'hidden' : ''}>
        <label class="drop" id="gameDrop"><input type="file" accept=".zip" id="gameFile" hidden><span>把游戏的 <b>zip</b> 拖到这里，或者点这里选文件</span><span class="faint">整份游戏会复制进系统。当前工程已经是原游戏时，把导出的改动包拖进来，会铺到这份工程上，原版记录不动</span></label>
        <div class="upbar" id="gameBar" hidden><div class="upfill"></div><span class="uptext"></span></div>
      </div>
      <div id="imFolder" ${v.canImportFolder ? '' : 'hidden'}>
        <div class="fgrid">
          <label for="fdPath">游戏文件夹</label><div class="folder-input"><input id="fdPath" placeholder="选择游戏所在文件夹，或直接粘贴路径"><button id="fdBrowse" type="button">浏览文件夹…</button></div>
          <label for="fdName">名字</label><input id="fdName" placeholder="不填就用游戏标题" maxlength="60">
          <span>方式</span><div class="imodes">
            <label class="switch"><input type="radio" name="fdMode" value="copy" checked><span>复制一份进系统（推荐，原游戏不动）</span></label>
            <label class="switch"><input type="radio" name="fdMode" value="inplace"><span>直接改原文件夹（每次保存前自动备份）</span></label>
          </div>
        </div>
        <div class="fnote">文件夹指的是运行这个服务的那台电脑上的路径。可以填游戏的上一层，会往下找 3 层。</div>
        <div class="edbar"><button class="primary" id="fdGo">导入</button></div>
      </div>
      <div id="imErr"></div>
    </div>
    <p class="dim" style="margin-top:8px;font-size:12.5px">复制进来的游戏放在 ${esc(v.dir)}</p>
  </div>`;
  bindMenu(main);
  const lighthouseButtons = $$('[data-lighthouse]', main);
  lighthouseButtons.forEach(button => button.onclick = async () => {
    const play = button.dataset.lighthouse === 'play';
    const tab = play ? window.open('about:blank', '_blank') : null;
    const error = $('#lighthouseError', main);
    error.textContent = '正在打开演示…';
    lighthouseButtons.forEach(b => { b.disabled = true; });
    try {
      const { id } = await api('projects/lighthouse-example', {});
      const playPath = '/play/' + enc(id) + '/?new=1';
      if (tab && !tab.closed) tab.location.href = playPath;
      else if (play) { location.href = playPath; return; }
      location.hash = '#/opening';
      location.reload();
    } catch (e) {
      if (tab && !tab.closed) tab.close();
      error.textContent = e.message;
      lighthouseButtons.forEach(b => { b.disabled = false; });
    }
  });
  $$('[data-use]', main).forEach(b => b.onclick = () => switchProject(b.dataset.use));
  for (const p of v.list.filter(x => !x.builtin)) {
    $('#pr-' + p.id).onclick = async () => {
      const n = await promptDialog('改名', '工程名字', p.name);
      if (!n) return;
      try { await api('projects/rename', { id: p.id, name: n }); toast('已改名'); render(); } catch (e) { toast(e.message, true); }
    };
    if ($('#pb-' + p.id)) $('#pb-' + p.id).onclick = () => chooseBaseline(p);
    if ($('#pm-' + p.id)) $('#pm-' + p.id).onclick = () => mergeVersion(p);
    $('#pe-' + p.id).onclick = () => {
      if (!p.hasBaseline) { toast('请先指定原版，再导出', true); return; }
      location.href = '/api/studio/projects/export?id=' + enc(p.id);
    };
    $('#pd-' + p.id).onclick = async () => {
      const del = p.mode === 'copy';
      if (!await confirmDialog('移除工程', del ? `移除「${p.name}」并删掉复制进来的文件（${p.gameDir}）？改过的东西没导出的话会丢。` : `把「${p.name}」从列表里拿掉？原文件夹 ${p.gameDir} 不会动。`, del ? '移除并删除文件' : '移除')) return;
      try { await api('projects/remove', { id: p.id, deleteFiles: del }); toast('已移除'); if (p.id === v.current) location.reload(); else render(); } catch (e) { toast(e.message, true); }
    };
  }
  const showTab = t => { $$('#imTabs button').forEach(b => b.classList.toggle('on', b.dataset.im === t)); $('#imZip').hidden = t !== 'zip'; $('#imFolder').hidden = t !== 'folder'; };
  $$('#imTabs button').forEach(b => b.onclick = () => showTab(b.dataset.im));
  $('#fdBrowse').onclick = async () => {
    const chosen = await browseGameFolder($('#fdPath').value.trim());
    if (chosen && $('#fdPath')) $('#fdPath').value = chosen;
  };
  const err = m => { $('#imErr').innerHTML = m ? `<div class="err">${esc(m)}</div>` : ''; };
  const done = r => { toast(`已导入「${r.project.name}」（${r.info.engine}，${r.info.maps} 张地图），已切换过去`); location.hash = '#/progress'; location.reload(); };
  const sendZip = async file => {
    err('');
    if (!/\.zip$/i.test(file.name)) return err('只支持 zip（rar / 7z 先转成 zip，或者用「本机文件夹」导入）');
    const bar = $('#gameBar');
    bar.hidden = false;
    const set = (k, t) => { $('.upfill', bar).style.width = Math.round(k * 100) + '%'; $('.uptext', bar).textContent = t; };
    set(0, `上传 ${file.name}（${fmtBytes(file.size)}）…`);
    try {
      const r = await uploadFile('/api/studio/upload/game?name=' + enc(file.name), file, k => set(k * 0.9, k < 1 ? `上传中 ${Math.round(k * 100)}%` : '上传完了，正在处理…'));
      if (r.applied != null) {
        set(1, '改动已铺上');
        toast(`已把改动铺到「${r.project.name}」，原版记录还是导入时那份`);
        location.reload();
        return;
      }
      set(1, '导入完成');
      done(r);
    } catch (e) { bar.hidden = true; err(e.message); }
  };
  $('#gameFile').onchange = e => { if (e.target.files[0]) sendZip(e.target.files[0]); };
  const drop = $('#gameDrop');
  drop.ondragover = e => { e.preventDefault(); drop.classList.add('over'); };
  drop.ondragleave = () => drop.classList.remove('over');
  drop.ondrop = e => { e.preventDefault(); drop.classList.remove('over'); const f = e.dataTransfer.files[0]; if (f) sendZip(f); };
  $('#fdGo').onclick = async () => {
    err('');
    const b = $('#fdGo'); b.disabled = true; b.textContent = '正在导入…';
    try { done(await api('projects/folder', { path: $('#fdPath').value, name: $('#fdName').value, mode: $('input[name=fdMode]:checked').value })); }
    catch (e) { err(e.message); b.disabled = false; b.textContent = '导入'; }
  };
  mountNewGame($('#newBox'));
  if (sub === 'import') { $('#importSec').scrollIntoView({ block: 'start' }); }
  if (sub === 'new') { $('#newSec').scrollIntoView({ block: 'start' }); }
}

async function mountNewGame(box) {
  let eng;
  try { eng = await api('projects/engines'); } catch (e) { box.innerHTML = `<div class="err">${esc(e.message)}</div>`; return; }
  if (!box.isConnected) return;
  const srcs = [
    ...(eng.default ? [{ key: 'default', label: '默认 RPG Maker MZ', meta: eng.default.version }] : []),
    ...eng.installs.map((x, i) => ({ key: 'i' + i, label: x.label, meta: x.path, engine: { path: x.path } })),
    ...eng.games.map(x => ({ key: 'g' + x.project, label: x.label, meta: x.version ? 'MZ ' + x.version : '', engine: { project: x.project } })),
  ];
  const available = srcs.length || eng.canBrowse;
  box.innerHTML = `<div class="fgrid">
      <label for="ngTitle">游戏名</label><input id="ngTitle" maxlength="60" placeholder="比如：孤独之旅">
      <label for="ngHero">主角叫什么</label><input id="ngHero" maxlength="20" placeholder="不填就叫「主角」，以后在「人物」里改">
    </div>
    <p class="fnote" id="ngEngineStatus"></p>
    ${available && (srcs.length > 1 || eng.canBrowse || !eng.default) ? `<details ${eng.default ? '' : 'open'}>
      <summary>引擎选项</summary>
      <div class="imodes">
        ${srcs.map((s, i) => `<label class="switch"><input type="radio" name="ngSrc" value="${esc(s.key)}" ${i === 0 ? 'checked' : ''}><span><b>${esc(s.label)}</b> <span class="faint">${esc(s.meta)}</span></span></label>`).join('')}
        ${eng.canBrowse ? `<label class="switch"><input type="radio" name="ngSrc" value="path" ${srcs.length ? '' : 'checked'}><span>选择本机的 RPG Maker MZ 空白工程或已有 MZ 工程</span></label>
          <div class="folder-input" id="ngPathRow" ${srcs.length ? 'hidden' : ''}><input id="ngPath" placeholder="比如 D:\\Steam\\steamapps\\common\\RPG Maker MZ\\newdata"><button id="ngBrowse" type="button">浏览文件夹…</button></div>` : ''}
        <label class="switch" id="ngAssetsRow" hidden><input type="checkbox" id="ngAssets"><span>同时导入此来源的基础素材</span></label>
      </div>
    </details>` : ''}
    <div class="edbar"><button type="button" class="primary" id="ngGo" ${available ? '' : 'disabled'}>新建并打开</button></div><div id="ngErr"></div>`;
  const pick = () => $('input[name=ngSrc]:checked', box)?.value || 'default';
  const sync = () => {
    const k = pick();
    const selected = srcs.find(s => s.key === k);
    const description = $('#ngEngineStatus', box);
    if (!available) description.textContent = '本机还没有默认 MZ 引擎。导入一个 MZ 工程后即可选择它的引擎。';
    else if (k === 'default') description.textContent = '默认 RPG Maker MZ' + (eng.default?.version ? ' ' + eng.default.version : '');
    else if (eng.canBrowse && !eng.default) description.textContent = '首次选择引擎后，系统会保存运行文件，供以后直接新建空白游戏。';
    else description.textContent = '本次使用' + (selected ? '「' + selected.label + '」的引擎。' : '选定文件夹中的 MZ 引擎。');
    if ($('#ngPathRow', box)) $('#ngPathRow', box).hidden = k !== 'path';
    if ($('#ngAssetsRow', box)) $('#ngAssetsRow', box).hidden = k === 'default';
    if ($('#ngAssets', box)) $('#ngAssets', box).checked = false;
  };
  $$('input[name=ngSrc]', box).forEach(r => r.onchange = sync);
  sync();
  if ($('#ngBrowse', box)) $('#ngBrowse', box).onclick = async () => { const c = await browseGameFolder($('#ngPath', box).value.trim()); if (c) { $('#ngPath', box).value = c; sync(); } };
  $('#ngGo', box).onclick = async () => {
    const k = pick();
    const engine = k === 'path' ? { path: $('#ngPath', box).value } : srcs.find(s => s.key === k)?.engine;
    const b = $('#ngGo', box);
    $('#ngErr', box).innerHTML = '';
    b.disabled = true; b.textContent = '正在新建…';
    try {
      const r = await api('projects/new', {
        title: $('#ngTitle', box).value, hero: $('#ngHero', box).value, engine,
        copyAssets: !!engine && !!$('#ngAssets', box)?.checked, saveDefault: !!engine && !eng.default && eng.canBrowse,
      });
      toast(`已新建「${r.project.name}」（MZ ${r.engine.version || ''}），已切换过去`);
      location.hash = '#/progress'; location.reload();
    } catch (e) { $('#ngErr', box).innerHTML = `<div class="err">${esc(e.message)}</div>`; b.disabled = false; b.textContent = '新建并打开'; }
  };
}

// ---------- 试玩：在新标签页里跑游戏（?new=1 跳过标题；map/x/y 从某个格子开始；v<变量>=值 先设好进度） ----------
function playUrl(o = {}) {
  const P = S.project;
  if (!P || !P.play) return '';
  const q = new URLSearchParams();
  if (o.map) { q.set('map', o.map); q.set('x', o.x == null ? -1 : o.x); q.set('y', o.y == null ? -1 : o.y); if (o.d) q.set('d', o.d); }
  else if (o.skipTitle) q.set('new', '1');
  for (const [k, val] of Object.entries(o.vars || {})) q.set('v' + k, val);
  for (const [k, val] of Object.entries(o.switches || {})) q.set('s' + k, val ? 1 : 0);
  const s = q.toString();
  return P.play + (s ? '?' + s : '');
}
function playGame(o) {
  if (S.dirty && !confirm('还有未保存的修改，试玩的是上次保存的版本。继续？')) return;
  const u = playUrl(o);
  if (u) window.open(u, 'rpgstudio-play');
}

async function chooseBaseline(p) {
  const chosen = await browseGameFolder('');
  if (!chosen) return;
  if (!await confirmDialog('指定原版', `用 ${chosen} 作为「${p.name}」的原版？已经记下的原版会被换成这一份。`, '记下原版')) return;
  try { await api('projects/baseline', { id: p.id, path: chosen }); toast('已记下原版'); render(); }
  catch (e) { toast(e.message, true); }
}
function pathDialog(title, label, value) {
  return openDialog(`<header><h3>${esc(title)}</h3></header><div class="dbody"><label class="fnote">${esc(label)}</label><input id="pv" maxlength="400" value="${esc(value)}"></div>
    <footer><span class="sp"></span><button data-x>取消</button><button class="primary" data-ok>确定</button></footer>`,
    (d, done) => {
      const inp = $('#pv', d); inp.focus(); inp.select();
      $('[data-x]', d).onclick = () => done(null);
      $('[data-ok]', d).onclick = () => done(inp.value.trim() || null);
      inp.onkeydown = e => { if (e.key === 'Enter') done(inp.value.trim() || null); };
    }).then(v => (v === undefined ? null : v));
}
async function mergeVersion(p) {
  if (!p.hasBaseline) { toast('请先指定原版', true); return; }
  const upstream = await browseGameFolder('');
  if (!upstream) return;
  const sep = upstream.includes('\\') ? '\\' : '/';
  const parent = upstream.replace(/[\\/][^\\/]+$/, '') || upstream;
  const baseName = upstream.split(/[\\/]/).filter(Boolean).pop() || '新版本';
  const out = await pathDialog('合进新版本', '结果写到这个新文件夹，不会改新版本原来的文件', parent + sep + baseName + '-合并');
  if (!out) return;
  try {
    const r = await api('projects/merge', { id: p.id, upstream, out });
    const conflicts = r.conflicts || [];
    if (conflicts.length) {
      const lines = conflicts.map(c => esc(c.path + (c.id === '' || c.id == null ? '' : ' #' + c.id))).join('<br>');
      await openDialog(`<header><h3>有 ${conflicts.length} 处冲突</h3></header><div class="dbody"><p>这些条目两边相对原版都改过。结果里留着新版本的，没有用当前工程覆盖。其余改动已经写到结果文件夹。</p><div class="fnote" style="max-height:40vh;overflow:auto">${lines}</div><p class="fnote">${esc(r.out || '')}</p></div><footer><span class="sp"></span><button class="primary" data-ok>知道了</button></footer>`,
        (d, done) => { $('[data-ok]', d).onclick = () => done(true); });
    }
    toast('已写到 ' + (r.out || out));
  } catch (e) { toast(e.message, true); }
}
async function browseGameFolder(initialPath) {
  return openDialog(`<header><h3>选择游戏文件夹</h3><button class="quiet small" data-x>关闭</button></header>
    <div class="dbody">
      <div class="folder-input"><input id="fbPath" aria-label="当前文件夹路径" placeholder="选择磁盘，或粘贴文件夹路径"><button id="fbGo" type="button">前往</button></div>
      <div class="folder-toolbar"><button id="fbRoots" type="button">磁盘列表</button><button id="fbUp" type="button">上一级</button><span id="fbHint" class="dim"></span></div>
      <div id="fbList" class="folder-list"></div><div id="fbError" class="err" hidden></div>
    </div><footer><button data-cancel>取消</button><span class="sp"></span><button class="primary" id="fbChoose" disabled>选择这个文件夹</button></footer>`,
    (d, done) => {
      let current = null, sequence = 0;
      const load = async folder => {
        const request = ++sequence;
        $('#fbChoose', d).disabled = true;
        $('#fbError', d).hidden = true;
        $('#fbList', d).innerHTML = '<div class="loading">正在读取文件夹…</div>';
        try {
          const result = await api('projects/folders?path=' + enc(folder || ''));
          if (!d.open || request !== sequence || !$('#fbList', d)) return;
          current = result;
          $('#fbPath', d).value = result.path;
          $('#fbUp', d).disabled = !result.path;
          $('#fbChoose', d).disabled = !result.path;
          $('#fbHint', d).textContent = result.game ? '已识别 RPG Maker 游戏' : result.path ? '打开子文件夹，或选择当前文件夹' : '选择游戏所在的磁盘';
          $('#fbList', d).innerHTML = result.folders.map(f => `<button type="button" class="folder-row" data-path="${esc(f.path)}"><span>${esc(f.name)}</span><span class="dim">${f.game ? 'RPG Maker 游戏' : '打开 ›'}</span></button>`).join('') || '<div class="empty">没有子文件夹，可以选择当前文件夹</div>';
          $$('[data-path]', d).forEach(b => b.onclick = () => load(b.dataset.path));
        } catch (e) {
          if (!d.open || request !== sequence || !$('#fbList', d)) return;
          $('#fbList', d).innerHTML = '';
          $('#fbError', d).textContent = e.message;
          $('#fbError', d).hidden = false;
        }
      };
      $('[data-x]', d).onclick = $('[data-cancel]', d).onclick = () => done(null);
      $('#fbRoots', d).onclick = () => load('');
      $('#fbUp', d).onclick = () => load(current ? current.parent : '');
      $('#fbGo', d).onclick = () => load($('#fbPath', d).value.trim());
      $('#fbPath', d).onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); load(e.target.value.trim()); } };
      $('#fbChoose', d).onclick = () => { if (current && current.path) done(current.path); };
      load(initialPath || '');
    }).then(v => v || null);
}
