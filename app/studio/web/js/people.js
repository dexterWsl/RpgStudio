'use strict';
// 人物：行走图帧、动画、人物列表、人物页、新建 / 改人物、选小人 / 选头像
// ---------- 人物 / 小人 ----------
// 行走图一格：普通图 4×2 个人、每人 N 列（默认 3 列姿势）× 4 行（朝向 下左右上）；名字带 $ 的图只有一个人
const isBigSheet = name => /^[!]*\$/.test(name || '');
function spriteFrameSpec(name, override) {
  const raw = override || (typeof S !== 'undefined' && S.project && S.project.spriteFrames && S.project.spriteFrames[name]);
  if (!raw || !(Number(raw.frames) >= 2)) return { frames: 3, idle: 1, loop: 'pingpong', speed: 1, custom: false };
  const frames = Math.min(64, Math.max(2, Math.floor(Number(raw.frames))));
  const defaultIdle = frames === 3 ? 1 : 0;
  const idle = Number.isInteger(Number(raw.idle)) ? Math.max(0, Math.min(frames - 1, Number(raw.idle))) : defaultIdle;
  const loop = raw.loop === 'pingpong' || raw.loop === 'cycle' ? raw.loop : (frames === 3 ? 'pingpong' : 'cycle');
  const speed = Number(raw.speed) > 0 ? Math.max(0.25, Math.min(4, Number(raw.speed))) : 1;
  return { frames, idle, loop, speed, custom: frames !== 3 || idle !== 1 || loop !== 'pingpong' || speed !== 1 };
}
function spritePatternAt(spec, step) {
  const n = spec.frames || 3;
  if (spec.loop === 'pingpong') {
    const span = Math.max(1, (n - 1) * 2);
    const p = ((step % span) + span) % span;
    return p < n ? p : span - p;
  }
  return ((step % n) + n) % n;
}
function frameOf(img, name, index, dir, pattern, overrideSpec) {
  const big = isBigSheet(name);
  const spec = spriteFrameSpec(name, overrideSpec);
  const frames = spec.frames;
  const pw = img.naturalWidth / (big ? frames : frames * 4), ph = img.naturalHeight / (big ? 4 : 8);
  const ci = big ? 0 : index || 0;
  const row = Math.floor(ci / 4) * 4 + Math.max(0, (dir || 2) / 2 - 1);
  const pat = pattern == null ? spec.idle : (((Math.floor(pattern) % frames) + frames) % frames);
  const col = (ci % 4) * frames + pat;
  return { sx: col * pw, sy: row * ph, pw, ph };
}
// 会走路的小预览：所有画布共用一个高频节拍器，按各自行走图的帧数与步频独立推进；画布移出页面自动停
const ANIM = new Set();
const reduceMotion = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
const ANIM_TICK = 40;
setInterval(() => {
  for (const a of ANIM) {
    if (!a.cv.isConnected) { ANIM.delete(a); continue; }
    a.acc = (a.acc || 0) + ANIM_TICK;
    const wait = a.wait || 190;
    if (a.acc < wait) continue;
    a.acc %= wait;
    a.step = (a.step || 0) + 1;
    a.draw(spritePatternAt(a.spec, a.step));
  }
}, ANIM_TICK);
async function spriteCanvas(name, index, dir, size, animate, sub, overrideSpec) {
  const cv = document.createElement('canvas');
  cv.className = 'sprcv';
  const im = await (sub === 'faces' ? loadFace(name) : loadSheet(name));
  if (!im) { cv.width = cv.height = 8; return cv; }
  if (sub === 'faces') {
    const fw = im.naturalWidth / 4, fh = im.naturalHeight / 2;
    cv.width = fw; cv.height = fh;
    cv.getContext('2d').drawImage(im, (index % 4) * fw, Math.floor(index / 4) * fh, fw, fh, 0, 0, fw, fh);
    cv.style.width = size + 'px'; cv.style.height = size * fh / fw + 'px';
    return cv;
  }
  const spec = spriteFrameSpec(name, overrideSpec);
  const f0 = frameOf(im, name, index, dir, spec.idle, spec);
  cv.width = Math.max(1, Math.round(f0.pw)); cv.height = Math.max(1, Math.round(f0.ph));
  const k = size / Math.max(f0.pw, f0.ph);
  cv.style.width = f0.pw * k + 'px'; cv.style.height = f0.ph * k + 'px';
  const ctx = cv.getContext('2d');
  const draw = pat => { const f = frameOf(im, name, index, dir, pat, spec); ctx.clearRect(0, 0, cv.width, cv.height); ctx.drawImage(im, f.sx, f.sy, f.pw, f.ph, 0, 0, cv.width, cv.height); };
  draw(spec.idle);
  if (animate && !reduceMotion) {
    const wait = Math.max(45, Math.round(190 * (3 / spec.frames) / (spec.speed || 1)));
    ANIM.add({ cv, draw, spec, wait, acc: 0, step: 0 });
  }
  return cv;
}
const faceCache = new Map();
function loadFace(name) {
  if (!faceCache.has(name)) faceCache.set(name, new Promise(res => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = img('faces', name); }));
  return faceCache.get(name);
}
// 上传 / 改过之后要重新拉图
function forgetImage(sub, name) { IMGV[sub + '/' + name] = Date.now(); (sub === 'faces' ? faceCache : charCache).delete(name); }
async function mountSprite(el, name, index, dir, size, animate, sub, overrideSpec) {
  if (!el || !name) return;
  el.innerHTML = '';
  el.appendChild(await spriteCanvas(name, index, dir, size, animate, sub, overrideSpec));
}

// ---------- 人物列表：主要人物收藏置顶 + NPC 阵营分组 + 自定义标签 ----------
const STAR_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.4l2.92 5.92 6.53.95-4.72 4.6 1.11 6.5L12 17.3l-5.84 3.07 1.11-6.5-4.72-4.6 6.53-.95L12 2.4z"/></svg>';
const TAG_SVG = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 3.5h5.8l7.2 7.2-5.8 5.8-7.2-7.2V3.5z"/><circle cx="7.2" cy="7.2" r="1.15" fill="currentColor" stroke="none"/></svg>';
const DEFAULT_FACTION_COLORS = ['#5aa9e6', '#f2c14e', '#e48fb6', '#5fc98a', '#b39ddb', '#68c3cf', '#e6955a', '#e5757e', '#8ea4c8', '#a8d672'];

function normalizePersonItem(meta, key) {
  const item = meta && meta.items && meta.items[key];
  return {
    role: (item && item.role) || '',
    faction: (item && item.faction) || '',
    tags: Array.isArray(item && item.tags) ? item.tags : [],
  };
}

function collectPeopleTags(meta) {
  const counts = new Map();
  for (const item of Object.values((meta && meta.items) || {})) {
    for (const tag of (item && item.tags) || []) counts.set(tag, (counts.get(tag) || 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh-CN')).map(([tag, count]) => ({ tag, count }));
}

// 归类规则：
//   1. 主要人物（黄色五角星 role === 'main'）：置顶排在最前，所属阵营作为标签写在小人下面
//   2. NPC（非主要人物，且分配了阵营或显式标为 role === 'npc'）：按阵营 1、阵营 2…分组展示；未分阵营的 NPC 紧随其后
//   3. 未分类人物：其余数据库角色 + 只在台词里出现的说话人
function classifyPeople(people, meta, filter = {}) {
  const factions = (meta && meta.factions) || [];
  const factionById = new Map(factions.map(f => [f.id, f]));
  const factionOrder = new Map(factions.map((f, i) => [f.id, i]));
  const q = String(filter.q || '').trim().toLowerCase();
  const roleFilter = filter.role || 'all';       // all | main | npc | plain
  const factionFilter = filter.faction || 'all'; // all | none | <factionId>
  const tagFilter = filter.tag || '';

  const enriched = people.map(p => {
    const info = normalizePersonItem(meta, p.key);
    const factionObj = info.faction ? (factionById.get(info.faction) || null) : null;
    const isMain = info.role === 'main';
    const isNpc = !isMain && (info.role === 'npc' || !!factionObj);
    const bucket = isMain ? 'main' : isNpc ? 'npc' : 'plain';
    return { ...p, meta: info, factionObj, isMain, isNpc, bucket };
  });

  const stats = {
    total: enriched.length,
    main: enriched.filter(p => p.isMain).length,
    npc: enriched.filter(p => p.isNpc).length,
    plain: enriched.filter(p => p.bucket === 'plain').length,
    hasAnyMeta: factions.length > 0 || enriched.some(p => p.isMain || p.isNpc || p.meta.tags.length > 0),
    byFaction: Object.fromEntries(factions.map(f => [f.id, { total: 0, main: 0, npc: 0 }])),
    noFaction: 0,
  };
  for (const p of enriched) {
    if (p.factionObj && stats.byFaction[p.factionObj.id]) {
      stats.byFaction[p.factionObj.id].total++;
      if (p.isMain) stats.byFaction[p.factionObj.id].main++;
      else stats.byFaction[p.factionObj.id].npc++;
    } else stats.noFaction++;
  }

  const matches = p => {
    if (roleFilter !== 'all' && p.bucket !== roleFilter) return false;
    if (factionFilter === 'none' && p.factionObj) return false;
    if (factionFilter !== 'all' && factionFilter !== 'none' && (!p.factionObj || p.factionObj.id !== factionFilter)) return false;
    if (tagFilter && !p.meta.tags.includes(tagFilter)) return false;
    if (q) {
      const hay = [p.name, p.nickname, p.factionObj ? p.factionObj.name : '', ...p.meta.tags, p.isMain ? '主要人物' : p.isNpc ? 'npc' : ''].join(' ').toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  };

  const visible = enriched.filter(matches);
  const sortPeople = (a, b) => (a.speakerOnly - b.speakerOnly) || (a.actorId && b.actorId ? a.actorId - b.actorId : b.lines - a.lines);
  const mainList = visible.filter(p => p.isMain).sort((a, b) => {
    const fa = a.factionObj ? factionOrder.get(a.factionObj.id) : 9999;
    const fb = b.factionObj ? factionOrder.get(b.factionObj.id) : 9999;
    return (fa - fb) || sortPeople(a, b);
  });

  const npcGroups = [];
  for (const f of factions) {
    if (factionFilter !== 'all' && factionFilter !== f.id) continue;
    const list = visible.filter(p => p.isNpc && p.factionObj && p.factionObj.id === f.id).sort(sortPeople);
    // 刚建好的空阵营在未按关键词/标签过滤且可见 NPC 时保留展示，方便直接「＋ 添加 NPC」
    const showEmpty = !q && !tagFilter && (roleFilter === 'all' || roleFilter === 'npc');
    if (list.length || showEmpty) npcGroups.push({ faction: f, people: list });
  }
  const unassignedNpcs = visible.filter(p => p.isNpc && !p.factionObj).sort(sortPeople);
  const plainActors = visible.filter(p => p.bucket === 'plain' && !p.speakerOnly).sort(sortPeople);
  const plainSpeakers = visible.filter(p => p.bucket === 'plain' && p.speakerOnly).sort(sortPeople);

  return { enriched, visible, stats, mainList, npcGroups, unassignedNpcs, plainActors, plainSpeakers };
}

function factionChipHtml(faction, extraClass = '') {
  if (!faction) return '';
  return `<span class="pf-pill ${extraClass}" style="--fc:${esc(faction.color)}" title="${esc(faction.name)}"><i class="fdot"></i><span>${esc(faction.name)}</span></span>`;
}

async function viewPeople(main) {
  main.innerHTML = '<div class="loading">正在统计人物…</div>';
  const r = await api('people');
  const state = { q: '', role: 'all', faction: 'all', tag: '' };
  let meta = r.meta || { factions: [], items: {}, colors: DEFAULT_FACTION_COLORS };
  const looksMap = r.looks || {};
  const canWrite = r.canWrite !== false;

  const peopleByKey = new Map(r.people.map(p => [p.key, p]));
  const actorsTotal = r.people.filter(p => !p.speakerOnly).length;
  const speakersTotal = r.people.filter(p => p.speakerOnly).length;

  main.innerHTML = `<div class="page wide">
    <div class="titlebar">
      <h1>人物</h1>
      <span class="dim" id="peopleSummary"></span>
      <span class="sp"></span>
      ${canWrite ? '<button class="small" id="manageFactions">管理阵营</button>' : ''}
      <a class="tag" href="#/sprites">小人库</a>
      <a class="tag" href="#/people/enemies">敌人管理</a>
      <button class="small" id="worldClock">世界时间</button>
      <button class="primary small" id="newActor">新增人物</button>
    </div>
    <div class="people-toolbar">
      <div class="filters people-filter-row">
        <input type="search" id="pq" placeholder="按名字、称号、阵营或标签筛选">
        <div class="seg" id="pRoleSeg">
          <button type="button" data-role="all" class="on">全部</button>
          <button type="button" data-role="main">★ 主要人物</button>
          <button type="button" data-role="npc">NPC</button>
          <button type="button" data-role="plain">未分类</button>
        </div>
      </div>
      <div class="people-chips" id="pChips" hidden></div>
    </div>
    <div id="peopleBoard"></div>
  </div>`;

  const summaryEl = $('#peopleSummary', main);
  const chipsEl = $('#pChips', main);
  const boardEl = $('#peopleBoard', main);

  const cardHtml = (p, mode) => {
    // mode: 'main' | 'npc' | 'plain'
    // 主要人物：阵营直接作为标签写在小人下面；未设阵营时留空整洁
    const underSprite = mode === 'main' && p.factionObj
      ? `<span class="pcard-under">${factionChipHtml(p.factionObj, 'compact')}</span>`
      : '';
    const extraLooks = p.actorId ? (looksMap[String(p.actorId)] || []).length : 0;
    const extraTags = [
      p.speakerOnly && mode !== 'plain' ? '<span class="ptag speaker">说话人</span>' : '',
      extraLooks ? `<span class="ptag looks-count">+${extraLooks} 套小人</span>` : '',
      ...p.meta.tags.map(t => `<span class="ptag">${esc(t)}</span>`),
    ].filter(Boolean).join('');
    const starTitle = p.isMain ? '已收藏为主要人物（点击取消）' : '收藏为主要人物并置顶';
    return `<div class="pcard card ${p.isMain ? 'is-main' : ''} ${mode === 'npc' ? 'is-npc' : ''}" data-key="${esc(p.key)}" ${p.factionObj ? `style="--fc:${esc(p.factionObj.color)}"` : ''}>
      <a class="pcard-link" href="#/people/${enc(p.key)}">
        <span class="pcard-visual">
          <span class="pspr" data-spr="${esc(p.sprite ? p.sprite.name : '')}" data-idx="${p.sprite ? p.sprite.index : 0}">${p.sprite ? '' : '<span class="pnone">无</span>'}</span>
          ${underSprite}
        </span>
        <span class="pmeta">
          <b>${esc(p.name)}</b>
          ${p.nickname ? `<small class="pnick">${esc(p.nickname)}</small>` : ''}
          <small class="faint">${p.actorId ? '角色 ' + p.actorId + ' · ' : ''}${p.lines} 句台词 · ${p.pages} 页</small>
          ${extraTags ? `<span class="ptags">${extraTags}</span>` : ''}
        </span>
      </a>
      ${canWrite ? `<div class="pcard-acts">
        <button type="button" class="pstar ${p.isMain ? 'on' : ''}" data-star="${esc(p.key)}" aria-pressed="${p.isMain ? 'true' : 'false'}" title="${starTitle}">${STAR_SVG}</button>
        <button type="button" class="ptagbtn" data-edit-meta="${esc(p.key)}" title="设置阵营与标签">${TAG_SVG}</button>
      </div>` : (p.isMain ? `<div class="pcard-acts"><span class="pstar on readonly" title="主要人物">${STAR_SVG}</span></div>` : '')}
    </div>`;
  };

  const renderBoard = () => {
    const view = classifyPeople(r.people, meta, state);
    const { stats } = view;
    if (stats.hasAnyMeta) {
      summaryEl.textContent = `主要人物 ${stats.main} · NPC ${stats.npc} · 共 ${stats.total} 人`;
    } else {
      summaryEl.textContent = `数据库角色 ${actorsTotal} 个，另有 ${speakersTotal} 个只在台词里出现的说话人`;
    }

    // 阵营 & 自定义标签快捷筛选芯片
    const tags = collectPeopleTags(meta);
    if (meta.factions.length || tags.length) {
      chipsEl.hidden = false;
      const factionBtns = meta.factions.length ? [
        `<button type="button" class="pfilter-chip ${state.faction === 'all' ? 'on' : ''}" data-ff="all">全部阵营</button>`,
        ...meta.factions.map(f => {
          const c = stats.byFaction[f.id] || { total: 0 };
          return `<button type="button" class="pfilter-chip pf-tinted ${state.faction === f.id ? 'on' : ''}" data-ff="${esc(f.id)}" style="--fc:${esc(f.color)}"><i class="fdot"></i><span>${esc(f.name)}</span><em>${c.total}</em></button>`;
        }),
        `<button type="button" class="pfilter-chip ${state.faction === 'none' ? 'on' : ''}" data-ff="none">无阵营<em>${stats.noFaction}</em></button>`,
      ].join('') : '';
      const tagBtns = tags.length ? `<span class="pfilter-sep">标签</span>` + tags.map(({ tag, count }) =>
        `<button type="button" class="pfilter-chip tag-chip ${state.tag === tag ? 'on' : ''}" data-ft="${esc(tag)}">#${esc(tag)}<em>${count}</em></button>`
      ).join('') : '';
      chipsEl.innerHTML = factionBtns + tagBtns;
    } else {
      chipsEl.hidden = true;
      chipsEl.innerHTML = '';
    }

    const parts = [];
    // 1. 主要人物区（黄色五角星收藏，置顶最前，阵营标签在小人下面）
    if (view.mainList.length) {
      parts.push(`<section class="psec psec-main">
        <div class="psec-head">
          <h2 class="psec-title"><span class="pstar-mark">${STAR_SVG}</span>主要人物</h2>
          <span class="dim">${view.mainList.length} 人 · 阵营标签显示在小人下方</span>
        </div>
        <div class="pgrid pgrid-main">${view.mainList.map(p => cardHtml(p, 'main')).join('')}</div>
      </section>`);
    }

    // 2. 下方：NPC 按不同阵营标识分组展示（阵营 1 一些 NPC、阵营 2 一些 NPC…）
    if (view.npcGroups.length || view.unassignedNpcs.length) {
      const npcBlocks = [];
      for (let idx = 0; idx < view.npcGroups.length; idx++) {
        const g = view.npcGroups[idx];
        const f = g.faction;
        npcBlocks.push(`<div class="pfaction-group card" style="--fc:${esc(f.color)}">
          <div class="pfaction-head">
            <span class="pfaction-badge"><i class="fdot"></i><strong>${esc(f.name)}</strong></span>
            <span class="dim">${g.people.length} 位 NPC</span>
            <span class="sp"></span>
            ${canWrite ? `<button type="button" class="small quiet" data-faction-add="${esc(f.id)}">＋ 添加 NPC</button>
              <button type="button" class="small quiet" data-faction-edit="${esc(f.id)}">编辑</button>` : ''}
          </div>
          ${g.people.length
            ? `<div class="pgrid">${g.people.map(p => cardHtml(p, 'npc')).join('')}</div>`
            : `<div class="pfaction-empty dim">该阵营暂无 NPC${canWrite ? '，点右上角「＋ 添加 NPC」或人物卡片上的标签按钮加入' : ''}</div>`}
        </div>`);
      }
      if (view.unassignedNpcs.length) {
        npcBlocks.push(`<div class="pfaction-group card pfaction-unassigned">
          <div class="pfaction-head">
            <span class="pfaction-badge unassigned"><i class="fdot"></i><strong>未分阵营 NPC</strong></span>
            <span class="dim">${view.unassignedNpcs.length} 人</span>
          </div>
          <div class="pgrid">${view.unassignedNpcs.map(p => cardHtml(p, 'npc')).join('')}</div>
        </div>`);
      }
      parts.push(`<section class="psec psec-npc">
        <div class="psec-head">
          <h2 class="psec-title">NPC · 按阵营分类</h2>
          <span class="dim">不同阵营独立分区展示，点 ☆ 可收藏为主要人物并置顶</span>
          <span class="sp"></span>
          ${canWrite ? '<button type="button" class="small quiet" data-new-faction>＋ 新建阵营</button>' : ''}
        </div>
        <div class="pfaction-list">${npcBlocks.join('')}</div>
      </section>`);
    }

    // 3. 未分类角色 & 台词说话人
    if (view.plainActors.length) {
      const heading = stats.hasAnyMeta
        ? `<div class="psec-head"><h2 class="psec-title">未分类人物</h2><span class="dim">${view.plainActors.length} 人 · 点右上角 ☆ 收藏为主要人物，或点标签按钮分配阵营</span></div>`
        : (canWrite ? '<div class="pguide dim">提示：点击卡片右上角 <b>☆</b> 将主要人物置顶，或点击「管理阵营」创建阵营后为 NPC 分组展示。</div>' : '');
      parts.push(`<section class="psec">${heading}<div class="pgrid">${view.plainActors.map(p => cardHtml(p, 'plain')).join('')}</div></section>`);
    }
    if (view.plainSpeakers.length) {
      parts.push(`<section class="psec">
        <div class="section"><h2>只在台词里出现的说话人</h2><span class="dim">对话框名字直接写的，不是数据库角色。可直接打标签/分阵营，或「新增人物」用同一个名字配小人和头像</span></div>
        <div class="pgrid">${view.plainSpeakers.map(p => cardHtml(p, 'plain')).join('')}</div>
      </section>`);
    }

    if (!parts.length) {
      parts.push(`<div class="empty">${r.people.length ? '没有符合筛选条件的人物' : '还没有角色'}</div>`);
    }

    boardEl.innerHTML = parts.join('');
    $$('.pspr[data-spr]', boardEl).forEach(el => {
      if (el.dataset.spr) mountSprite(el, el.dataset.spr, Number(el.dataset.idx), 2, 44, false);
    });
  };

  // 事件绑定：搜索、定位筛选、阵营/标签筛选、星标收藏、标签编辑、阵营管理
  $('#pq', main).oninput = e => { state.q = e.target.value; renderBoard(); };
  $$('#pRoleSeg button', main).forEach(b => b.onclick = () => {
    state.role = b.dataset.role;
    $$('#pRoleSeg button', main).forEach(x => x.classList.toggle('on', x === b));
    renderBoard();
  });
  chipsEl.onclick = e => {
    const ff = e.target.closest('[data-ff]');
    if (ff) {
      state.faction = ff.dataset.ff;
      renderBoard();
      return;
    }
    const ft = e.target.closest('[data-ft]');
    if (ft) {
      state.tag = state.tag === ft.dataset.ft ? '' : ft.dataset.ft;
      renderBoard();
    }
  };
  boardEl.onclick = async e => {
    const starBtn = e.target.closest('[data-star]');
    if (starBtn) {
      e.preventDefault();
      const key = starBtn.dataset.star;
      const cur = normalizePersonItem(meta, key);
      const nextRole = cur.role === 'main' ? (cur.faction ? 'npc' : '') : 'main';
      starBtn.disabled = true;
      try {
        const res = await api('person/meta', { key, role: nextRole });
        meta = res.meta;
        renderBoard();
        const person = peopleByKey.get(key);
        toast(nextRole === 'main' ? `已将「${person ? person.name : key}」收藏为主要人物` : `已取消「${person ? person.name : key}」的主要人物收藏`);
      } catch (err) { toast(err.message, true); starBtn.disabled = false; }
      return;
    }
    const editBtn = e.target.closest('[data-edit-meta]');
    if (editBtn) {
      e.preventDefault();
      const person = peopleByKey.get(editBtn.dataset.editMeta);
      if (!person) return;
      const nextMeta = await personMetaDialog(person, meta);
      if (nextMeta) { meta = nextMeta; renderBoard(); }
      return;
    }
    const addNpcBtn = e.target.closest('[data-faction-add]');
    if (addNpcBtn) {
      const f = meta.factions.find(x => x.id === addNpcBtn.dataset.factionAdd);
      if (!f) return;
      const nextMeta = await assignFactionNpcDialog(f, r.people, meta);
      if (nextMeta) { meta = nextMeta; renderBoard(); }
      return;
    }
    const editFactionBtn = e.target.closest('[data-faction-edit]');
    if (editFactionBtn) {
      const f = meta.factions.find(x => x.id === editFactionBtn.dataset.factionEdit);
      if (!f) return;
      const nextMeta = await editFactionDialog(f, meta);
      if (nextMeta) { meta = nextMeta; renderBoard(); }
      return;
    }
    if (e.target.closest('[data-new-faction]')) {
      const nextMeta = await editFactionDialog(null, meta);
      if (nextMeta) { meta = nextMeta; renderBoard(); }
    }
  };
  if ($('#manageFactions', main)) {
    $('#manageFactions', main).onclick = async () => {
      const nextMeta = await manageFactionsDialog(r.people, meta, updated => {
        meta = updated;
        if (state.faction !== 'all' && state.faction !== 'none' && !meta.factions.some(f => f.id === state.faction)) state.faction = 'all';
        renderBoard();
      });
      if (nextMeta) { meta = nextMeta; renderBoard(); }
    };
  }
  $('#newActor', main).onclick = () => actorDialog(null);
  $('#worldClock', main).onclick = () => worldClockDialog().catch(e => toast(e.message, true));
  renderBoard();
}

// ---------- 设置单个人物的身份、阵营与自定义标签 ----------
async function personMetaDialog(person, meta) {
  let curMeta = meta || { factions: [], items: {}, colors: DEFAULT_FACTION_COLORS };
  const colors = curMeta.colors || DEFAULT_FACTION_COLORS;
  const init = normalizePersonItem(curMeta, person.key);
  let role = init.role;
  let faction = init.faction;
  let tags = [...init.tags];
  let changedMeta = null;

  const res = await openDialog(`<header><h3>${esc(person.name)} · 标签与阵营</h3><button type="button" class="quiet small" data-x>关闭</button></header>
    <div class="dbody pmeta-dlg">
      <div class="pmeta-sec">
        <div class="pmeta-label">人物定位</div>
        <div class="seg pmeta-role-seg" id="pmRole">
          <button type="button" data-role="main" class="${role === 'main' ? 'on' : ''}">★ 主要人物（置顶）</button>
          <button type="button" data-role="npc" class="${role === 'npc' ? 'on' : ''}">NPC（按阵营展示）</button>
          <button type="button" data-role="" class="${role === '' ? 'on' : ''}">未分类</button>
        </div>
        <div class="fnote">主要人物带黄色五角星并置顶显示，所属阵营作为标签写在小人下面；NPC 会在下方按阵营分组展示。</div>
      </div>
      <div class="pmeta-sec">
        <div class="pmeta-label">所属阵营</div>
        <div class="pf-pick" id="pmFactions"></div>
        <div class="pf-quick-add">
          <input id="pmNewFaction" maxlength="24" placeholder="快速新建阵营名（例：学生会、反派阵营）">
          <input id="pmNewColor" type="color" value="${esc(colors[curMeta.factions.length % colors.length])}" title="阵营标识颜色">
          <button type="button" class="small" id="pmAddFaction">＋ 新建并选中</button>
        </div>
      </div>
      <div class="pmeta-sec">
        <div class="pmeta-label">自定义标签</div>
        <div class="ptag-editor" id="pmTags"></div>
        <div class="pf-quick-add">
          <input id="pmTagInput" maxlength="16" placeholder="输入新标签按回车（例：主角、店员、Boss）">
          <button type="button" class="small" id="pmAddTag">添加</button>
        </div>
        <div class="ptag-suggest" id="pmSuggest"></div>
      </div>
      <div id="pmErr"></div>
    </div>
    <footer><span class="sp"></span><button type="button" data-x>取消</button><button type="button" class="primary" data-ok>保存</button></footer>`,
    (d, done) => {
      const errBox = $('#pmErr', d);
      const fail = m => { errBox.innerHTML = m ? `<div class="err">${esc(m)}</div>` : ''; };
      const syncRole = () => $$('#pmRole button', d).forEach(b => b.classList.toggle('on', b.dataset.role === role));
      const drawFactions = () => {
        const box = $('#pmFactions', d);
        box.innerHTML = `<button type="button" class="pfilter-chip ${faction === '' ? 'on' : ''}" data-fid="">无阵营</button>` +
          curMeta.factions.map(f => `<button type="button" class="pfilter-chip pf-tinted ${faction === f.id ? 'on' : ''}" data-fid="${esc(f.id)}" style="--fc:${esc(f.color)}"><i class="fdot"></i><span>${esc(f.name)}</span></button>`).join('');
        $$('[data-fid]', box).forEach(b => b.onclick = () => {
          faction = b.dataset.fid;
          if (faction && role === '') { role = 'npc'; syncRole(); }
          drawFactions();
        });
      };
      const drawTags = () => {
        const box = $('#pmTags', d);
        box.innerHTML = tags.length
          ? tags.map(t => `<span class="ptag editable">${esc(t)}<button type="button" data-rm-tag="${esc(t)}" aria-label="移除标签 ${esc(t)}">×</button></span>`).join('')
          : '<span class="faint">还没有自定义标签</span>';
        $$('[data-rm-tag]', box).forEach(b => b.onclick = () => { tags = tags.filter(x => x !== b.dataset.rmTag); drawTags(); });
        const allTags = collectPeopleTags(curMeta).map(x => x.tag).filter(t => !tags.includes(t));
        const sug = $('#pmSuggest', d);
        sug.innerHTML = allTags.length
          ? '<span class="faint">已有标签：</span>' + allTags.slice(0, 16).map(t => `<button type="button" class="pfilter-chip tag-chip" data-pick-tag="${esc(t)}">＋ ${esc(t)}</button>`).join('')
          : '';
        $$('[data-pick-tag]', sug).forEach(b => b.onclick = () => { addTagsFromText(b.dataset.pickTag); });
      };
      const addTagsFromText = text => {
        const items = String(text || '').split(/[,，、]/).map(s => s.trim().slice(0, 16)).filter(Boolean);
        for (const t of items) {
          if (tags.length >= 10) break;
          if (!tags.some(x => x.toLowerCase() === t.toLowerCase())) tags.push(t);
        }
        drawTags();
      };

      $$('#pmRole button', d).forEach(b => b.onclick = () => { role = b.dataset.role; syncRole(); });
      $('#pmAddFaction', d).onclick = async () => {
        fail('');
        const name = $('#pmNewFaction', d).value.trim();
        if (!name) { $('#pmNewFaction', d).focus(); return; }
        try {
          const out = await api('people/faction/save', { name, color: $('#pmNewColor', d).value });
          curMeta = out.meta;
          changedMeta = out.meta;
          faction = out.faction.id;
          if (role === '') { role = 'npc'; syncRole(); }
          $('#pmNewFaction', d).value = '';
          $('#pmNewColor', d).value = colors[curMeta.factions.length % colors.length];
          drawFactions();
          toast('已新建阵营「' + out.faction.name + '」');
        } catch (err) { fail(err.message); }
      };
      $('#pmNewFaction', d).onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('#pmAddFaction', d).click(); } };
      const tagInput = $('#pmTagInput', d);
      const commitTag = () => { if (tagInput.value.trim()) { addTagsFromText(tagInput.value); tagInput.value = ''; } };
      $('#pmAddTag', d).onclick = commitTag;
      tagInput.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); commitTag(); } };
      $$('[data-x]', d).forEach(b => b.onclick = () => done(changedMeta));
      $('[data-ok]', d).onclick = async () => {
        commitTag();
        fail('');
        try {
          const out = await api('person/meta', { key: person.key, role, faction, tags });
          toast('已保存标签与阵营');
          done(out.meta);
        } catch (err) { fail(err.message); }
      };
      drawFactions();
      drawTags();
    });
  return res || changedMeta;
}

// ---------- 新建 / 编辑单个阵营 ----------
async function editFactionDialog(faction, meta) {
  const colors = (meta && meta.colors) || DEFAULT_FACTION_COLORS;
  let color = faction ? faction.color : colors[((meta && meta.factions) || []).length % colors.length];
  return openDialog(`<header><h3>${faction ? '编辑阵营' : '新建阵营'}</h3></header>
    <div class="dbody">
      <div class="fgrid">
        <label for="ef_name">阵营名称</label>
        <input id="ef_name" maxlength="24" value="${esc(faction ? faction.name : '')}" placeholder="例：阵营 1、学生会、冒险者公会">
        <label>阵营颜色</label>
        <div class="fcolor-row" id="efColors">
          ${colors.map(c => `<button type="button" class="fswatch ${c === color ? 'on' : ''}" data-c="${esc(c)}" style="--fc:${esc(c)}" title="${esc(c)}"></button>`).join('')}
          <input type="color" id="efCustomColor" value="${esc(color)}" title="自定义颜色">
        </div>
      </div>
      <div id="efErr"></div>
    </div>
    <footer><span class="sp"></span><button type="button" data-x>取消</button><button type="button" class="primary" data-ok>${faction ? '保存' : '创建阵营'}</button></footer>`,
    (d, done) => {
      const inp = $('#ef_name', d);
      const custom = $('#efCustomColor', d);
      const syncSwatches = () => {
        $$('.fswatch', d).forEach(b => b.classList.toggle('on', b.dataset.c.toLowerCase() === color.toLowerCase()));
        custom.value = color;
      };
      $$('.fswatch', d).forEach(b => b.onclick = () => { color = b.dataset.c; syncSwatches(); });
      custom.oninput = () => { color = custom.value; syncSwatches(); };
      $('[data-x]', d).onclick = () => done(null);
      const submit = async () => {
        $('#efErr', d).innerHTML = '';
        try {
          const out = await api('people/faction/save', { id: faction ? faction.id : '', name: inp.value, color });
          toast(faction ? '已更新阵营' : '已新建阵营「' + out.faction.name + '」');
          done(out.meta);
        } catch (err) { $('#efErr', d).innerHTML = `<div class="err">${esc(err.message)}</div>`; }
      };
      $('[data-ok]', d).onclick = submit;
      inp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); submit(); } };
      inp.focus();
    }).then(v => v || null);
}

// ---------- 管理阵营（增、改、排序、删） ----------
async function manageFactionsDialog(people, meta, onLiveUpdate) {
  let cur = meta || { factions: [], items: {}, colors: DEFAULT_FACTION_COLORS };
  const colors = cur.colors || DEFAULT_FACTION_COLORS;
  let pickColor = colors[cur.factions.length % colors.length];

  await openDialog(`<header><h3>管理阵营</h3><button type="button" class="quiet small" data-x>关闭</button></header>
    <div class="dbody">
      <div class="fnote" style="margin-bottom:8px">阵营顺序决定了人物菜单下方「NPC · 按阵营分类」的展示顺序（阵营 1、阵营 2……）。</div>
      <div id="fmList" class="fm-list"></div>
      <div class="fm-add card">
        <div class="fm-add-row">
          <input id="fmName" maxlength="24" placeholder="输入新阵营名称（例：阵营 1、学生会）">
          <input id="fmColor" type="color" value="${esc(pickColor)}" title="选择颜色">
          <button type="button" class="primary small" id="fmCreate">＋ 添加阵营</button>
        </div>
        <div class="fcolor-row" id="fmSwatches">
          ${colors.map(c => `<button type="button" class="fswatch ${c === pickColor ? 'on' : ''}" data-c="${esc(c)}" style="--fc:${esc(c)}"></button>`).join('')}
        </div>
      </div>
      <div id="fmErr"></div>
    </div>
    <footer><span class="sp"></span><button type="button" class="primary" data-x>完成</button></footer>`,
    (d, done) => {
      const listEl = $('#fmList', d);
      const errEl = $('#fmErr', d);
      const fail = m => { errEl.innerHTML = m ? `<div class="err">${esc(m)}</div>` : ''; };
      const apply = nextMeta => { cur = nextMeta; if (onLiveUpdate) onLiveUpdate(cur); draw(); };
      const syncSwatches = () => {
        $$('#fmSwatches .fswatch', d).forEach(b => b.classList.toggle('on', b.dataset.c.toLowerCase() === pickColor.toLowerCase()));
        $('#fmColor', d).value = pickColor;
      };
      const draw = () => {
        const stats = classifyPeople(people, cur, {}).stats;
        if (!cur.factions.length) {
          listEl.innerHTML = '<div class="empty" style="padding:16px">还没有阵营，在下方输入名称添加一个吧。</div>';
          return;
        }
        listEl.innerHTML = cur.factions.map((f, idx) => {
          const c = stats.byFaction[f.id] || { main: 0, npc: 0 };
          return `<div class="fm-row" data-fid="${esc(f.id)}">
            <span class="pf-pill" style="--fc:${esc(f.color)}"><i class="fdot"></i><span>${esc(f.name)}</span></span>
            <span class="dim" style="font-size:12px">主要 ${c.main} · NPC ${c.npc}</span>
            <span class="sp"></span>
            <button type="button" class="small quiet" data-move="-1" ${idx === 0 ? 'disabled' : ''} title="上移">↑</button>
            <button type="button" class="small quiet" data-move="1" ${idx === cur.factions.length - 1 ? 'disabled' : ''} title="下移">↓</button>
            <button type="button" class="small quiet" data-edit>编辑</button>
            <button type="button" class="small danger" data-del>删除</button>
          </div>`;
        }).join('');
      };
      listEl.onclick = async e => {
        const row = e.target.closest('.fm-row');
        if (!row) return;
        const id = row.dataset.fid;
        const f = cur.factions.find(x => x.id === id);
        if (!f) return;
        fail('');
        if (e.target.closest('[data-move]')) {
          const dir = Number(e.target.closest('[data-move]').dataset.move);
          const ids = cur.factions.map(x => x.id);
          const idx = ids.indexOf(id), to = idx + dir;
          if (to < 0 || to >= ids.length) return;
          [ids[idx], ids[to]] = [ids[to], ids[idx]];
          try { const out = await api('people/faction/reorder', { ids }); apply(out.meta); }
          catch (err) { fail(err.message); }
        } else if (e.target.closest('[data-edit]')) {
          const next = await editFactionDialog(f, cur);
          if (next) apply(next);
        } else if (e.target.closest('[data-del]')) {
          const ok = await confirmDialog('删除阵营', `删除阵营「${f.name}」？该阵营下的人物不会被删除，只会变为无阵营。`, '删除');
          if (!ok) return;
          try { const out = await api('people/faction/delete', { id }); toast('已删除阵营「' + f.name + '」'); apply(out.meta); }
          catch (err) { fail(err.message); }
        }
      };
      $$('#fmSwatches .fswatch', d).forEach(b => b.onclick = () => { pickColor = b.dataset.c; syncSwatches(); });
      $('#fmColor', d).oninput = e => { pickColor = e.target.value; syncSwatches(); };
      const create = async () => {
        fail('');
        const inp = $('#fmName', d);
        if (!inp.value.trim()) { inp.focus(); return; }
        try {
          const out = await api('people/faction/save', { name: inp.value, color: pickColor });
          inp.value = '';
          pickColor = colors[out.meta.factions.length % colors.length];
          syncSwatches();
          toast('已新建阵营「' + out.faction.name + '」');
          apply(out.meta);
        } catch (err) { fail(err.message); }
      };
      $('#fmCreate', d).onclick = create;
      $('#fmName', d).onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); create(); } };
      $$('[data-x]', d).forEach(b => b.onclick = () => done(cur));
      draw();
    });
  return cur;
}

// ---------- 给指定阵营批量添加 NPC ----------
async function assignFactionNpcDialog(faction, people, meta) {
  const factionById = new Map((meta.factions || []).map(f => [f.id, f]));
  const candidates = people.map(p => {
    const info = normalizePersonItem(meta, p.key);
    return { ...p, meta: info, curFaction: info.faction ? factionById.get(info.faction) : null };
  }).filter(p => p.meta.role !== 'main' && p.meta.faction !== faction.id);

  const selected = new Set();
  return openDialog(`<header><h3>往「${esc(faction.name)}」添加 NPC</h3><button type="button" class="quiet small" data-x>取消</button></header>
    <div class="dbody">
      <input type="search" id="anq" placeholder="筛选人物（共 ${candidates.length} 位可选非主要人物）">
      <div id="anList" class="an-list"></div>
      <div id="anErr"></div>
    </div>
    <footer><span class="dim" id="anCount" style="font-size:12.5px">已选 0 人</span><span class="sp"></span><button type="button" data-x>取消</button><button type="button" class="primary" data-ok disabled>加入该阵营</button></footer>`,
    (d, done) => {
      const listEl = $('#anList', d);
      const countEl = $('#anCount', d);
      const okBtn = $('[data-ok]', d);
      const syncCount = () => { countEl.textContent = `已选 ${selected.size} 人`; okBtn.disabled = selected.size === 0; };
      const draw = q => {
        const list = candidates.filter(p => !q || (p.name + ' ' + (p.nickname || '')).toLowerCase().includes(q));
        listEl.innerHTML = list.map(p => `<label class="an-row ${selected.has(p.key) ? 'on' : ''}">
          <input type="checkbox" value="${esc(p.key)}" ${selected.has(p.key) ? 'checked' : ''}>
          <span class="pspr an-spr" data-spr="${esc(p.sprite ? p.sprite.name : '')}" data-idx="${p.sprite ? p.sprite.index : 0}">${p.sprite ? '' : '<span class="pnone">无</span>'}</span>
          <span class="an-info"><b>${esc(p.name)}</b><small class="faint">${p.speakerOnly ? '台词说话人' : '角色 ' + p.actorId}${p.curFaction ? ' · 现属「' + esc(p.curFaction.name) + '」' : ''}</small></span>
        </label>`).join('') || '<div class="empty" style="padding:16px">没有可添加的非主要人物（主要人物可在卡片上直接修改所属阵营）</div>';
        $$('.an-spr[data-spr]', listEl).forEach(el => { if (el.dataset.spr) mountSprite(el, el.dataset.spr, Number(el.dataset.idx), 2, 34, false); });
        $$('input[type=checkbox]', listEl).forEach(cb => cb.onchange = () => {
          if (cb.checked) selected.add(cb.value); else selected.delete(cb.value);
          cb.closest('.an-row').classList.toggle('on', cb.checked);
          syncCount();
        });
      };
      $('#anq', d).oninput = e => draw(e.target.value.trim().toLowerCase());
      $$('[data-x]', d).forEach(b => b.onclick = () => done(null));
      okBtn.onclick = async () => {
        if (!selected.size) return;
        okBtn.disabled = true;
        try {
          const out = await api('people/meta/batch', { keys: [...selected], role: 'npc', faction: faction.id });
          toast(`已将 ${out.updated} 位 NPC 加入「${faction.name}」`);
          done(out.meta);
        } catch (err) { $('#anErr', d).innerHTML = `<div class="err">${esc(err.message)}</div>`; okBtn.disabled = false; }
      };
      draw('');
    }).then(v => v || null);
}

// ---------- 一个人物 ----------
async function viewPerson(main, key) {
  main.innerHTML = '<div class="loading">正在读取人物…</div>';
  const p = await api('person?key=' + enc(key));
  const a = p.actor;
  let meta = p.meta || { factions: [], items: {}, colors: DEFAULT_FACTION_COLORS };
  const canWrite = p.canWrite !== false;
  const relRow = x => `<div class="relrow">
      <span class="ref" data-kind="${x.kind}" data-id="${x.id}" tabindex="0">${x.kind === 'var' ? '变量' : '开关'} ${x.id}「${esc(x.name || '未命名')}」</span>
      <span class="faint relwhy">${x.why.map(esc).join(' · ')}${x.check ? ` · 判断 ${x.check}` : ''}${x.set ? ` · 设置 ${x.set}` : ''}</span>
      ${p.actorId ? `<button class="quiet small pin ${x.linked ? 'on' : ''}" data-pin="${x.kind}:${x.id}" title="${x.linked ? '取消手动关联' : '手动关联到这个人物'}">${x.linked ? '已关联' : '关联'}</button>` : ''}
    </div>`;
  main.innerHTML = `<div class="page">
    <div class="crumbs"><a href="#/people">人物</a><span>›</span><span>${esc(p.name)}</span></div>
    <div class="phead">
      <div class="pbig">${['2', '4', '6', '8'].map(d => `<span class="pdir" data-dir="${d}"></span>`).join('')}</div>
      <div class="pface" id="pface"></div>
      <div style="min-width:0;flex:1">
        <div class="titlebar" style="margin:0">
          <h1>${p.actorId ? `<span class="id num">角色 ${p.actorId}</span>` : ''}${esc(p.name)}</h1>
          ${p.hint ? `<span class="hint">${esc(p.hint)}</span>` : ''}
          ${canWrite ? `<button type="button" class="small pstar-btn" id="personStarBtn"></button>` : ''}
        </div>
        <div class="person-meta-bar" id="personMetaBar"></div>
        <div class="meta" style="margin:4px 0 0">${a && a.nickname ? `<span>称号：${esc(a.nickname)}</span>` : ''}<span>${p.lines} 句台词</span><span>出现在 ${p.pages.length} 页</span></div>
        ${a && a.profile ? `<p class="dim" style="margin-top:6px;white-space:pre-wrap">${esc(a.profile)}</p>` : ''}
        <div class="edbar">${p.actorId ? `<button class="small" id="editActor">改名字和资料</button><button class="small" id="npcSchedule">人物日程</button><button class="small" id="personPlaceNpc">放到地图</button><button class="small" id="pickSpr">换默认小人</button><button class="small" id="pickFace">换头像</button>${canWrite ? `<button type="button" class="small cur-btn ${a && a.cursor ? 'has-cur' : ''}" id="personCursor" title="鼠标悬停到该人物上时显示的默认鼠标形状">${a && a.cursor ? cursorThumbHtml(a.cursor, p.cursorOptions, 16) : ''}<span>鼠标${a && a.cursor ? '：' + esc(cursorLabel(a.cursor, p.cursorOptions)) : ''}</span></button>` : ''}` : `<span class="dim">TA 不是数据库角色（对话框里直接写的名字）。</span><button class="small primary" id="makeActor">建成数据库角色</button>`}${canWrite ? '<button class="small" id="editPersonTags">标签与阵营</button>' : ''}</div>
      </div>
    </div>
    ${p.actorId ? `<div class="card plooks-panel" id="personLooksPanel">
      <div class="plooks-head">
        <h3>关联小人（造型）</h3>
        <span class="dim" id="plooksHint"></span>
        <span class="sp"></span>
        ${canWrite ? '<button type="button" class="small primary" id="addActorLook">＋ 关联小人</button>' : ''}
      </div>
      <div class="plook-grid" id="plookGrid"></div>
    </div>` : ''}
    <div class="card pport-panel" id="personPortraitPanel">
      <div class="plooks-head">
        <h3>立绘</h3>
        <span class="dim" id="pportHint"></span>
        <span class="sp"></span>
        ${canWrite ? '<button type="button" class="small primary" id="uploadPortrait">＋ 上传立绘图片</button><button type="button" class="small" id="pickPortraitFromLib">从图库选用</button>' : ''}
        ${p.actorId ? `<a class="tag ${p.hasLayeredPortrait ? 'acc' : ''}" href="#/people/${enc(p.key)}/portrait">进阶：分层制作${p.hasLayeredPortrait ? '（已建）' : ''}</a>` : ''}
      </div>
      <div class="pport-grid" id="pportGrid"></div>
    </div>
    ${p.actorId ? '<details class="card relationship-panel" id="personRelationships"><summary>人物关系</summary><div data-relationships></div></details>' : ''}
    <div class="section"><h2>相关数值</h2><span class="dim">TA 说话、出场的那些事件页里用到的开关和变量，越是只和 TA 有关的排得越前</span></div>
    <div class="relcols">
      <div class="card relcard"><h3>变量</h3>${capped(p.related.vars.map(relRow), 8) || '<div class="faint" style="padding:8px 12px">没有</div>'}</div>
      <div class="card relcard"><h3>开关</h3>${capped(p.related.switches.map(relRow), 8) || '<div class="faint" style="padding:8px 12px">没有</div>'}</div>
    </div>
    <div class="relacts"><button class="small" id="showNv">＋ 给${esc(p.name)}新建数值</button>${p.actorId ? '<button class="small quiet" id="showLk">关联已有的</button>' : ''}</div>
    <div class="card newvar" id="nvCard" hidden>
      <span>给 ${esc(p.name)} 新建</span>
      <select id="nvKind"><option value="var">变量</option><option value="switch">开关</option></select>
      <input id="nvLabel" placeholder="例：好感度、第二章进度" maxlength="30">
      <button class="primary small" id="nvGo">新建数值</button>
      <span class="faint" style="font-size:12px">名字会是「${esc(p.name)}·…」${p.actorId ? '，并自动关联到 TA' : ''}</span>
      ${S.project?.variableRules ? passiveFields() : ''}
    </div>
    ${p.actorId ? `<div class="card newvar" id="lkCard" hidden><span>关联已有的</span><select id="lkKind"><option value="var">变量</option><option value="switch">开关</option></select><select id="lkId" style="flex:1;min-width:0"></select><button class="small" id="lkGo">关联</button><span class="faint" style="font-size:12px">关联记在角色备注里（&lt;RpgStudioLinks:…&gt;），游戏不受影响</span></div>` : ''}
    <div class="section"><h2>出现的地方</h2></div>
    <div class="card rows">${capped(p.pages.slice(0, 300).map(e => `<a class="rowlink" href="${hrefOf(e.at)}"><span>${esc(e.where)}</span><span class="r">${e.says ? e.says + ' 句' : ''}${e.appears ? (e.says ? ' · ' : '') + '出场' : ''}</span></a>`), 10) || '<div class="empty" style="border:0">没有找到</div>'}</div>
  </div>`;
  const paintPersonMeta = () => {
    const info = normalizePersonItem(meta, p.key);
    const factionObj = info.faction ? (meta.factions || []).find(f => f.id === info.faction) : null;
    const isMain = info.role === 'main';
    const isNpc = !isMain && (info.role === 'npc' || !!factionObj);
    const starBtn = $('#personStarBtn', main);
    if (starBtn) {
      starBtn.classList.toggle('on', isMain);
      starBtn.innerHTML = `${STAR_SVG}<span>${isMain ? '主要人物' : '收藏为主要人物'}</span>`;
    }
    const bar = $('#personMetaBar', main);
    const chips = [
      isMain ? '<span class="ptag role-main">★ 主要人物</span>' : isNpc ? '<span class="ptag role-npc">NPC</span>' : '',
      factionObj ? factionChipHtml(factionObj) : '',
      ...info.tags.map(t => `<span class="ptag">${esc(t)}</span>`),
    ].filter(Boolean).join('');
    bar.innerHTML = chips;
    bar.hidden = !chips;
  };
  paintPersonMeta();
  if ($('#personStarBtn', main)) {
    $('#personStarBtn', main).onclick = async () => {
      const cur = normalizePersonItem(meta, p.key);
      const nextRole = cur.role === 'main' ? (cur.faction ? 'npc' : '') : 'main';
      try {
        const res = await api('person/meta', { key: p.key, role: nextRole });
        meta = res.meta;
        paintPersonMeta();
        toast(nextRole === 'main' ? '已收藏为主要人物并置顶' : '已取消主要人物收藏');
      } catch (e) { toast(e.message, true); }
    };
  }
  if ($('#editPersonTags', main)) {
    $('#editPersonTags', main).onclick = async () => {
      const nextMeta = await personMetaDialog(p, meta);
      if (nextMeta) { meta = nextMeta; paintPersonMeta(); }
    };
  }
  if ($('#personCursor', main) && p.actorId) {
    $('#personCursor', main).onclick = async () => {
      try {
        const options = p.cursorOptions || await fetchCursorOptions();
        const r = await cursorPickerDialog({
          title: `人物「${p.name}」悬停鼠标形状`,
          current: (a && a.cursor) || '',
          options,
          allowEmpty: true,
          emptyLabel: '跟随全局默认（可对话人物）',
        });
        if (!r) return;
        await api('actor/cursor', { actorId: p.actorId, cursor: r.cursor });
        toast(r.cursor ? `人物鼠标形状：${cursorLabel(r.cursor, options)}` : '已恢复人物默认鼠标形状');
        render();
      } catch (e) { toast(e.message, true); }
    };
  }
  const paintPreview = (charName, charIndex, faceName, faceIndex) => {
    const bigBox = $('.pbig', main);
    if (charName) {
      bigBox.innerHTML = ['2', '4', '6', '8'].map(d => `<span class="pdir" data-dir="${d}"></span>`).join('');
      $$('.pdir', bigBox).forEach(el => mountSprite(el, charName, charIndex || 0, Number(el.dataset.dir), 64, true));
    } else {
      bigBox.innerHTML = '<span class="pnone" style="width:64px;height:64px">无小人</span>';
    }
    const faceBox = $('#pface', main);
    if (faceBox) {
      if (faceName) { faceBox.hidden = false; mountSprite(faceBox, faceName, faceIndex || 0, 2, 96, false, 'faces'); }
      else { faceBox.innerHTML = ''; faceBox.hidden = true; }
    }
  };
  let looks = Array.isArray(p.looks) ? p.looks.slice() : [];
  let activeLookName = '默认';
  const renderLooks = () => {
    const grid = $('#plookGrid', main);
    const hintEl = $('#plooksHint', main);
    if (!grid) return;
    const allLooks = [
      { isDefault: true, name: '默认', characterName: a ? a.characterName : '', characterIndex: a ? a.characterIndex : 0, faceName: a ? a.faceName : '', faceIndex: a ? a.faceIndex : 0 },
      ...looks,
    ];
    if (!allLooks.some(x => x.name === activeLookName)) activeLookName = '默认';
    hintEl.textContent = `共 ${allLooks.length} 套 · 剧情里写「#换装 ${p.name} 造型名」即可切换`;
    grid.innerHTML = allLooks.map(item => {
      const cmd = `#换装 ${p.name} ${item.name}`;
      const spec = item.characterName ? spriteFrameSpec(item.characterName) : null;
      const frameTag = spec && spec.frames !== 3 ? `<span class="ptag">${spec.frames} 帧</span>` : '';
      const faceTag = !item.isDefault && item.faceName ? '<span class="ptag">含头像</span>' : '';
      return `<div class="plook-card ${activeLookName === item.name ? 'on' : ''}" data-look-card="${esc(item.name)}">
        <div class="plook-top">
          <span class="pspr plook-spr" data-spr="${esc(item.characterName || '')}" data-idx="${item.characterIndex || 0}">${item.characterName ? '' : '<span class="pnone">无</span>'}</span>
          <div class="plook-info">
            <div class="plook-title"><b>${esc(item.name)}</b>${item.isDefault ? '<span class="ptag role-npc">默认</span>' : ''}${frameTag}${faceTag}</div>
            <div class="faint plook-file" title="${esc(item.characterName || '未设置')}">${esc(item.characterName ? item.characterName + (isBigSheet(item.characterName) ? '' : ' #' + ((item.characterIndex || 0) + 1)) : '未设置小人')}</div>
            <button type="button" class="plook-cmd" data-copy-cmd="${esc(cmd)}" title="点击复制剧情语法">${esc(cmd)}</button>
          </div>
        </div>
        ${!item.isDefault && canWrite ? `<div class="plook-acts">
          <button type="button" class="small quiet" data-look-edit="${esc(item.name)}">编辑</button>
          <button type="button" class="small danger" data-look-del="${esc(item.name)}">移除</button>
        </div>` : ''}
      </div>`;
    }).join('');
    $$('.plook-spr[data-spr]', grid).forEach(el => {
      if (el.dataset.spr) mountSprite(el, el.dataset.spr, Number(el.dataset.idx), 2, 44, false);
    });
    const cur = allLooks.find(x => x.name === activeLookName) || allLooks[0];
    paintPreview(cur.characterName, cur.characterIndex, cur.faceName || (a && a.faceName) || '', cur.faceName ? cur.faceIndex : ((a && a.faceIndex) || 0));
  };
  if (p.actorId) {
    renderLooks();
    const grid = $('#plookGrid', main);
    grid.onclick = async e => {
      const copyBtn = e.target.closest('[data-copy-cmd]');
      if (copyBtn) {
        e.stopPropagation();
        const cmd = copyBtn.dataset.copyCmd;
        try { await navigator.clipboard.writeText(cmd); toast('已复制：' + cmd); }
        catch { toast('写法：' + cmd); }
        return;
      }
      const editBtn = e.target.closest('[data-look-edit]');
      if (editBtn) {
        e.stopPropagation();
        const item = looks.find(x => x.name === editBtn.dataset.lookEdit);
        if (!item) return;
        const out = await actorLookDialog(p, item);
        if (out) { looks = out.looks; activeLookName = out.look.name; renderLooks(); }
        return;
      }
      const delBtn = e.target.closest('[data-look-del]');
      if (delBtn) {
        e.stopPropagation();
        const name = delBtn.dataset.lookDel;
        const ok = await confirmDialog('移除关联小人', `移除「${p.name}」的关联小人「${name}」？（不会删除小人库里的图片文件）`, '移除');
        if (!ok) return;
        try {
          const out = await api('actor/look/delete', { actorId: p.actorId, name });
          looks = out.looks;
          toast('已移除关联小人「' + name + '」');
          renderLooks();
        } catch (err) { toast(err.message, true); }
        return;
      }
      const card = e.target.closest('[data-look-card]');
      if (card) {
        activeLookName = card.dataset.lookCard;
        renderLooks();
      }
    };
    if ($('#addActorLook', main)) {
      $('#addActorLook', main).onclick = async () => {
        const out = await actorLookDialog(p, null);
        if (out) { looks = out.looks; activeLookName = out.look.name; renderLooks(); }
      };
    }
  } else {
    paintPreview(a && a.characterName, a && a.characterIndex, a && a.faceName, a && a.faceIndex);
  }
  // 人物整图立绘面板（直接上传 PNG/JPG/WebP 或从工程图库选用，无需分层）
  let portraits = Array.isArray(p.portraits) ? p.portraits.slice() : [];
  const screenSize = p.screen || { width: 816, height: 624 };
  const renderPortraits = () => {
    const grid = $('#pportGrid', main);
    const hintEl = $('#pportHint', main);
    if (!grid) return;
    if (portraits.length) {
      hintEl.textContent = `共 ${portraits.length} 张整图立绘 · 剧情里写「#立绘 ${p.name} 名称 左/中/右」直接显示`;
      grid.innerHTML = portraits.map(item => {
        const cmd = `#立绘 ${p.name} ${item.label} 左`;
        const url = img('pictures', item.picture);
        return `<div class="pport-card" data-port-label="${esc(item.label)}">
          <button type="button" class="pport-thumb" data-port-view="${esc(item.picture)}" title="点击查看大图">
            <img src="${esc(url)}" alt="${esc(p.name + ' ' + item.label)}" loading="lazy">
          </button>
          <div class="pport-body">
            <div class="plook-title"><b>${esc(item.label)}</b>${item.label === '默认' ? '<span class="ptag role-npc">默认</span>' : ''}${item.uses ? `<span class="ptag">用 ${item.uses} 处</span>` : ''}</div>
            <div class="faint" style="font-size:11.5px">${item.width && item.height ? `${item.width} × ${item.height} px` : '整图立绘'}</div>
            <button type="button" class="plook-cmd" data-copy-port="${esc(cmd)}" title="点击复制剧情语法">${esc(cmd)}</button>
            ${canWrite ? `<div class="plook-acts">
              <button type="button" class="small quiet" data-port-replace="${esc(item.label)}">替换</button>
              <button type="button" class="small danger" data-port-del="${esc(item.label)}" ${item.uses ? 'disabled title="剧情中正在引用这张立绘"' : ''}>删除</button>
            </div>` : ''}
          </div>
        </div>`;
      }).join('');
    } else {
      hintEl.textContent = '支持直接上传单张图片作立绘，不需要拆部位分层';
      grid.innerHTML = `<div class="pport-empty dim">还没有给「${esc(p.name)}」上传整图立绘。直接点右上角<b>「＋ 上传立绘图片」</b>（支持 PNG / JPG / WebP）或<b>「从图库选用」</b>即可在剧情里用 <code>#立绘 ${esc(p.name)} 默认 左</code> 显示。</div>`;
    }
  };
  renderPortraits();
  const pportGrid = $('#pportGrid', main);
  pportGrid.onclick = async e => {
    const copyBtn = e.target.closest('[data-copy-port]');
    if (copyBtn) {
      const cmd = copyBtn.dataset.copyPort;
      try { await navigator.clipboard.writeText(cmd); toast('已复制：' + cmd); }
      catch { toast('写法：' + cmd); }
      return;
    }
    const viewBtn = e.target.closest('[data-port-view]');
    if (viewBtn) {
      const pic = viewBtn.dataset.portView;
      openDialog(`<header><h3>${esc(pic)}</h3><button type="button" class="quiet small" data-x>关闭</button></header>
        <div class="dbody" style="text-align:center"><img class="pport-full" src="${esc(img('pictures', pic))}" alt="${esc(pic)}"></div>`,
        (d, done) => { $('[data-x]', d).onclick = () => done(); });
      return;
    }
    const repBtn = e.target.closest('[data-port-replace]');
    if (repBtn) {
      const out = await uploadPortraitDialog(p, repBtn.dataset.portReplace, screenSize, portraits.map(x => x.label));
      if (out) { portraits = out.portraits; renderPortraits(); }
      return;
    }
    const delBtn = e.target.closest('[data-port-del]');
    if (delBtn) {
      const label = delBtn.dataset.portDel;
      const ok = await confirmDialog('删除立绘图片', `删除「${p.name}」的立绘「${label}」？删除前会自动备份原文件。`, '删除');
      if (!ok) return;
      try {
        const out = await api('person/portrait/delete', { key: p.key, label });
        IMGV['pictures/立绘/' + p.name + '_' + label] = Date.now();
        portraits = out.portraits;
        toast(`已删除立绘「${label}」（已备份）`);
        renderPortraits();
      } catch (err) { toast(err.message, true); }
    }
  };
  if ($('#uploadPortrait', main)) {
    $('#uploadPortrait', main).onclick = async () => {
      const out = await uploadPortraitDialog(p, '', screenSize, portraits.map(x => x.label));
      if (out) { portraits = out.portraits; renderPortraits(); }
    };
  }
  if ($('#pickPortraitFromLib', main)) {
    $('#pickPortraitFromLib', main).onclick = async () => {
      const out = await pickPortraitFromLibDialog(p, portraits.map(x => x.label));
      if (out) { portraits = out.portraits; renderPortraits(); }
    };
  }
  $('#showNv').onclick = () => { $('#nvCard').hidden = false; $('#showNv').hidden = true; $('#nvLabel').focus(); };
  if ($('#showLk')) $('#showLk').onclick = () => { $('#lkCard').hidden = false; $('#showLk').hidden = true; };
  $$('[data-pin]', main).forEach(b => b.onclick = async () => {
    const [kind, id] = b.dataset.pin.split(':');
    try { await api('person/link', { actor: p.actorId, kind, id: Number(id), on: !b.classList.contains('on') }); toast(b.classList.contains('on') ? '已取消关联' : '已关联'); render(); } catch (e) { toast(e.message, true); }
  });
  const nvPassive = bindPassiveFields($('#nvCard', main), () => $('#nvKind').value === 'var');
  if (nvPassive) $('#nvKind').onchange = nvPassive.sync;
  $('#nvGo').onclick = async () => {
    const kind = $('#nvKind').value, passive = kind === 'var' ? nvPassive?.value() : undefined;
    try { const r = await api('person/newvar', { key: p.key, kind, label: $('#nvLabel').value, passive }); toast(`已新建${r.kind === 'var' ? '变量' : '开关'} ${r.id}「${r.name}」`); S.lookups = {}; S.project = await api('project'); render(); }
    catch (e) { toast(e.message, true); }
  };
  if ($('#lkGo')) {
    const fill = async () => { const kind = $('#lkKind').value; const rows = await lookup(kind); $('#lkId').innerHTML = rows.filter(r => r.name).map(r => `<option value="${r.id}">${r.id} ${esc(r.name)}</option>`).join(''); };
    $('#lkKind').onchange = fill; fill();
    $('#lkGo').onclick = async () => { try { await api('person/link', { actor: p.actorId, kind: $('#lkKind').value, id: Number($('#lkId').value), on: true }); toast('已关联'); render(); } catch (e) { toast(e.message, true); } };
  }
  if ($('#editActor')) $('#editActor').onclick = () => actorDialog(p);
  if ($('#npcSchedule')) $('#npcSchedule').onclick = () => npcScheduleDialog(p.actorId, p.name).catch(e => toast(e.message, true));
  if ($('#personPlaceNpc')) $('#personPlaceNpc').onclick = () => placeNpc({ actorId: p.actorId }).catch(e => toast(e.message, true));
  if (p.actorId) mountRelationships($('#personRelationships', main), p.actorId, p.name);
  if ($('#pickSpr')) $('#pickSpr').onclick = async () => {
    const r = await spritePicker({ name: a.characterName, index: a.characterIndex, dir: 2, pattern: 1 }, { title: `${p.name} 的小人`, noDir: true });
    if (!r) return;
    try { await api('actor/update', { id: p.actorId, characterName: r.name, characterIndex: r.index }); toast('已换小人'); render(); } catch (e) { toast(e.message, true); }
  };
  if ($('#pickFace')) $('#pickFace').onclick = async () => {
    const r = await facePicker({ name: a.faceName, index: a.faceIndex }, `${p.name} 的头像`);
    if (!r) return;
    try { await api('actor/update', { id: p.actorId, faceName: r.name, faceIndex: r.index }); toast('已换头像'); render(); } catch (e) { toast(e.message, true); }
  };
  if ($('#makeActor')) $('#makeActor').onclick = () => actorDialog(null, p.name);
}

async function actorDialog(p, presetName) {
  const a = p && p.actor;
  const r = await openDialog(`<header><h3>${p ? `改 ${esc(p.name)} 的资料` : '新增人物'}</h3></header>
    <div class="dbody"><div class="fgrid">
      <label for="ac_n">名字</label><input id="ac_n" maxlength="40" value="${esc(a ? a.name : presetName || '')}" placeholder="对话框里 \\N[编号] 显示的就是它">
      <label for="ac_k">称号</label><input id="ac_k" maxlength="40" value="${esc(a ? a.nickname : '')}">
      <label for="ac_p">简介</label><textarea id="ac_p" rows="3" maxlength="400">${esc(a ? a.profile : '')}</textarea>
    </div>
    ${p ? '' : '<div class="fnote">建好以后可以在人物页给 TA 选小人和头像，也可以到「小人库」上传新的。</div>'}
    <div id="acErr"></div></div>
    <footer><span class="sp"></span><button data-x>取消</button><button class="primary" data-ok>${p ? '保存资料' : '新增人物'}</button></footer>`,
    (d, done) => {
      $('#ac_n', d).focus();
      $('[data-x]', d).onclick = () => done(null);
      $('[data-ok]', d).onclick = async () => {
        const body = { name: $('#ac_n', d).value, nickname: $('#ac_k', d).value, profile: $('#ac_p', d).value };
        try { const x = p ? await api('actor/update', { id: p.actorId, ...body }) : await api('actor/create', body); done(x); }
        catch (e) { $('#acErr', d).innerHTML = `<div class="err">${esc(e.message)}</div>`; }
      };
    });
  if (!r) return;
  S.lookups = {};
  if (p) { toast('已保存资料'); render(); }
  else { toast('已新增人物：角色 ' + r.id); location.hash = '#/people/a' + r.id; }
}

// ---------- 上传单张图片作为人物整图立绘（无需分层，支持 PNG / JPG / WebP 自动转 PNG + 画面适配缩放） ----------
function loadAnyImageFile(file) {
  return new Promise((res, rej) => {
    if (!/^image\/(png|jpeg|webp)$/i.test(file.type) && !/\.(png|jpe?g|webp)$/i.test(file.name)) {
      rej(new Error('请选择 PNG、JPG 或 WebP 图片'));
      return;
    }
    const fr = new FileReader();
    fr.onload = () => {
      const im = new Image();
      im.onload = () => res(im);
      im.onerror = () => rej(new Error('图片读不出来'));
      im.src = fr.result;
    };
    fr.onerror = () => rej(new Error('文件读不出来'));
    fr.readAsDataURL(file);
  });
}

async function uploadPortraitDialog(person, presetLabel, screenSize, existingLabels = []) {
  const recH = Math.max(240, Math.min(1200, Math.round((Number(screenSize?.height) || 624) * 0.86)));
  const defaultLabel = presetLabel || (existingLabels.includes('默认') ? '' : '默认');
  let im = null;
  let scaleMode = 'fit'; // fit | original | custom
  let customH = recH;

  const renderPng = () => {
    if (!im) return null;
    const sw = im.naturalWidth, sh = im.naturalHeight;
    let th = sh;
    if (scaleMode === 'fit') th = sh > recH ? recH : sh;
    else if (scaleMode === 'custom') th = Math.max(64, Math.min(2400, Math.round(customH || recH)));
    const tw = Math.max(1, Math.round(sw * th / sh));
    const cv = document.createElement('canvas');
    cv.width = tw; cv.height = th;
    const ctx = cv.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(im, 0, 0, tw, th);
    return { data: cv.toDataURL('image/png'), w: tw, h: th };
  };

  return openDialog(`<header><h3>${presetLabel ? `替换「${esc(person.name)}」的立绘 · ${esc(presetLabel)}` : `上传「${esc(person.name)}」的立绘图片`}</h3><button type="button" class="quiet small" data-x>取消</button></header>
    <div class="dbody">
      <label class="drop" id="ppDrop"><input type="file" accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp" id="ppFile" hidden><span>把 PNG / JPG / WebP 立绘拖到这里，或点这里选图片</span></label>
      <div class="fnote" style="margin-top:6px">直接使用整张图片作为立绘，无需拆部位分层。推荐带透明背景的 PNG（JPG / WebP 会自动转为 PNG）。</div>
      <div id="ppPrev" class="pport-upprev" hidden></div>
      <div class="fgrid" style="margin-top:10px">
        <label for="ppLabel">立绘名称</label>
        <input id="ppLabel" maxlength="24" value="${esc(defaultLabel)}" ${presetLabel ? 'readonly' : ''} placeholder="例：默认、微笑、生气、礼服（不含空格）">
        <label for="ppScale">尺寸适配</label>
        <div class="sf-frames-row">
          <select id="ppScale" style="flex:1">
            <option value="fit" selected>适配游戏画面（高超过 ${recH}px 自动等比缩小，推荐）</option>
            <option value="original">保持原图尺寸</option>
            <option value="custom">自定义高度（像素）</option>
          </select>
          <input id="ppCustomH" type="number" min="64" max="2400" value="${recH}" style="width:88px" hidden>
        </div>
      </div>
      <div class="fnote" id="ppCmdNote" style="margin-top:8px"></div>
      <div id="ppErr"></div>
    </div>
    <footer><span class="sp"></span><button type="button" data-x>取消</button><button type="button" class="primary" data-ok disabled>保存立绘</button></footer>`,
    (d, done) => {
      const labelInp = $('#ppLabel', d);
      const scaleSel = $('#ppScale', d);
      const customInp = $('#ppCustomH', d);
      const prevBox = $('#ppPrev', d);
      const okBtn = $('[data-ok]', d);
      const fail = m => { $('#ppErr', d).innerHTML = m ? `<div class="err">${esc(m)}</div>` : ''; };

      const sync = () => {
        const lb = labelInp.value.trim() || '默认';
        $('#ppCmdNote', d).textContent = `保存为 img/pictures/立绘/${person.name}_${lb}.png，剧情里写「#立绘 ${person.name} ${lb} 左」即可显示。`;
        customInp.hidden = scaleMode !== 'custom';
        if (!im) { prevBox.hidden = true; okBtn.disabled = true; return; }
        const out = renderPng();
        prevBox.hidden = false;
        prevBox.innerHTML = `<img src="${out.data}" alt="立绘预览"><div class="dim" style="font-size:12px">原图 ${im.naturalWidth} × ${im.naturalHeight} px → 保存尺寸 ${out.w} × ${out.h} px</div>`;
        okBtn.disabled = false;
      };
      const pick = async file => {
        fail('');
        try { im = await loadAnyImageFile(file); } catch (err) { fail(err.message); return; }
        if (!presetLabel && !labelInp.value.trim()) {
          const stem = file.name.replace(/\.[^.]+$/, '').replace(new RegExp('^' + person.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '[_\\- ]?'), '').replace(/[\s/\\:*?"<>|]+/g, '').slice(0, 20);
          labelInp.value = stem || '默认';
        }
        sync();
      };
      $('#ppFile', d).onchange = e => e.target.files[0] && pick(e.target.files[0]);
      const drop = $('#ppDrop', d);
      drop.ondragover = e => { e.preventDefault(); drop.classList.add('over'); };
      drop.ondragleave = () => drop.classList.remove('over');
      drop.ondrop = e => { e.preventDefault(); drop.classList.remove('over'); if (e.dataTransfer.files[0]) pick(e.dataTransfer.files[0]); };
      labelInp.oninput = sync;
      scaleSel.onchange = e => { scaleMode = e.target.value; sync(); };
      customInp.oninput = e => { customH = Number(e.target.value) || recH; sync(); };
      $$('[data-x]', d).forEach(b => b.onclick = () => done(null));
      okBtn.onclick = async () => {
        fail('');
        const label = labelInp.value.trim();
        if (!label) { fail('请填一个立绘名称（比如：默认、微笑）'); labelInp.focus(); return; }
        const out = renderPng();
        if (!out) { fail('请先选择一张图片'); return; }
        okBtn.disabled = true;
        try {
          const res = await api('person/portrait/save', { key: person.key, label, data: out.data, overwrite: true });
          IMGV['pictures/' + res.picture] = Date.now();
          toast(`已保存「${person.name}」的立绘「${label}」`);
          done(res);
        } catch (err) { fail(err.message); okBtn.disabled = false; }
      };
      sync();
    }).then(v => v || null);
}

// ---------- 从工程图片库直接选用一张图作为人物整图立绘 ----------
async function pickPortraitFromLibDialog(person, existingLabels = []) {
  const picked = await pickPictureDialog(`为「${person.name}」选择一张立绘图片`);
  if (!picked) return null;
  const stem = picked.split('/').at(-1).replace(new RegExp('^' + person.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '[_\\- ]?'), '').replace(/[\s/\\:*?"<>|]+/g, '').slice(0, 20);
  const suggest = existingLabels.includes('默认') ? (stem || '造型1') : '默认';
  const label = await promptDialog('给这张立绘起个名称', `例如：默认、微笑、礼服（剧情里将写 #立绘 ${person.name} 名称 左）`, suggest);
  if (!label) return null;
  try {
    const res = await api('person/portrait/save', { key: person.key, label, sourcePicture: picked, overwrite: true });
    IMGV['pictures/' + res.picture] = Date.now();
    toast(`已将图片「${picked}」设为「${person.name}」的立绘「${label}」`);
    return res;
  } catch (err) {
    toast(err.message, true);
    return null;
  }
}

// ---------- 给人物关联 / 编辑额外小人（造型） ----------
async function actorLookDialog(person, existing) {
  let state = {
    name: existing ? existing.name : '',
    characterName: existing ? existing.characterName : '',
    characterIndex: existing ? (existing.characterIndex || 0) : 0,
    faceName: existing ? (existing.faceName || '') : '',
    faceIndex: existing ? (existing.faceIndex || 0) : 0,
  };
  return openDialog(`<header><h3>${existing ? `编辑「${esc(person.name)}」的关联小人` : `为「${esc(person.name)}」关联小人`}</h3><button type="button" class="quiet small" data-x>取消</button></header>
    <div class="dbody">
      <div class="fgrid">
        <label for="al_name">造型名称</label>
        <input id="al_name" maxlength="20" value="${esc(state.name)}" placeholder="例：合宿、校服、泳装、战斗（不含空格，不能叫默认）">
        <label>关联小人</label>
        <div class="al-pick-row">
          <span class="pspr" id="alSprPrev">${state.characterName ? '' : '<span class="pnone">未选</span>'}</span>
          <span class="dim" id="alSprText" style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis"></span>
          <button type="button" class="small" id="alPickSpr">选择小人</button>
        </div>
        <label>配套头像</label>
        <div class="al-pick-row">
          <span class="pspr" id="alFacePrev">${state.faceName ? '' : '<span class="pnone">沿用</span>'}</span>
          <span class="dim" id="alFaceText" style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis"></span>
          <button type="button" class="small" id="alPickFace">选择头像（可选）</button>
          <button type="button" class="small quiet" id="alClearFace" ${state.faceName ? '' : 'hidden'}>不改头像</button>
        </div>
      </div>
      <div class="fnote" id="alSyntaxNote" style="margin-top:10px"></div>
      <div id="alErr"></div>
    </div>
    <footer><span class="sp"></span><button type="button" data-x>取消</button><button type="button" class="primary" data-ok>${existing ? '保存修改' : '添加关联'}</button></footer>`,
    (d, done) => {
      const nameInp = $('#al_name', d);
      const syncPreview = () => {
        const sprPrev = $('#alSprPrev', d), sprText = $('#alSprText', d);
        if (state.characterName) {
          mountSprite(sprPrev, state.characterName, state.characterIndex, 2, 44, true);
          const spec = spriteFrameSpec(state.characterName);
          sprText.textContent = state.characterName + (isBigSheet(state.characterName) ? '' : ` · 第 ${state.characterIndex + 1} 个`) + (spec.frames !== 3 ? `（${spec.frames} 帧）` : '');
        } else {
          sprPrev.innerHTML = '<span class="pnone">未选</span>';
          sprText.textContent = '还没选小人';
        }
        const facePrev = $('#alFacePrev', d), faceText = $('#alFaceText', d), clearFace = $('#alClearFace', d);
        if (state.faceName) {
          mountSprite(facePrev, state.faceName, state.faceIndex, 2, 44, false, 'faces');
          faceText.textContent = `${state.faceName} · 第 ${state.faceIndex + 1} 个`;
          clearFace.hidden = false;
        } else {
          facePrev.innerHTML = '<span class="pnone">沿用</span>';
          faceText.textContent = '切换小人时保持原头像不变';
          clearFace.hidden = true;
        }
        const nm = nameInp.value.trim() || '造型名';
        $('#alSyntaxNote', d).textContent = `在事件或场景里写一行「#换装 ${person.name} ${nm}」即可切换；写「#换装 ${person.name} 默认」切回原貌。`;
      };
      nameInp.oninput = syncPreview;
      $('#alPickSpr', d).onclick = async () => {
        const picked = await spritePicker({ name: state.characterName, index: state.characterIndex, dir: 2, pattern: 1 }, { title: `选择「${person.name}」的关联小人`, noDir: true, allowNone: false, parent: d });
        if (picked && picked.name) {
          state.characterName = picked.name;
          state.characterIndex = picked.index || 0;
          if (!nameInp.value.trim()) nameInp.value = picked.name.replace(/^[!$]+/, '').slice(0, 18);
          syncPreview();
        }
      };
      $('#alPickFace', d).onclick = async () => {
        const picked = await facePicker({ name: state.faceName, index: state.faceIndex }, `选择配套头像（可选）`);
        if (picked) {
          state.faceName = picked.name || '';
          state.faceIndex = picked.index || 0;
          syncPreview();
        }
      };
      $('#alClearFace', d).onclick = () => { state.faceName = ''; state.faceIndex = 0; syncPreview(); };
      $$('[data-x]', d).forEach(b => b.onclick = () => done(null));
      $('[data-ok]', d).onclick = async () => {
        $('#alErr', d).innerHTML = '';
        const nm = nameInp.value.trim();
        if (!nm) { $('#alErr', d).innerHTML = '<div class="err">请给这个关联小人起个造型名</div>'; nameInp.focus(); return; }
        if (!state.characterName) { $('#alErr', d).innerHTML = '<div class="err">请先选择一个小人行走图</div>'; return; }
        try {
          const out = await api('actor/look/save', {
            actorId: person.actorId,
            prevName: existing ? existing.name : '',
            name: nm,
            characterName: state.characterName,
            characterIndex: state.characterIndex,
            faceName: state.faceName,
            faceIndex: state.faceIndex,
          });
          toast(existing ? `已更新造型「${out.look.name}」` : `已关联小人「${out.look.name}」`);
          done(out);
        } catch (err) { $('#alErr', d).innerHTML = `<div class="err">${esc(err.message)}</div>`; }
      };
      syncPreview();
      nameInp.focus();
    }).then(v => v || null);
}

// ---------- 选小人 / 选头像 ----------
// 返回 { name, index, dir, pattern }；name 为空 = 不要图像
async function spritePicker(cur, opt = {}) {
  const r0 = await api('sheets?sub=characters');
  if (S.project) S.project.spriteFrames = r0.frames || {};
  if (opt.parent && !opt.parent.open) return null;
  const initSpec = spriteFrameSpec(cur.name || '');
  let sel = { name: cur.name || '', index: cur.index || 0, dir: cur.dir || 2, pattern: cur.pattern == null ? initSpec.idle : cur.pattern };
  return openDialog(`<header><h3>${esc(opt.title || '选小人')}</h3><button class="quiet small" data-x>取消</button></header>
    <div class="dbody" style="max-height:74vh">
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><input id="spq" placeholder="筛选图名（共 ${r0.sheets.length} 张）" style="flex:1;min-width:140px">
        ${opt.allowNone !== false ? '<button class="small" data-none>不要图像</button>' : ''}</div>
      <div id="spl" class="sheetgrid"></div>
      <div class="spsel" id="spsel"></div>
    </div>
    <footer><span class="dim" id="spinfo" style="font-size:12.5px"></span><span class="sp"></span><button class="primary" data-ok>用这个</button></footer>`,
    (d, done) => {
      const info = () => {
        const spec = sel.name ? spriteFrameSpec(sel.name) : null;
        $('#spinfo', d).textContent = sel.name ? `${sel.name}${isBigSheet(sel.name) ? '' : ' 第 ' + (sel.index + 1) + ' 个'}${spec && spec.frames !== 3 ? ` · ${spec.frames} 帧` : ''}` : '不要图像';
      };
      const drawSel = async () => {
        const box = $('#spsel', d);
        info();
        if (!sel.name || opt.noDir) { box.innerHTML = ''; return; }
        const name = sel.name;
        const im = await loadSheet(name);
        if (!d.open || sel.name !== name) return;
        if (!im) { box.innerHTML = ''; return; }
        const spec = spriteFrameSpec(name);
        const maxShow = Math.min(spec.frames, 12);
        box.innerHTML = `<span class="dim">朝向和姿势（共 ${spec.frames} 帧）：</span>`;
        for (const dir of [2, 4, 6, 8]) for (let pt = 0; pt < maxShow; pt++) {
          const b = document.createElement('button');
          b.className = 'spdir' + (sel.dir === dir && sel.pattern === pt ? ' on' : '');
          b.title = `${({ 2: '朝下', 4: '朝左', 6: '朝右', 8: '朝上' })[dir]} · 第 ${pt + 1} 帧`;
          const f = frameOf(im, sel.name, sel.index, dir, pt);
          const cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round(f.pw)); cv.height = Math.max(1, Math.round(f.ph)); cv.className = 'sprcv';
          cv.style.height = '36px'; cv.style.width = 36 * f.pw / f.ph + 'px';
          cv.getContext('2d').drawImage(im, f.sx, f.sy, f.pw, f.ph, 0, 0, cv.width, cv.height);
          b.appendChild(cv);
          b.onclick = () => { sel.dir = dir; sel.pattern = pt; drawSel(); };
          box.appendChild(b);
        }
      };
      const draw = q => {
        const list = r0.sheets.filter(s => !q || s.name.toLowerCase().includes(q)).slice(0, 80);
        $('#spl', d).innerHTML = list.map(s => {
          const spec = spriteFrameSpec(s.name);
          return `<div class="sheet"><div class="sheetname">${esc(s.name)}${spec.frames !== 3 ? ` <span class="fbadge">${spec.frames}帧</span>` : ''}</div><div class="sheetchars">${(s.big ? [0] : [0, 1, 2, 3, 4, 5, 6, 7]).map(i => `<button class="schar ${sel.name === s.name && sel.index === i ? 'on' : ''}" data-n="${esc(s.name)}" data-i="${i}" title="${s.uses[i] ? '用在 ' + s.uses[i] + ' 处' : '没被用到'}"></button>`).join('')}</div></div>`;
        }).join('') || '<div class="dim">没有符合的</div>';
        $$('.schar', d).forEach(b => {
          mountSprite(b, b.dataset.n, Number(b.dataset.i), 2, 40, false);
          b.onclick = () => { sel.name = b.dataset.n; sel.index = Number(b.dataset.i); sel.pattern = spriteFrameSpec(sel.name).idle; $$('.schar.on', d).forEach(x => x.classList.remove('on')); b.classList.add('on'); drawSel(); };
        });
      };
      $('#spq', d).oninput = e => draw(e.target.value.trim().toLowerCase());
      if ($('[data-none]', d)) $('[data-none]', d).onclick = () => done({ name: '', index: 0, dir: 2, pattern: 1 });
      $('[data-x]', d).onclick = () => done(null);
      $('[data-ok]', d).onclick = () => done({ ...sel });
      draw(''); drawSel();
      const on = $('.schar.on', d); if (on) on.scrollIntoView({ block: 'center' });
    }).then(v => v || null);
}
async function facePicker(cur, title) {
  const r0 = await api('sheets?sub=faces');
  let sel = { name: cur.name || '', index: cur.index || 0 };
  return openDialog(`<header><h3>${esc(title || '选头像')}</h3><button class="quiet small" data-x>取消</button></header>
    <div class="dbody" style="max-height:74vh"><div style="display:flex;gap:8px"><input id="fq" placeholder="筛选（共 ${r0.sheets.length} 张）" style="flex:1"><button class="small" data-none>不要头像</button></div><div id="fl" class="sheetgrid"></div></div>
    <footer><span class="sp"></span><button class="primary" data-ok>用这个</button></footer>`,
    (d, done) => {
      const draw = q => {
        $('#fl', d).innerHTML = r0.sheets.filter(s => !q || s.name.toLowerCase().includes(q)).slice(0, 60).map(s => `<div class="sheet"><div class="sheetname">${esc(s.name)}</div><div class="sheetchars faces">${[0, 1, 2, 3, 4, 5, 6, 7].map(i => `<button class="schar ${sel.name === s.name && sel.index === i ? 'on' : ''}" data-n="${esc(s.name)}" data-i="${i}"></button>`).join('')}</div></div>`).join('') || '<div class="dim">没有头像图</div>';
        $$('.schar', d).forEach(b => { mountSprite(b, b.dataset.n, Number(b.dataset.i), 2, 56, false, 'faces'); b.onclick = () => { sel = { name: b.dataset.n, index: Number(b.dataset.i) }; $$('.schar.on', d).forEach(x => x.classList.remove('on')); b.classList.add('on'); }; });
      };
      $('#fq', d).oninput = e => draw(e.target.value.trim().toLowerCase());
      $('[data-none]', d).onclick = () => done({ name: '', index: 0 });
      $('[data-x]', d).onclick = () => done(null);
      $('[data-ok]', d).onclick = () => done(sel);
      draw('');
    }).then(v => v || null);
}
