'use strict';
// 事件：事件页（出现条件、阅读视图的折叠、改台词）、改条件弹窗
// ---------- 事件 ----------
async function viewEvent(main, mapId, evId, pageIndex) {
  revealMap(mapId);
  main.innerHTML = '<div class="loading">正在读取事件…</div>';
  const ev = await api(`event?map=${mapId}&ev=${evId}`);
  if (!(pageIndex >= 0 && pageIndex < ev.pages.length)) pageIndex = 0;
  const pg = ev.pages[pageIndex];
  const selfTxt = Object.entries(ev.selfSwitches).map(([ch, list]) => `独立开关 ${ch}：${list.map(x => (x.use === 'set' ? '第 ' + (x.page + 1) + ' 页改' : '第 ' + (x.page + 1) + ' 页判断')).join('，')}`).join('；');
  const conds = pg.conditionText;
  // 出现条件：一条直接写；多条只写第一条，其余点开看（连同优先级、独立开关这些细节）
  const condLine = !conds.length ? '<span class="wv none">一直出现</span>'
    : `<span class="wv">${linkify(conds[0])}</span>${conds.length > 1 ? `<button type="button" class="linkbtn" id="moreCond" aria-expanded="false">还有 ${conds.length - 1} 个条件</button>` : ''}`;
  main.innerHTML = `<div class="page">
    <div class="crumbs"><a href="#/map/${mapId}">地图 ${mapId}「${esc(ev.mapName)}」</a><span>›</span><span>事件 ${ev.id}</span></div>
    <div class="titlebar">
      <h1><span class="id num">事件 ${ev.id}</span><span id="evName">${esc(ev.name)}</span></h1>
      <button class="quiet small" id="renameEv" title="改名">改名</button>
      ${ev.hint ? `<span class="hint">${esc(ev.hint)}</span>` : ''}
      <span class="sp"></span>
      ${moreMenu([{ id: 'toRecall', label: '把第 ' + (pageIndex + 1) + ' 页加进回想房' }, { id: 'copyPage', label: '复制第 ' + (pageIndex + 1) + ' 页' }, ev.pages.length > 1 ? { id: 'delPage', label: '删除第 ' + (pageIndex + 1) + ' 页', danger: true } : null, { id: 'delEv', label: '删除整个事件', danger: true }])}
    </div>
    <div class="meta"><span class="num">位置 (${ev.x}, ${ev.y})</span>${ev.note ? `<span>备注：${esc(ev.note)}</span>` : ''}</div>
    <div class="pagetabs" role="tablist">
      ${ev.pages.map((p, i) => `<button class="${i === pageIndex ? 'on' : ''}" data-pg="${i}" role="tab" ${ev.stages && ev.stages[i] ? `title="${esc(ev.stages[i].text)}"` : ''}>第 ${i + 1} 页<small>${p.trigger >= 3 ? '自动' : ''}</small></button>`).join('')}
      <button class="quiet small addpg" id="addPage" title="新建一页">＋ 新建一页</button>
    </div>
    <div class="card when2">
      <span class="pimg" id="pgImg"></span>
      <div class="wl"><span class="wk">出现</span>${condLine}</div>
      <div class="wl"><span class="wk">触发</span><span class="wv">${esc(pg.triggerText)}</span></div>
      ${ev.stages && ev.stages[pageIndex] ? `<div class="wl"><span class="wk">进度</span><span class="wv ${ev.stages[pageIndex].never ? 'warnt' : ''}">${esc(ev.stages[pageIndex].text)}${ev.stages[pageIndex].sure === false ? '<span class="faint">（还要看别的条件）</span>' : ''}</span></div>` : ''}
      <span class="sp"></span>
      <button type="button" class="linkbtn" id="condToggle" aria-expanded="false">细节</button>
      <button class="small" id="editCond">改条件</button>
      <button class="small" id="editMark" title="这一页生效时，事件头顶一直显示这个标记（游戏里也看得到）">标识${pg.mark ? '：' + esc(pg.mark) : ''}</button>
      <button class="small cur-btn ${pg.cursor ? 'has-cur' : ''}" id="editCursor" title="鼠标移到这个事件上时显示的鼠标形状">${pg.cursor ? cursorThumbHtml(pg.cursor, ev.cursorOptions, 18) : ''}<span>鼠标${pg.cursor ? '：' + esc(cursorLabel(pg.cursor, ev.cursorOptions)) : ''}</span></button>
      <div class="wmore" id="condMore" hidden>
        ${conds.length > 1 ? `<div class="wrow"><span class="wk">条件</span><div class="v">${conds.map(t => `<span class="cchip">${linkify(t)}</span>`).join('<span class="faint">并且</span>')}</div></div>` : ''}
        <div class="wrow"><span class="wk">优先级</span><span>${esc(pg.priorityText)}</span></div>
        ${pageIndex < ev.pages.length - 1 ? '<div class="wrow"><span class="wk"></span><span class="faint">后面的页条件满足时，会优先显示后面的页</span></div>' : ''}
        ${selfTxt ? `<div class="wrow"><span class="wk">独立开关</span><span class="faint">${esc(selfTxt)}</span></div>` : ''}
      </div>
    </div>
    <div id="pageBody"></div>
  </div>`;
  {
    const im = pg.image || {};
    if (im.characterName) mountSprite($('#pgImg'), im.characterName, im.characterIndex, im.direction || 2, 40, false);
    else $('#pgImg').remove();
    const tog = open => { $('#condMore').hidden = !open; $('#condToggle').setAttribute('aria-expanded', String(open)); $('#condToggle').textContent = open ? '收起' : '细节'; if ($('#moreCond')) $('#moreCond').hidden = open; };
    $('#condToggle').onclick = () => tog($('#condMore').hidden);
    if ($('#moreCond')) $('#moreCond').onclick = () => tog(true);
  }
  $$('[data-pg]').forEach(b => b.onclick = () => go(`#/event/${mapId}/${evId}/${b.dataset.pg}`));
  $('#renameEv').onclick = async () => {
    const name = await promptDialog('事件改名', '新名字', ev.name);
    if (name == null) return;
    try { await api('event/update', { map: mapId, ev: evId, name }); toast('已改名'); await refreshMaps(); render(); } catch (e) { toast(e.message, true); }
  };
  $('#delEv').onclick = async () => {
    const lines = ev.pages.reduce((s, p) => s + p.outline.filter(r => r.kind === 'say').length, 0);
    if (!await confirmDialog('删除事件', `删除事件 ${ev.id}「${ev.name}」？它有 ${ev.pages.length} 页、${lines} 个对话框。删除前会自动备份。`, '删除事件')) return;
    try { await api('event/delete', { map: mapId, ev: evId }); toast('已删除事件 ' + ev.id); await refreshMaps(); location.hash = '#/map/' + mapId; } catch (e) { toast(e.message, true); }
  };
  $('#addPage').onclick = () => pageAction('page/add', { map: mapId, ev: evId }, r => `#/event/${mapId}/${evId}/${r.page}`, '已新建第 %d 页');
  bindMenu(main);
  $('#toRecall').onclick = () => recallAddDialog([{ type: 'map', map: mapId, ev: evId, page: pageIndex }]);
  $('#copyPage').onclick = () => pageAction('page/add', { map: mapId, ev: evId, copyFrom: pageIndex }, r => `#/event/${mapId}/${evId}/${r.page}`, '已复制成第 %d 页');
  if ($('#delPage')) $('#delPage').onclick = async () => {
    if (!await confirmDialog('删除这一页', `删除第 ${pageIndex + 1} 页？这一页的台词和设置都会去掉（删除前自动备份）。`, '删除这一页')) return;
    pageAction('page/delete', { map: mapId, ev: evId, page: pageIndex }, () => `#/event/${mapId}/${evId}/${Math.max(0, pageIndex - 1)}`, '已删除');
  };
  $('#editCond').onclick = () => conditionDialog(mapId, evId, pageIndex, pg, ev.people || []);
  $('#editMark').onclick = async () => {
    const r = await markDialog(pg.mark || '');
    if (!r) return;
    const v = r.mark;
    try {
      await api('mark/set', { at: { type: 'map', map: mapId, ev: evId, page: pageIndex }, mark: v, all: r.all });
      toast(v ? '标识：' + v + (r.all ? '（所有页）' : '') : '已去掉标识');
      await refreshMaps();
      render();
    } catch (e) { toast(e.message, true); }
  };
  $('#editCursor').onclick = async () => {
    try {
      const options = await fetchCursorOptions();
      const r = await cursorPickerDialog({
        title: `事件「${ev.name || ev.id}」悬停鼠标形状`,
        current: pg.cursor || '',
        options,
        allowEmpty: true,
        emptyLabel: '跟随素材或自动识别',
        showApplyAll: ev.pages.length > 1,
      });
      if (!r) return;
      await api('cursor/set', { at: { type: 'map', map: mapId, ev: evId, page: pageIndex }, cursor: r.cursor, all: r.all });
      toast(r.cursor ? '鼠标形状：' + cursorLabel(r.cursor, options) + (r.all ? '（所有页）' : '') : '已恢复自动鼠标形状');
      render();
    } catch (e) { toast(e.message, true); }
  };
  // 顶栏选了进度：标出那时显示的是哪一页
  if (S.stage && ev.stages) api('progress/map?id=' + mapId).then(c => {
    const cell = stageCellOf(c, evId);
    if (route().name !== 'event' || cell === undefined) return;
    if (cell) { const b = $(`.pagetabs [data-pg="${cell.p}"]`); if (b) { b.classList.add('here'); b.title = `${stageText()} 显示这一页${cell.s ? '' : '（不一定）'}`; } }
    else $('.pagetabs').insertAdjacentHTML('beforeend', `<span class="faint pgnone">${esc(stageText())} 这个事件不出现</span>`);
  }).catch(() => { });
  pageBody($('#pageBody'), pg, { type: 'map', map: mapId, ev: evId, page: pageIndex });
}
async function pageAction(path, body, next, msg) {
  if (S.dirty && !confirm('改的台词还没保存，确定继续？')) return;
  try {
    const r = await api(path, body);
    S.dirty = false;
    toast(msg.replace('%d', (r.page ?? 0) + 1));
    await refreshMaps();
    const h = next(r);
    if (location.hash === h) render(); else location.hash = h;
  } catch (e) { toast(e.message, true); }
}

// 一页的内容：阅读 / 改台词
function pageBody(box, pg, at) {
  let mode = 'read';
  try { mode = localStorage.getItem('studio.mode') === 'edit' && pg.script.editable ? 'edit' : 'read'; } catch { }
  const draw = () => {
    box.innerHTML = `<div class="modebar">
        <div class="seg" role="tablist"><button data-m="read" class="${mode === 'read' ? 'on' : ''}">阅读</button><button data-m="edit" class="${mode === 'edit' ? 'on' : ''}">改台词</button></div>
        <span class="dim" style="font-size:12.5px">${pg.outline.filter(r => r.kind === 'say').length} 个对话框 · ${pg.commands - 1} 条指令</span>
        <span class="sp"></span>
        <button type="button" class="small" id="pbPlay" title="不开游戏，在这里把这一段演一遍">▶ 预览</button>
        ${mode === 'read' && pg.outline.some(r => BRANCH_HEADS.has(r.code)) ? '<button type="button" class="quiet small" id="brAll">收起所有分支</button>' : ''}
        ${mode === 'read' ? `<label class="switch"><input type="checkbox" id="foldAll" ${FOLD_ALL ? '' : 'checked'}><span>显示全部指令</span></label>` : ''}
      </div><div id="modeBody"></div>`;
    if ($('#brAll', box)) $('#brAll', box).onclick = e => {
      const b = e.currentTarget;
      if (b.dataset.shut) { draw(); return; }
      const heads = $$('#modeBody .cue > .row.br', box);
      const top = Math.min(...heads.map(x => Number(x.dataset.ind)));
      heads.filter(x => Number(x.dataset.ind) === top && !x.classList.contains('shut')).forEach(x => x.click());
      b.dataset.shut = '1'; b.textContent = '展开所有分支';
    };
    const highlightReadRow = (line, flash = false) => {
      $$('#modeBody .cue .row.pl-here', box).forEach(x => x.classList.remove('pl-here'));
      if (line == null) return;
      const row = $(`#modeBody .cue .row[data-line="${line}"]`, box);
      if (!row) return;
      const fold = row.closest('.fold');
      if (fold && fold.querySelector('.foldbody')?.hidden) fold.querySelector('.foldbtn')?.click();
      let p = row.previousElementSibling;
      while (p) {
        if (p.classList.contains('br') && p.classList.contains('shut') && Number(p.dataset.ind) < Number(row.dataset.ind)) p.click();
        p = p.previousElementSibling;
      }
      row.classList.add('pl-here');
      row.scrollIntoView({ block: 'center', behavior: 'smooth' });
      if (flash) setTimeout(() => row.classList.remove('pl-here'), 2200);
    };
    $('#pbPlay', box).onclick = () => {
      const ta = $('#modeBody textarea', box);
      const playOpts = {
        onStep: s => {
          if (mode === 'read') highlightReadRow(s.line, false);
          else if (box._ed) box._ed.highlightSay(s, false);
        },
        onClose: () => {
          $$('#modeBody .cue .row.pl-here', box).forEach(x => x.classList.remove('pl-here'));
        },
        onEdit: s => {
          $$('#modeBody .cue .row.pl-here', box).forEach(x => x.classList.remove('pl-here'));
          if (!pg.script.editable) {
            highlightReadRow(s.line, true);
            toast('这一页结构较特殊，暂为只读视图，已为你定位到对应行');
            return;
          }
          if (mode !== 'edit') {
            mode = 'edit';
            try { localStorage.setItem('studio.mode', 'edit'); } catch { }
            draw();
          }
          setTimeout(() => { if (box._ed) box._ed.highlightSay(s, true); }, 20);
        },
      };
      if (mode === 'edit' && ta) playText(ta.value, at, '还没保存的台词', playOpts);
      else playAt(at, undefined, playOpts);
    };
    if ($('#foldAll', box)) $('#foldAll', box).onchange = e => { FOLD_ALL = !e.target.checked; try { localStorage.setItem('studio.fold', FOLD_ALL ? '1' : '0'); } catch { } draw(); };
    $$('[data-m]', box).forEach(b => b.onclick = () => {
      if (mode === 'edit' && S.dirty && !confirm('改的台词还没保存，确定切回阅读？')) return;
      S.dirty = false; mode = b.dataset.m;
      try { localStorage.setItem('studio.mode', mode); } catch { }
      draw();
    });
    if (mode === 'read') { box._ed = null; $('#modeBody', box).innerHTML = cueSheet(pg.outline, { at }); }
    else box._ed = editBox($('#modeBody', box), pg, at);
  };
  draw();
}

const CAT_VAR = { say: '--c-say', flow: '--c-flow', state: '--c-state', stage: '--c-stage', move: '--c-move', code: '--c-code', note: '--c-note', system: '--c-system' };
// 阅读视图默认只看剧情：台词、选项、分支、传送、调用公共事件照常显示；
// 中间连续的「后台操作」（改开关变量、画面、图片、声音、等待、脚本、插件、注释…）折成一行摘要，点开再看
const STORY_EXTRA = new Set([201]);            // 移动类里只有「传送」算剧情
const QUIET_FLOW = new Set([404, 412, 0]);     // 选项结束 / 条件结束：缩进已经表达了，剧情模式里不显示
const isStory = r => r.kind === 'say' || r.cat === 'say' || r.cat === 'flow' || STORY_EXTRA.has(r.code);
const FOLD_KIND = code =>
  (code >= 121 && code <= 129) || (code >= 311 && code <= 326) ? '数值' :
  code >= 231 && code <= 235 ? '图片' :
  (code >= 241 && code <= 251) ? '声音' :
  code === 230 ? '等待' :
  [211, 212, 213, 221, 222, 223, 224, 225, 236, 261].includes(code) ? '画面' :
  [202, 203, 204, 205, 206, 214, 216, 217].includes(code) ? '移动' :
  [355, 356, 357].includes(code) ? '脚本' :
  code === 108 ? '注释' : '其他';
let FOLD_ALL = (() => { try { return localStorage.getItem('studio.fold') !== '0'; } catch { return true; } })();
let CUE_AT = null;   // 正在画的是哪一页（选项旁边的「关联场景」要知道位置）
function cueRow(r) {
  const d = `--d:${r.indent};--cat:var(${CAT_VAR[r.cat] || '--c-system'})`;
  let body;
  if (r.kind === 'say') {
    // 台词里的文字代码（<center>、\LastGainObj……）服务器已经换成游戏里显示的样子；鼠标停上去看原文
    const lines = r.align ? r.lines.map((l, k) => `<span class="ln ${r.align[k] || 'left'}">${esc(l) || ' '}</span>`).join('') : r.lines.map(esc).join('\n');
    body = `<div class="say"${r.raw ? ` title="${esc('原文（游戏里会换成左边的样子）：\n' + r.raw.join('\n'))}"` : ''}><span class="spk ${r.speaker ? '' : 'narr'}">${esc(r.speaker || '旁白')}</span><span class="lines">${lines}</span></div>`;
    if (r.voice) body += `<span class="more">配音 · ${esc(r.voice)}</span>`;
  } else if (r.picture) {
    body = `<span class="act pic"><img loading="lazy" src="${img('pictures', r.picture)}" alt="" onerror="this.remove()"><span>${linkify(r.text)}</span> <span class="ref" data-kind="picture" data-id="${esc(r.picture)}" tabindex="0">看图</span></span>`;
  } else {
    body = `<span class="act cat-${r.cat}">${linkify(r.text)}</span>${r.more && r.more.some(Boolean) ? `<span class="more">${r.more.filter(Boolean).map(esc).join('\n')}</span>` : ''}`;
  }
  const br = BRANCH_HEADS.has(r.code) ? ' br' : '';
  const atJS = CUE_AT ? esc(JSON.stringify(CUE_AT)) : '';
  const link = r.code === 402 && CUE_AT ? `<button type="button" class="sclink" data-sline="${r.i}" data-slabel="${esc(r.label || '')}" data-sat="${atJS}" title="选这个选项时播一个场景">关联场景</button>` : '';
  // 选项条件（<<[..]>> 锁住 / (([..])) 不显示）：有就显示成人话，没有就一个「＋条件」
  const cnd = r.code === 402 && CUE_AT
    ? `<button type="button" class="cndbtn${r.condText ? ' on' : ''}" data-cline="${r.i}" data-clabel="${esc(String(r.label || '').trim())}" data-ccond="${esc(JSON.stringify(r.cond || {}))}" data-cat="${atJS}" title="${esc(r.condText ? '选项条件：' + r.condText : '给这个选项加条件：满足才能选（不然是灰的），或者满足才显示')}">${r.condText ? '条件' : '＋条件'}</button>${r.condText ? `<span class="cndtxt">${esc(r.condText)}</span>` : ''}`
    : '';
  // 条件分支：改条件 / 拆掉（111 是结构行，编辑框里改不了，点这里改）
  const ifb = r.code === 111 && CUE_AT
    ? `<button type="button" class="cndbtn${r.condSrc ? ' on' : ''}" data-ifline="${r.i}" data-iftext="${esc(r.condSrc || '')}" data-iat="${atJS}" title="${r.condSrc ? '改这个条件（留空 = 拆掉条件）' : '这个条件编辑器里改不了，只能拆掉'}">条件</button>`
    : '';
  return `<div class="row${br}" data-line="${r.i}" data-ind="${r.indent}" style="${d}"><span class="rails"></span><div class="body">${br ? '<span class="brchev" aria-hidden="true"></span>' : ''}${body}${link}${cnd}${ifb}${br ? '<span class="brn"></span>' : ''}</div><span class="lnum num">${r.i + 1}</span></div>`;
}
// 分支开头（如果 / 选了 / 否则 / 按取消时 / 循环…）：点一下收起它下面缩进进去的内容
const BRANCH_HEADS = new Set([111, 411, 402, 403, 112, 601, 602, 603]);
// 改 / 拆条件分支（111）
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-ifline]');
  if (!b) return;
  e.preventDefault(); e.stopPropagation();
  if (S.dirty) { toast('先保存，再改条件（不然刚改的台词会丢）', true); return; }
  const at = JSON.parse(b.dataset.iat);
  const line = Number(b.dataset.ifline);
  const txt = b.dataset.iftext || '';
  const run = async (path, body, ok) => {
    try { await api(path, body); toast(ok); render(); }
    catch (err) { toast(err.message, true); }
  };
  if (!txt) {
    if (await confirmDialog('拆掉这个条件', '这个条件编辑器里改不了，只能整个拆掉；「如果」里面的内容会提上来（「否则」那段会被删掉）。', '拆掉')) {
      await run('cond/remove', { at, line }, '条件已拆掉');
    }
    return;
  }
  const v = await promptDialog('改条件', '变量 DayCount = 3 ／ 开关 自由时间 开（留空 = 拆掉这个条件，里面的内容提上来）', txt);
  if (v == null) return;
  const t = v.trim();
  if (!t) {
    if (await confirmDialog('拆掉条件', '把「如果」去掉，「如果」里面的内容提上来（「否则」那段会被删掉）？', '拆掉')) {
      await run('cond/remove', { at, line }, '条件已拆掉');
    }
    return;
  }
  if (t === txt) return;
  await run('cond/set', { at, line, text: t }, '条件已改');
});

document.addEventListener('click', e => {
  const head = e.target.closest('.cue .row.br');
  if (!head || e.target.closest('.ref, a, button, img')) return;
  const ind = Number(head.dataset.ind), closing = !head.classList.contains('shut');
  head.classList.toggle('shut', closing);
  let n = 0;
  for (let el = head.nextElementSibling; el && Number(el.dataset.ind) > ind; el = el.nextElementSibling) {
    const c = Math.max(0, (Number(el.dataset.h) || 0) + (closing ? 1 : -1));
    el.dataset.h = c; el.classList.toggle('brhide', c > 0); n++;
  }
  $('.brn', head).textContent = closing && n ? `收起了 ${n} 行` : '';
});
function foldRow(run) {
  const counts = new Map();
  for (const r of run) { const k = FOLD_KIND(r.code); counts.set(k, (counts.get(k) || 0) + 1); }
  const sum = [...counts].map(([k, n]) => (n > 1 ? `${k} ${n}` : k)).join(' · ');
  const pics = run.filter(r => r.picture).slice(0, 4);
  const d = `--d:${run[0].indent};--cat:var(--c-system)`;
  return `<div class="fold" data-ind="${run[0].indent}" style="--d:${run[0].indent}">
    <div class="row foldhead" style="${d}"><span class="rails"></span><div class="body"><button type="button" class="foldbtn" aria-expanded="false"><span class="chev" aria-hidden="true"></span>${run.length} 条后台操作<span class="foldsum">${esc(sum)}</span>${pics.map(r => `<img loading="lazy" src="${img('pictures', r.picture)}" alt="" onerror="this.remove()">`).join('')}</button></div></div>
    <div class="foldbody" hidden>${run.map(cueRow).join('')}</div>
  </div>`;
}
function cueSheet(rows, opt = {}) {
  const prev = CUE_AT;
  CUE_AT = opt.at || null;
  try { return cueSheetNow(rows, opt); } finally { CUE_AT = prev; }
}
function cueSheetNow(rows, opt) {
  rows = rows.filter(r => !(r.code === 108 && /<RpgStudioScene>/.test(r.text || '')));   // 场景库标记不用给人看
  if (!rows.length) return '<div class="empty">这一页是空的。切到「改台词」就能开始写。</div>';
  const all = opt.all != null ? opt.all : !FOLD_ALL;
  if (all) return `<div class="card cue">${rows.map(cueRow).join('')}</div>`;
  const out = [];
  let run = [];
  const flush = () => { if (!run.length) return; out.push(run.length === 1 ? cueRow(run[0]).replace('class="row"', 'class="row quietrow"') : foldRow(run)); run = []; };
  for (const r of rows) {
    if (isStory(r)) { flush(); if (!QUIET_FLOW.has(r.code)) out.push(cueRow(r)); continue; }
    if (run.length && run[0].indent !== r.indent) flush();
    run.push(r);
  }
  flush();
  return `<div class="card cue">${out.join('')}</div>`;
}
document.addEventListener('click', e => {
  const b = e.target.closest('.foldbtn');
  if (!b) return;
  const body = b.closest('.fold').querySelector('.foldbody');
  body.hidden = !body.hidden;
  b.setAttribute('aria-expanded', String(!body.hidden));
  b.closest('.fold').classList.toggle('open', !body.hidden);
});

// 编辑框：着色层 + textarea
// 文字代码（\N[1]、\C[2]、\LastGainObj、<center>……）标成灰色：游戏里会换成名字 / 颜色 / 刚得到的东西 / 居中
const CODE_RE = /\\[A-Za-z]+(?:\[[^\]\n]*\]|<[^>\n]*>)?|\\[{}$.|!><^\\]|<\/?(?:b|i|left|center|right|br|line break|ColorLock|WordWrap|Caps|Upper|Lower|Alt|Chaos|Next Page)>/gi;
const codes = s => { let out = '', last = 0; String(s).replace(CODE_RE, (m, at) => { out += esc(s.slice(last, at)) + `<span class="t-code">${esc(m)}</span>`; last = at + m.length; return m; }); return out + esc(s.slice(last)); };
function paint(text) {
  return text.split('\n').map(line => {
    const m = /^((?:│ ?)*)(.*)$/.exec(line);
    const bar = m[1] ? `<span class="t-bar">${esc(m[1])}</span>` : '';
    const s = m[2];
    let body;
    if (/^■\s*选了「/.test(s)) {
      // 选项文字前面挂的条件（<<[..]>> / (([..]))）标成金色，一眼看出它不是选项本身
      const m = /^(■\s*选了「)((?:<<\[[\s\S]*?\]>>|\(\(\[[\s\S]*?\]\)\))*)([\s\S]*)$/.exec(s);
      body = m && m[2]
        ? `<span class="t-anchor t-opt">${esc(m[1])}<span class="t-cond">${esc(m[2])}</span>${esc(m[3])}</span>`
        : `<span class="t-anchor t-opt">${esc(s)}</span>`;
    }
    else if (/^■/.test(s)) body = `<span class="t-anchor">${esc(s)}</span>`;
    else if (/^[#＃]\s*原样/.test(s)) body = `<span class="t-keep">${esc(s)}</span>`;
    else if (/^[#＃]\s*插件/.test(s)) body = `<span class="t-plugin">${esc(s)}</span>`;
    else if (/^[#＃]\s*(图|CG|cg|显示图片|清图|清除图片|关闭图片|关图|立绘|退场)/.test(s)) body = `<span class="t-pic">${esc(s)}</span>`;
    else if (/^[#＃]\s*(飘字|动作|移动|换装|小人|行走图)/.test(s)) body = `<span class="t-act">${esc(s)}</span>`;
    else if (/^[#＃]\s*选项|^[#＃]\d/.test(s)) body = `<span class="t-choice">${esc(s)}</span>`;
    else if (/^[#＃]|^[@＠]\s*音效(?:\s|$)/.test(s)) body = `<span class="t-mark">${esc(s)}</span>`;
    else if (/^[＋+]/.test(s)) body = `<span class="t-cont">${esc(s.slice(0, 1))}</span>${codes(s.slice(1))}`;
    else { const k = /^([^：:]{1,12})([：:])(.*)$/.exec(s); body = k && S.project.nameBox ? `<span class="t-spk">${esc(k[1])}${esc(k[2])}</span>${codes(k[3])}` : codes(s); }
    return bar + body;
  }).join('\n') + '\n';
}

function scriptInsertBar() {
  return `<div class="edins" role="toolbar" aria-label="插入"><span class="edins-k">插入</span>
    <button type="button" class="small" data-ins="say" title="一句台词（选说话的人）">台词</button>
    <button type="button" class="small" data-ins="choice" title="一组选项，每个选项下面写各自的内容">选项</button>
    <button type="button" class="small" data-ins="if" title="条件分支：如果 … 否则 …">如果</button>
    ${writingToolGroup('事件', `<button type="button" class="small" data-ins="tp" title="传送：在地图上点要去的格子">传送</button>
      <button type="button" class="small" data-ins="scene" title="在这里播另一个场景 / 公共事件">场景</button>
      <button type="button" class="small" data-ins="quest">任务</button><button type="button" class="small" data-ins="game">游戏</button><button type="button" class="small" data-ins="shop">商店</button>`)}
    ${writingToolGroup('数值', `<button type="button" class="small" data-ins="var">变量</button>
      <button type="button" class="small" data-ins="switch">开关</button>
      <button type="button" class="small" data-ins="item">物品</button>
      <button type="button" class="small" data-ins="settlement" title="执行一组物品、变量和开关指令">结算</button>`)}
    ${writingToolGroup('演出', `<button type="button" class="small" data-ins="pic">图片</button>
      <button type="button" class="small" data-ins="bust" title="显示人物立绘或退场（#立绘 人物 名称 左/中/右）">立绘</button>
      <button type="button" class="small" data-ins="weather" title="在剧情执行到这里时切换天气">天气</button>
      <button type="button" class="small" data-ins="light">光源与图层</button>
      <button type="button" class="small" data-ins="wait" title="停几秒">等待</button>
      <button type="button" class="small" data-ins="float" title="字从人物头上飘起来">飘字</button>
      <button type="button" class="small" data-ins="act" title="人物走几步、转身、冒气泡（移动路线）">移动</button>
      <button type="button" class="small" data-ins="outfit" title="切换人物关联的小人造型（#换装 人物 造型名）">换装</button>
      <button type="button" class="small" data-ins="balloon" title="人物头上冒气泡：！ ？ ♪ ♥ 怒 汗 乱 … 灯 Zzz">气泡</button>`)}
  </div>`;
}
function openScriptDialog(title, text, opts = {}) {
  const mapId = opts.mapId || 0;
  return openDialog(`<header><h3>${esc(title)}</h3><button class="quiet small" data-x>关闭</button></header>
    <div class="dbody">${scriptInsertBar()}
      <textarea id="gmScript" class="gm-script" spellcheck="false" aria-label="剧情写法" placeholder="#图 图片名&#10;#等待 1&#10;#气泡 ：到了"></textarea>
    </div><footer><span class="sp"></span><button data-x>取消</button><button class="primary" data-ok>确定</button></footer>`,
    (d, done) => {
      d.classList.add('dlg-wide');
      bindMenu(d);
      const ta = $('#gmScript', d);
      ta.value = text || '';
      const insert = s => {
        const a = ta.selectionStart, b = ta.selectionEnd, v = ta.value;
        const before = v.slice(0, a), after = v.slice(b);
        const pre = before && !before.endsWith('\n') ? '\n' : '';
        const post = after && !after.startsWith('\n') ? '\n' : '';
        ta.value = before + pre + s + post + after;
        const pos = (before + pre + s).length;
        ta.focus(); ta.setSelectionRange(pos, pos);
      };
      const go = {
        say: async () => { const n = await pickDialog('插入人物', 'lookup?kind=actor'); if (n) insert(n + '：'); },
        choice: async () => { const t = await choiceBuilder(); if (t) insert(t); },
        if: async () => { const c = await ifBuilder(); if (c) insert('#如果 ' + c + '\n#结束'); },
        tp: async () => { const t = await transferDialog(mapId); if (t) insert(transferLine(t)); },
        scene: async () => { const n = await scenePicker(); if (n) insert('#场景 ' + n); },
        quest: async () => { const line = await questCommandDialog(); if (line) insert(line); },
        game: async () => { await insertOrEditGame(ta, mapId, insert); },
        shop: async () => { const block = await shopWritingBlock(); if (block) insert(block); },
        var: async () => { const n = await pickNameOrCreate('插入变量', 'var'); if (n) insert('#变量 ' + n + ' + 1'); },
        switch: async () => { const n = await pickNameOrCreate('插入开关', 'switch'); if (n) insert('#开关 ' + n + ' 开'); },
        item: async () => { const n = await pickDialog('插入物品', 'lookup?kind=item'); if (n) insert('#物品 ' + n + ' +1'); },
        settlement: async () => { const n = await settlementPicker(); if (n) insert('#结算 ' + n); },
        pic: async () => { const n = await pickPictureDialog('插入图片'); if (n) insert('#图 ' + n); },
        bust: async () => { const l = await portraitInsertDialog(); if (l) insert(l); },
        weather: async () => { const line = await weatherDialog(); if (line) insert(line); },
        light: async () => { const line = await lightControlDialog(mapId); if (line) insert(line); },
        wait: async () => { const sec = await promptDialog('等待', '停几秒', '1'); if (sec && Number(sec) > 0) insert('#等待 ' + sec); },
        float: async () => { const who = await whoDialog('飘字：字从谁头上冒出来', ['画面']); if (who) insert('#飘字 ' + who + '：'); },
        act: async () => { const who = await whoDialog('移动路线：谁动'); if (who) insert('#移动 ' + who + ' '); },
        outfit: async () => { const l = await outfitDialog(); if (l) insert(l); },
        balloon: async () => { const l = await balloonLine(opts.defaultTarget || '本事件'); if (l) insert(l); },
      };
      $$('[data-ins]', d).forEach(b => b.onclick = () => Promise.resolve(go[b.dataset.ins]()).catch(e => toast(e.message, true)));
      $$('[data-x]', d).forEach(b => b.onclick = () => done(null));
      $('[data-ok]', d).onclick = () => done(ta.value.trim());
      ta.focus();
    });
}

function editBox(box, pg, at) {
  const sc = pg.script;
  if (!sc.editable) {
    box.innerHTML = `<div class="locked">这一页不能用编辑框改：${esc(sc.reason || '结构太复杂')}。下面是它现在的内容（只读）。</div>${cueSheet(pg.outline)}`;
    return;
  }
  const P = S.project;
  const inScene = !!pg.isScene;   // 场景（公共事件带场景标记）：能 #扮演、#传送 选人，播完自动换回主角
  box.innerHTML = `
    <div class="edtop">
      <div class="edmode"><div class="seg" role="tablist" aria-label="编辑方式">
          <button type="button" data-mode="blocks" title="一块块地改：台词直接改字，传送 / 变量这些是按钮，选项和条件能折叠">规范</button>
          <button type="button" data-mode="text" title="整页文字，按写法直接打">文本</button>
        </div>
        <div class="edins" role="toolbar" aria-label="插入"><span class="edins-k">插入</span>
          <button class="small" id="insSay" title="一句台词（选说话的人）">台词</button>
          <button class="small" id="insChoice" title="一组选项，每个选项下面写各自的内容">选项</button>
          <button class="small" id="insIf" title="条件分支：如果 … 否则 …">如果</button>
          ${writingToolGroup('事件', `<button class="small" id="insTp" title="传送：在地图上点要去的格子">传送</button>
            <button class="small" id="insScene" title="在这里播另一个场景 / 公共事件">场景</button>
            <button class="small" id="insQuest">任务</button><button class="small" id="insGame">游戏</button><button class="small" id="insShop">商店</button>`)}
          ${writingToolGroup('数值', `<button class="small" id="insVar">变量</button>
            <button class="small" id="insSwitch">开关</button>
            <button class="small" id="insItem">物品</button>
            <button class="small" id="insSettlement" title="执行一组物品、变量和开关指令">结算</button>
            <button class="small" id="collectSettlement" type="button">选中多行收成结算组</button>`)}
          ${writingToolGroup('演出', `<button class="small" id="insPic">图片</button>
            <button class="small" id="insBust" title="显示人物立绘或退场（#立绘 人物 名称 左/中/右）">立绘</button>
            <button class="small" id="insWeather" title="在剧情执行到这里时切换天气">天气</button>
            <button class="small" id="insLight">光源与图层</button>
            ${inScene ? '<button class="small" id="insAs" title="场景里主角的小人换成别人，场景播完自动换回">扮演</button>' : ''}
            <button class="small" id="insFloat" title="字从人物头上飘起来">飘字</button>
            <button class="small" id="insAct" title="人物走几步、转身、冒气泡（移动路线）">移动</button>
            <button class="small" id="insOutfit" title="切换人物关联的小人造型（#换装 人物 造型名）">换装</button>
            <button class="small" id="insBalloon" title="人物头上冒气泡：！ ？ ♪ ♥ 怒 汗 乱 … 灯 Zzz">气泡</button>`)}
          <button class="small quiet" id="blkUndo" title="撤销（Ctrl+Z）">撤销</button>
        </div>
      </div>
      <div class="dim edhint" id="edHint"></div>
    </div>
    <div class="blocks" id="blocks" tabindex="-1" hidden></div>
    <div class="editor"><div class="ed-flash" hidden aria-hidden="true"></div><div class="edstack"><pre aria-hidden="true"></pre><textarea spellcheck="false" aria-label="台词"></textarea></div></div>
    <div class="edplain" hidden>这台电脑上着色层和输入框的折行对不上，先关掉了颜色，免得看着改这一行、其实改到别的行（不影响保存）。</div>
    <div class="edbar">
      <button class="primary" id="saveTxt" disabled>保存台词</button>
      <button id="previewTxt" disabled>先看看会改什么</button>
      <button class="quiet" id="resetTxt" disabled>放弃修改</button>
      <span class="sp"></span><span class="dim" style="font-size:12.5px">Ctrl+S 保存</span>
    </div>
    <div id="edMsg"></div>
    ${writingHelp({ scene: inScene })}`;
  bindWritingHelp(box);
  bindMenu(box);
  const ta = $('textarea', box), pre = $('pre', box);
  let orig = sc.text;
  ta.value = orig;
  // 着色层（pre）和输入框（textarea）叠在同一个格子里（.edstack 是一格的 grid）：
  //   - 两层宽度天生一样；输入框跟着内容长高、自己永远不出滚动条，滚动的是外面的 .editor ——
  //     以前输入框自己滚，着色层要让出滚动条的宽度、同步 scrollTop：Windows 上滚动条宽度一缩放就不是整数，
  //     两层差零点几个像素，卡在边上的长行一个折一个不折，下面整体错一行（看着在改这一行，字却进了下一行）
  //   - 两层都关掉字距调整和连字（CSS），分成几段上色也不会改变字宽
  //   - 还是对不上（比如某台电脑的字体渲染特别）：两层高度不一样就关掉颜色，只留输入框，至少不会改错行
  const wrap = $('.editor', box), plainNote = $('.edplain', box);
  const MIN_H = 340;
  let userSized = false, setH = 0;
  const check = () => {
    // 两层折出来的总高度应该一样（输入框至少 MIN_H 高）
    const want = Math.max(pre.offsetHeight, MIN_H), got = Math.max(ta.scrollHeight, MIN_H);
    const off = Math.abs(want - got) > parseFloat(getComputedStyle(ta).lineHeight) * 0.5;
    wrap.classList.toggle('plain', off);
    plainNote.hidden = !off;
  };
  const fit = () => {
    const top = wrap.scrollTop;
    ta.style.height = 'auto';
    ta.style.height = ta.scrollHeight + 'px';
    wrap.scrollTop = top;
    // 框的高度：跟着内容长，最多占窗口的七成；拖过右下角改过高度就听用户的
    if (!userSized) { wrap.style.height = Math.min(Math.max(ta.offsetHeight, MIN_H) + 2, Math.round(window.innerHeight * 0.72)) + 'px'; setH = wrap.offsetHeight; }
    check();
  };
  const sync = () => { pre.innerHTML = paint(ta.value); };
  // 把光标那一行滚进框里：打字、按方向键浏览器自己会滚；按钮插进去的内容不会，靠着色层里同一个位置量出来
  const revealCaret = () => {
    const walker = document.createTreeWalker(pre, NodeFilter.SHOW_TEXT);
    let n, left = ta.selectionEnd, last = null;
    while ((n = walker.nextNode())) { last = n; if (left <= n.length) break; left -= n.length; }
    n = n || last;
    if (!n) return;
    const r = document.createRange();
    r.setStart(n, Math.min(left, n.length)); r.collapse(true);
    const rc = r.getClientRects()[0] || r.getBoundingClientRect(), wr = wrap.getBoundingClientRect();
    const lh = parseFloat(getComputedStyle(ta).lineHeight) || 24;
    if (rc.top < wr.top) wrap.scrollTop -= wr.top - rc.top + lh;
    else if (rc.bottom > wr.bottom) wrap.scrollTop += rc.bottom - wr.bottom + lh;
  };
  const dirty = () => {
    S.dirty = ta.value !== orig;
    ['#saveTxt', '#previewTxt', '#resetTxt'].forEach(s => $(s, box).disabled = !S.dirty);
  };
  ta.addEventListener('input', () => { sync(); fit(); dirty(); $('#edMsg', box).innerHTML = ''; });
  ta.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key === 's') { e.preventDefault(); if (S.dirty) save(); } });
  sync(); fit(); setTimeout(fit, 0);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);   // 字体晚到会改变折行
  // 宽度变了（窗口、侧栏）：折行变了，重新量高度；高度跟上次设的不一样 = 用户拖了右下角
  if (window.ResizeObserver) {
    let lastW = 0;
    new ResizeObserver(() => {
      if (setH && Math.abs(wrap.offsetHeight - setH) > 2) { userSized = true; setH = wrap.offsetHeight; }
      if (wrap.clientWidth !== lastW) { lastW = wrap.clientWidth; fit(); }
    }).observe(wrap);
  }
  // ---------- 规范 / 文本 两种样子：同一份文字（ta.value） ----------
  const blocksHost = $('#blocks', box);
  let blocks = null, mode = 'blocks';
  try { mode = localStorage.getItem('studio.editMode') === 'text' ? 'text' : 'blocks'; } catch { }
  const setMode = m => {
    mode = m;
    try { localStorage.setItem('studio.editMode', m); } catch { }
    $$('.edmode [data-mode]', box).forEach(b => b.classList.toggle('on', b.dataset.mode === m));
    blocksHost.hidden = m !== 'blocks';
    $('#blkUndo', box).hidden = m !== 'blocks';
    wrap.hidden = m === 'blocks';
    plainNote.hidden = m === 'blocks' || !wrap.classList.contains('plain');
    if (m === 'blocks') {
      if (!blocks) blocks = mountBlocks(blocksHost, { get: () => ta.value, set: v => { ta.value = v; dirty(); }, scene: inScene, mapId: at && at.type === 'map' ? at.map : 0, nameBox: !!P.nameBox, hintEl: $('#edHint', box), at, condLines: () => (pg.outline || []).filter(x => x.code === 111).map(x => x.i) });
      else blocks.reload();
    } else {
      if (blocks) { blocks.destroy(); }
      $('#edHint', box).textContent = '按写法直接打；「写法」里有全部写法';
      sync(); fit();
    }
  };
  $$('.edmode [data-mode]', box).forEach(b => b.onclick = () => { if (b.dataset.mode !== mode) setMode(b.dataset.mode); });
  $('#blkUndo', box).onclick = () => { if (blocks) blocks.undo(); };
  box.addEventListener('keydown', e => { if (mode === 'blocks' && (e.ctrlKey || e.metaKey) && e.key === 's') { e.preventDefault(); if (S.dirty) save(); } });
  const insert = s => {
    if (mode === 'blocks' && blocks) { blocks.insert(s); return; }
    const a = ta.selectionStart, b = ta.selectionEnd, v = ta.value;
    const before = v.slice(0, a), after = v.slice(b);
    const pre1 = before && !before.endsWith('\n') ? '\n' : '';
    const post = after && !after.startsWith('\n') ? '\n' : '';
    ta.value = before + pre1 + s + post + after;
    const pos = (before + pre1 + s).length;
    ta.focus({ preventScroll: true }); ta.setSelectionRange(pos, pos);
    sync(); fit(); dirty(); revealCaret();
  };
  const showMsg = html => { $('#edMsg', box).innerHTML = html; };
  async function save() {
    if (mode === 'blocks' && blocks) blocks.clean();   // 规范模式里插了台词又没写字的空行：不存
    $('#saveTxt', box).disabled = true;
    const sent = ta.value;   // 发出去的那一份：等回来的时候又打了字，就不重画（不然新打的字没了）
    try {
      const r = await api('text', { at, text: sent });
      toast(r.unchanged ? '没有改动' : '已保存台词');
      if (r.warnings && r.warnings.length) toast('提醒：' + r.warnings.slice(0, 2).join('；'));
      if (ta.value !== sent) { orig = sent; dirty(); toast('保存期间又改了几个字，还没保存'); return; }
      S.dirty = false;
      await refreshMaps();
      render({ force: true });
    } catch (e) {
      showMsg(`<div class="err">${esc(e.message)}</div>`);
      if (mode === 'blocks' && blocks) blocks.flag(e.message);
      dirty();
    }
  }
  $('#saveTxt', box).onclick = save;
  $('#resetTxt', box).onclick = () => { ta.value = orig; sync(); fit(); dirty(); showMsg(''); if (mode === 'blocks' && blocks) blocks.reload(); };
  $('#previewTxt', box).onclick = async () => {
    if (mode === 'blocks' && blocks) blocks.clean();
    try {
      const r = await api('preview', { at, text: ta.value });
      showMsg(`<div class="card previewbox"><h3>${r.unchanged ? '和原来一模一样，保存不会改任何数据' : '保存后这一页会变成这样'}${r.problems.length ? '' : ''}</h3>
        ${r.problems.length ? `<div class="err" style="margin:0 14px 8px">${r.problems.map(p => esc(`第 ${p.line + 1} 条：${p.msg}`)).join('\n')}</div>` : ''}
        ${r.unchanged ? '' : cueSheet(r.outline, { all: true }).replace('class="card cue"', 'class="cue"')}</div>`);
    } catch (e) { showMsg(`<div class="err">${esc(e.message)}</div>`); }
  };
  $('#insPic', box).onclick = async () => { const n = await pickPictureDialog('插入图片'); if (n) insert('#图 ' + n); };
  $('#insBust', box).onclick = async () => { const l = await portraitInsertDialog(); if (l) insert(l); };
  $('#insWeather', box).onclick = async () => { const line = await weatherDialog(); if (line) insert(line); };
  $('#insLight', box).onclick = async () => {
    try { const line = await lightControlDialog(at.type === 'map' ? at.map : 0); if (line) insert(line); }
    catch (e) { toast(e.message, true); }
  };
  $('#insSay', box).onclick = async () => { const n = await pickDialog('插入人物', 'lookup?kind=actor'); if (n) insert(n + '：'); };
  $('#insChoice', box).onclick = async () => { const t = await choiceBuilder(); if (t) insert(t); };
  $('#insIf', box).onclick = async () => { const c = await ifBuilder(); if (c) insert('#如果 ' + c + '\n#结束'); };
  $('#insItem', box).onclick = async () => { const n = await pickDialog('插入物品', 'lookup?kind=item'); if (n) insert('#物品 ' + n + ' +1'); };
  $('#insVar', box).onclick = async () => { const n = await pickNameOrCreate('插入变量', 'var'); if (n) insert('#变量 ' + n + ' + 1'); };
  $('#insSwitch', box).onclick = async () => { const n = await pickNameOrCreate('插入开关', 'switch'); if (n) insert('#开关 ' + n + ' 开'); };
  $('#insSettlement', box).onclick = async () => { const n = await settlementPicker(); if (n) insert('#结算 ' + n); };
  $('#collectSettlement', box).onclick = () => {
    if (mode === 'blocks') {
      setMode('text');
      ta.focus({ preventScroll: true });
      toast('选中要合并的几行，再点「数值 → 选中多行收成结算组」');
      return;
    }
    collectSettlementSelection(ta).catch(error => toast(error.message, true));
  };
  $('#insGame', box).onclick = async () => {
    try { await insertOrEditGame(ta,at.map,insert); }
    catch (error) { toast(error.message,true); }
  };
  $('#insQuest', box).onclick = async () => {
    try { const line = await questCommandDialog(); if (line) insert(line); }
    catch (error) { toast(error.message, true); }
  };
  $('#insScene', box).onclick = async () => {
    const n = await scenePicker();
    if (n) insert('#场景 ' + n);
  };
  $('#insShop', box).onclick = async () => { const block = await shopWritingBlock(); if (block) insert(block); };
  $('#insTp', box).onclick = async () => { const t = await transferDialog(at && at.type === 'map' ? at.map : 0, { scene: inScene }); if (t) insert(transferLine(t)); };
  if (inScene) $('#insAs', box).onclick = async () => { const l = await asDialog(); if (l) insert(l); };
  $('#insFloat', box).onclick = async () => { const who = await whoDialog('飘字：字从谁头上冒出来', ['画面']); if (who) insert('#飘字 ' + who + '：'); };
  $('#insAct', box).onclick = async () => { const who = await whoDialog('移动路线：谁动'); if (who) insert('#移动 ' + who + ' '); };
  $('#insOutfit', box).onclick = async () => { const l = await outfitDialog(); if (l) insert(l); };
  $('#insBalloon', box).onclick = async () => { const l = await balloonLine('本事件'); if (l) insert(l); };
  const flashEl = $('.ed-flash', wrap);
  let flashTimer = 0;
  function locateDialogueInScript(text, targetSay) {
    const rawLines = String(text || '').split('\n');
    const offsets = [];
    let pos = 0;
    for (const l of rawLines) { offsets.push(pos); pos += l.length + 1; }
    let inShop = false, dlgCount = 0;
    const candidates = [];
    for (let i = 0; i < rawLines.length; i++) {
      const m = /^((?:│ ?)*)(.*)$/.exec(rawLines[i]);
      let inner = m ? m[2] : rawLines[i];
      const km = /^[#＃]([1-6])(?:\s+([\s\S]*))?$/.exec(inner);
      if (km) inner = (km[2] || '').trim();
      if (inShop) {
        if (BLK_SHOP_END.test(inner)) inShop = false;
        continue;
      }
      if (BLK_SHOP_HEAD.test(inner)) { inShop = true; continue; }
      const kind = blkKind(inner);
      const isCaption = kind === 'cmd' && /^[#＃]\s*字幕[\s:：]/.test(inner);
      if (kind !== 'say' && !isCaption) continue;
      let endLine = i;
      if (kind === 'say') {
        while (endLine + 1 < rawLines.length) {
          const m2 = /^((?:│ ?)*)(.*)$/.exec(rawLines[endLine + 1]);
          let inner2 = m2 ? m2[2] : rawLines[endLine + 1];
          const km2 = /^[#＃]([1-6])(?:\s+([\s\S]*))?$/.exec(inner2);
          if (km2) inner2 = (km2[2] || '').trim();
          if (blkKind(inner2) === 'more') endLine++;
          else break;
        }
      }
      candidates.push({ dlgIndex: dlgCount++, lineIdx: i, endLine, start: offsets[i], end: offsets[endLine] + rawLines[endLine].length, raw: rawLines.slice(i, endLine + 1).join('\n') });
    }
    if (targetSay?.dlgIndex != null && candidates[targetSay.dlgIndex]) return candidates[targetSay.dlgIndex];
    const first = String(targetSay?.lines?.[0] || '').trim();
    if (first) {
      const byText = candidates.find(c => c.raw.includes(first));
      if (byText) return byText;
    }
    return candidates[0] || null;
  }
  function highlightSay(targetSay, focus = false) {
    const hit = locateDialogueInScript(ta.value, targetSay);
    if (!hit) return;
    if (mode === 'blocks' && blocks) {
      if (focus) blocksHost.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      blocks.focusLine(hit.lineIdx, focus);
      return;
    }
    sync(); fit();
    const walker = document.createTreeWalker(pre, NodeFilter.SHOW_TEXT);
    let n, left = hit.start, last = null;
    while ((n = walker.nextNode())) { last = n; if (left <= n.length) break; left -= n.length; }
    n = n || last;
    if (n) {
      const r = document.createRange();
      r.setStart(n, Math.min(left, n.length));
      r.collapse(true);
      const rc = r.getClientRects()[0] || r.getBoundingClientRect();
      const wr = wrap.getBoundingClientRect();
      const lh = parseFloat(getComputedStyle(ta).lineHeight) || 24.5;
      const lineTopInWrap = wrap.scrollTop + (rc.top - wr.top);
      const targetScroll = Math.max(0, lineTopInWrap - Math.max(lh * 2, (wrap.clientHeight - lh * (hit.endLine - hit.lineIdx + 1)) / 2));
      if (focus) wrap.scrollIntoView({ block: 'center', behavior: 'smooth' });
      wrap.scrollTo({ top: targetScroll, behavior: 'smooth' });
      if (flashEl) {
        clearTimeout(flashTimer);
        flashEl.style.top = Math.max(6, lineTopInWrap - 3) + 'px';
        flashEl.style.height = Math.max(lh, (hit.endLine - hit.lineIdx + 1) * lh + 6) + 'px';
        flashEl.hidden = false;
        flashTimer = setTimeout(() => { flashEl.hidden = true; }, 1800);
      }
    }
    if (focus) {
      ta.focus({ preventScroll: true });
      ta.setSelectionRange(hit.start, hit.end);
    }
  }
  setMode(mode);
  return { highlightSay };
}


async function conditionDialog(mapId, evId, pageIndex, pg, people) {
  const [sw, vr, it, ac] = await Promise.all([lookup('switch'), lookup('var'), lookup('item'), lookup('actor')]);
  const c = pg.conditions;
  // 没勾的条件先藏起来，用「加条件」把要的那一种拿出来；勾上的照常显示
  const row = (key, label, inner) => `<div class="frow" data-row="${key}" ${c[key + 'Valid'] ? '' : 'hidden'}><input type="checkbox" id="c_${key}" ${c[key + 'Valid'] ? 'checked' : ''}><label for="c_${key}">${label}</label><div class="ins">${inner}</div></div>`;
  const TR = ['按确定键', '玩家接触', '事件接触', '自动执行', '并行处理'], PR = ['在角色下方', '与角色同层', '在角色上方'];
  const r = await openDialog(`<header><h3>第 ${pageIndex + 1} 页：什么时候出现、怎么触发</h3></header>
    <div class="dbody">
      <div class="csec"><span class="csec-t">出现条件</span><span class="faint" id="cNone">没有条件，一直出现</span><span class="faint" id="cAnd" hidden>勾上的要同时满足</span></div>
      ${row('switch1', '开关', `<select id="v_switch1">${options(sw, c.switch1Id)}</select><span class="dim">为开</span>`)}
      ${row('switch2', '开关', `<select id="v_switch2">${options(sw, c.switch2Id)}</select><span class="dim">为开</span>`)}
      ${row('variable', '变量', `<select id="v_variable">${options(vr, c.variableId)}</select><span class="dim">≥</span><input class="n num" id="v_value" type="number" value="${c.variableValue}">`)}
      ${row('selfSwitch', '独立开关', `<select id="v_self">${['A', 'B', 'C', 'D'].map(x => `<option ${c.selfSwitchCh === x ? 'selected' : ''}>${x}</option>`).join('')}</select><span class="dim">为开</span>`)}
      ${row('item', '持有物品', `<select id="v_item">${options(it, c.itemId)}</select>`)}
      ${row('actor', '角色在队伍', `<select id="v_actor">${options(ac, c.actorId)}</select>`)}
      <div class="page-extra-conditions" id="extraPageConditions"></div>
      <div class="addcond"><span class="dim">＋ 加条件</span>${Object.entries(PAGE_CONDITION_FIELDS).map(([kind, { label }]) => `<button type="button" class="small" data-add="${kind}">${label}</button>`).join('')}</div>
      ${stagePlaceHtml()}
      ${(() => {
        const ps = (people || []).filter(p => p.vars.length || p.switches.length);
        if (!ps.length) return '';
        return `<div class="cpeople">
          <div class="who">这个事件里的人常用的数值，点一下填进条件：${ps.length > 1 ? ps.map((p, i) => `<button type="button" class="cwho${i ? '' : ' on'}" data-cwho="${i}">${esc(p.name)}</button>`).join('') : `<a href="#/people/${enc(ps[0].key)}">${esc(ps[0].name)}</a>`}</div>
          ${ps.map((p, i) => `<div class="cset" data-cset="${i}" ${i ? 'hidden' : ''}>
            ${p.vars.length ? `<div class="chips"><span class="dim">变量</span>${p.vars.slice(0, 6).map(x => `<button type="button" data-cvar="${x.id}" title="${esc(x.why.join(' · '))}">${x.id} ${esc(x.name || '未命名')}</button>`).join('')}</div>` : ''}
            ${p.switches.length ? `<div class="chips"><span class="dim">开关</span>${p.switches.slice(0, 6).map(x => `<button type="button" data-csw="${x.id}" title="${esc(x.why.join(' · '))}">${x.id} ${esc(x.name || '未命名')}</button>`).join('')}</div>` : ''}
            <div class="cmeta">${p.says ? '在这个事件里说 ' + p.says + ' 句' : ''}${p.appears ? (p.says ? '，' : '') + '是这个事件的小人' : ''}。<a href="#/people/${enc(p.key)}">看${esc(p.name)}的全部数值</a></div>
          </div>`).join('')}
        </div>`;
      })()}
      <div class="cnew"><button type="button" class="small quiet" id="cNewBtn">＋ 没有合适的？新建开关 / 变量</button>
        <div id="cNewForm" class="cnewform" hidden>
          <select id="cnKind" aria-label="类型"><option value="var">变量</option><option value="switch">开关</option></select>
          <select id="cnWho" aria-label="属于谁"><option value="">不属于谁</option>${(people || []).map(p => `<option value="${esc(p.key)}">属于${esc(p.name)}</option>`).join('')}</select>
          <input id="cnName" placeholder="名字，比如 好感度" maxlength="30">
          <button type="button" class="small primary" id="cnOk">新建并填进条件</button>
          ${S.project?.variableRules ? passiveFields() : ''}
        </div></div>
      <div class="csec"><span class="csec-t">触发和图像</span></div>
      <div class="fgrid">
        <label for="v_trigger">触发方式</label><select id="v_trigger">${TR.map((t, i) => `<option value="${i}" ${pg.trigger === i ? 'selected' : ''}>${t}</option>`).join('')}</select>
        <span>图像</span><div class="imgrow"><span class="pspr" id="cImg"></span><span class="dim" id="cImgName" style="font-size:12.5px"></span><button type="button" class="small" id="cImgPick">换图像</button></div>
      </div>
      <div class="fnote" id="autoNote" hidden>自动执行会挡住玩家操作，直到这一页把条件改掉（比如打开独立开关）；不想挡就用并行处理。</div>
      <details class="cmore"><summary>更多设置</summary>
        <div class="fgrid"><label for="v_prio">优先级</label><select id="v_prio">${PR.map((t, i) => `<option value="${i}" ${pg.priorityType === i ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
        <div class="fnote">在角色下方 / 上方 = 玩家能从它身上走过去；与角色同层 = 挡路，碰到才触发。</div>
      </details>
      <div id="cErr"></div>
    </div>
    <footer><span class="sp"></span><button data-x>取消</button><button class="primary" data-ok>保存条件</button></footer>`,
    (d, done) => {
      const conditions = bindPageConditions(d, c, { switch: sw, var: vr, item: it, actor: ac });
      $('#v_trigger', d).onchange = () => { $('#autoNote', d).hidden = Number($('#v_trigger', d).value) !== 3; };
      $('#autoNote', d).hidden = pg.trigger !== 3;
      bindStagePlace(d, conditions);
      $$('[data-cwho]', d).forEach(b => b.onclick = () => {
        $$('[data-cwho]', d).forEach(x => x.classList.toggle('on', x === b));
        $$('[data-cset]', d).forEach(x => { x.hidden = x.dataset.cset !== b.dataset.cwho; });
      });
      // 人物常用数值：点了直接填进条件
      $$('[data-cvar]', d).forEach(b => b.onclick = () => conditions.add('var', { id: Number(b.dataset.cvar) }));
      $$('[data-csw]', d).forEach(b => b.onclick = () => conditions.add('switch', { id: Number(b.dataset.csw) }));
      // 就地新建开关 / 变量（属于某人时名字存成「人名·名字」并手动关联），建好直接选上
      $('#cNewBtn', d).onclick = () => { const f = $('#cNewForm', d); f.hidden = !f.hidden; if (!f.hidden) $('#cnName', d).focus(); };
      if ((people || []).length) $('#cnWho', d).value = people[0].key;
      const cnPassive = bindPassiveFields(d, () => $('#cnKind', d).value === 'var');
      if (cnPassive) $('#cnKind', d).onchange = cnPassive.sync;
      const cnSubmit = async () => {
        const kind = $('#cnKind', d).value, who = $('#cnWho', d).value, nm = $('#cnName', d).value.trim();
        if (!nm) { $('#cnName', d).focus(); return; }
        try {
          const passive = kind === 'var' ? cnPassive?.value() : undefined;
          const x = who ? await api('person/newvar', { key: who, kind, label: nm, view: false, passive }) : await api('name', { kind, id: 'new', name: nm, passive });
          S.lookups = {};
          conditions.addChoice(kind, x);
          $('#cnName', d).value = ''; $('#cNewForm', d).hidden = true;
          toast(`已新建${kind === 'var' ? '变量' : '开关'} ${x.id}「${x.name}」，已填进条件`);
        } catch (e) { $('#cErr', d).innerHTML = `<div class="err">${esc(e.message)}</div>`; }
      };
      $('#cnOk', d).onclick = cnSubmit;
      $('#cnName', d).onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); cnSubmit(); } };
      // 图像
      let image = null;
      const im0 = pg.image || {};
      const showImg = im => {
        const box = $('#cImg', d);
        box.innerHTML = '';
        if (im.characterName) {
          loadSheet(im.characterName).then(sh => { if (!sh) return; const f = frameOf(sh, im.characterName, im.characterIndex, im.direction, im.pattern); const cv = document.createElement('canvas'); cv.width = f.pw; cv.height = f.ph; cv.className = 'sprcv'; cv.style.height = '48px'; cv.style.width = 48 * f.pw / f.ph + 'px'; cv.getContext('2d').drawImage(sh, f.sx, f.sy, f.pw, f.ph, 0, 0, f.pw, f.ph); box.appendChild(cv); });
          $('#cImgName', d).textContent = im.characterName + (isBigSheet(im.characterName) ? '' : ' 第 ' + ((im.characterIndex || 0) + 1) + ' 个') + ' · ' + ({ 2: '朝下', 4: '朝左', 6: '朝右', 8: '朝上' })[im.direction || 2];
        } else { box.innerHTML = '<span class="pnone">无</span>'; $('#cImgName', d).textContent = im.tileId ? '图块' : '没有图像'; }
      };
      showImg(im0);
      // 选小人要用同一个弹窗：先记下现在填的条件，关掉这个弹窗去选，选完再打开回来
      $('#cImgPick', d).onclick = () => done({ pick: snapshot(), image });
      const snapshot = () => {
        const v = id => $('#' + id, d).value, ck = id => $('#' + id, d).checked;
        return {
          trigger: Number(v('v_trigger')), priorityType: Number(v('v_prio')),
          conditions: {
            switch1Valid: ck('c_switch1'), switch1Id: Number(v('v_switch1')), switch2Valid: ck('c_switch2'), switch2Id: Number(v('v_switch2')),
            variableValid: ck('c_variable'), variableId: Number(v('v_variable')), variableValue: Number(v('v_value')),
            selfSwitchValid: ck('c_selfSwitch'), selfSwitchCh: v('v_self'), itemValid: ck('c_item'), itemId: Number(v('v_item')),
            actorValid: ck('c_actor'), actorId: Number(v('v_actor')),
            [EXTRA_PAGE_CONDITIONS]: conditions.extras(),
          },
        };
      };
      if (pg._image) image = pg._image;
      $('[data-x]', d).onclick = () => done(null);
      $('[data-ok]', d).onclick = async () => {
        const body = { map: mapId, ev: evId, page: pageIndex, ...snapshot() };
        if (image) body.image = image;
        try {
          if (body.conditions[EXTRA_PAGE_CONDITIONS].length && !pg.supportsExtraConditions) {
            throw new Error('当前工作台服务需要重新启动才能保存追加条件。');
          }
          await api('page/settings', body);
          done(true);
        } catch (e) {
          const error = $('#cErr', d);
          error.innerHTML = `<div class="err" role="alert">${esc(e.message)}</div>`;
          error.scrollIntoView({ block: 'nearest' });
        }
      };
    });
  if (r && r.pick) {
    const cur = r.image || pg.image || {};
    const s = await spritePicker({ name: cur.characterName, index: cur.characterIndex, dir: cur.direction, pattern: cur.pattern }, { title: '这一页的图像' });
    const image = s ? { characterName: s.name, characterIndex: s.index, direction: s.dir, pattern: s.pattern } : r.image;
    return conditionDialog(mapId, evId, pageIndex, { ...pg, ...r.pick, image: image || pg.image, _image: image }, people);
  }
  if (r) { toast('已保存条件'); await refreshMaps(); render(); }
}
