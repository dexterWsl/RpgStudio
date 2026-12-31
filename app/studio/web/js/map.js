'use strict';
// 地图：渲染（照 MZ 引擎）、事件、图块、区域、通行、高低差和天气
const TM = window.Tilemap;
const FX = window.RpgStudioMapEffects;
// 编辑器临时层，保存时和 RPG Maker 的六层图块分开。
const HEIGHT_LAYER = 6;
const PASSAGE_LAYER = 7;
const TILE_LAYERS = [3, 2, 1, 0];
const ALL_TILE_LAYERS = 0b1111;
const PASSAGE_BRUSHES = {
  [FX.PASSAGE.OPEN]: { label: '可走', mark: '○', color: '#54dea2', fill: 'rgba(27, 186, 122, .33)' },
  [FX.PASSAGE.BLOCKED]: { label: '禁行', mark: '×', color: '#ff8990', fill: 'rgba(227, 67, 79, .43)' },
  [FX.PASSAGE.DEFAULT]: { label: '按图块', mark: '·', color: 'var(--ink2)' },
};
const STAIRS = [[0, '清除'], [8, '↑'], [6, '→'], [2, '↓'], [4, '←']];
const STAIR_LABELS = { 0: '无', 8: '向上', 6: '向右', 2: '向下', 4: '向左' };
const WEATHER_LABELS = { inherit: '沿用当前天气', none: '无天气效果', rain: '雨', storm: '暴雨', snow: '雪' };
const LIGHT_LABELS = { circle: '圆形', flashlight: '扇形（手电筒）', window: '窗格透光（随时间变向变色）' };
const DAYLIGHT_LABELS = { off: '关闭（固定黑幕）', indoor: '室内窗光（随时间自然变化）', outdoor: '户外天光（随日夜变化）', dim: '昏暗旧屋（随时间微暗变化）', night: '夜空（常驻冷月夜色）' };
const LIGHT_SCHEDULE_LABELS = { always: '全天常亮', day: '仅白天（窗光日照）', dusk: '仅黄昏（夕阳余晖）', night: '仅夜间（入夜自动开灯）' };
const LIGHT_ROLE_LABELS = { general: '普通光源', indoor: '室内照明（受房间开关控制）', emergency: '应急照明（夜间无灯或断电时亮）' };
const charCache = new Map();
function loadSheet(name) {
  if (!charCache.has(name)) charCache.set(name, new Promise(res => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = img('characters', name); }));
  return charCache.get(name);
}
const tileImgCache = new Map();
const loadTileSheet = name => {
  if (!name) return Promise.resolve(null);
  const url = img('tilesets', name);
  if (!tileImgCache.has(url)) {
    tileImgCache.set(url, fetch(url).then(response => {
      if (!response.ok) throw new Error('图块图不存在');
      return response.blob();
    }).then(blob => createImageBitmap(blob)).catch(() => {
      tileImgCache.delete(url);
      return null;
    }));
  }
  return tileImgCache.get(url);
};
const ZOOMS = [8, 12, 16, 20, 24, 32, 40, 48, 64, 96];
const regionColor = r => `hsla(${(r * 47) % 360},78%,56%,.45)`;
const SET_NAMES = ['A1', 'A2', 'A3', 'A4', 'A5', 'B', 'C', 'D', 'E'];
function tileLabel(id) {
  if (!id) return '空';
  if (TM.isAuto(id)) {
    const k = TM.kindOf(id);
    const [set, n] = k < 16 ? ['A1', k] : k < 48 ? ['A2', k - 16] : k < 80 ? ['A3', k - 48] : ['A4', k - 80];
    return `${set} 第 ${n + 1} 种（自动接边）`;
  }
  if (TM.isA5(id)) return `A5 #${id - TM.ID.A5}`;
  return `${'BCDE'[Math.floor(id / 256)]} #${id % 256}`;
}

let ME = null;   // 当前打开的地图编辑状态

// opts.embed：嵌在别的页面里（剧情进度的「选天 → 选地图」）：只有地图和缩放，点事件 / 空格子交给 opts.onEvent(e, page) / opts.onEmpty(p)
async function viewMap(main, id, mode, opts = {}) {
  const embed = opts.embed ? opts : null;
  const previous = opts.preserveView && ME?.id === id && !ME.embed ? ME : null;
  if (!embed) revealMap(id);
  main.innerHTML = '<div class="loading">正在读取地图…</div>';
  const [m, tiles, sets] = await Promise.all([
    api('map?id=' + id), api('maptiles?id=' + id),
    embed ? null : api('tilesets').catch(() => null),
  ]);
  m.weather ??= FX.readWeather('');
  const names = (tiles.tileset && tiles.tileset.names) || [];
  const parallaxName = tiles.parallax?.name || m.parallax;
  const fgList = Array.isArray(tiles.foreground) ? tiles.foreground : [];
  const [sheets, plx, fgImgs] = await Promise.all([
    Promise.all(names.map(loadTileSheet)),
    parallaxName && (!embed || tiles.parallax?.show) ? new Promise(r => { const im = new Image(); im.onload = () => r(im); im.onerror = () => r(null); im.src = img('parallaxes', parallaxName); }) : null,
    Promise.all(fgList.map(fg => fg?.image ? new Promise(r => { const im = new Image(); im.onload = () => r(im); im.onerror = () => r(null); im.src = img('parallaxes', fg.image); }) : null)),
  ]);
  const w = m.width, h = m.height;
  const data = (tiles.data || []).slice(0, w * h * 6);
  while (data.length < w * h * 6) data.push(0);
  const terrain = tiles.terrain?.length ? tiles.terrain : new Array(w * h).fill(0);
  // 本地服务重启前可能仍返回旧版地图数据。
  const hasPassage = Array.isArray(tiles.passage);
  const hasLights = Array.isArray(tiles.lights);
  const passage = tiles.passage?.length ? tiles.passage : new Array(w * h).fill(FX.PASSAGE.DEFAULT);
  ME = {
    id, m, w, h, data: data.concat(terrain, passage), sheets, hash: tiles.hash, missing: tiles.missing || [], tileset: tiles.tileset, scrollType: tiles.scrollType, resizeLimit: tiles.resizeLimit,
    flags: (tiles.tileset && tiles.tileset.flags) || [],
    hasTiles: sheets.some(Boolean),
    layerNames: FX.readLayerNames({ rpgStudioLayerNames: tiles.layerNames || m.layerNames }),
    walkLayer: tiles.walkLayer ?? m.walkLayer ?? null,
    hasPassage, hasLights, lights: tiles.lights || [], daylight: FX.readDaylight({ rpgStudioDaylight: tiles.daylight }), lightRanges: tiles.lightRanges === true, lightSelected: null, lightPreviewDirection: 6,
    hasParallax: !!plx, showParallax: !!plx && (previous?.showParallax ?? true), fgImgs: fgImgs.filter(Boolean), bannerTimer: 0,
    mode: ['tiles', 'regions', 'passage', 'height', 'lights'].includes(mode) ? mode : 'events',
    tool: 'pen', layer: previous?.layer ?? 0, visibleLayers: previous?.visibleLayers ?? ALL_TILE_LAYERS,
    region: 1, passage: FX.PASSAGE.OPEN, heightValue: 1, stair: 8, heightBrush: 'level', tab: previous?.tab ?? null,
    sel: { w: 1, h: 1, ids: [[null]] }, selRect: null, rulePoint: null, ruleLayer: null,
    undo: [], redo: [], seq: 0, savedTop: 0,
    C: Math.max(8, Math.min(48, Math.floor(4096 / Math.max(w, h)))),
    D: previous?.D || 0, grid: false, embed,
  };
  if (embed) ME.mode = 'events';
  try { ME.grid = localStorage.getItem('studio.grid') === '1'; } catch { }
  if (embed) {
    main.innerHTML = `<div class="mapembed">
      <div class="tools" id="tools"></div>
      <div class="mapedit" id="mapedit"><div>
        <div class="board ${S.labels ? 'labels' : ''} ${ME.hasTiles ? 'tiled' : ''}" id="board"><div class="stage" id="stage">
          <canvas id="cvBase"></canvas><canvas id="cvOver"></canvas><div class="hit" id="hit"></div><div class="evlayer" id="evlayer"></div><div class="cursorbox hidden" id="cbox"></div>
        </div></div>
        <div class="status" id="status"></div>
      </div><aside class="palette hidden" id="palette" aria-label="图块"></aside></div>
    </div>`;
    return mountBoard(plx, w, h);
  }
  const parentChain = []; { const byId = new Map(S.maps.map(x => [x.id, x])); let x = byId.get(m.props.parentId); while (x) { parentChain.unshift(x); x = byId.get(x.parentId); } }
  main.innerHTML = `<div class="page wide">
    <div class="crumbs">${parentChain.map(x => `<a href="#/map/${x.id}">${esc(x.name)}</a><span>›</span>`).join('')}</div>
    <div class="titlebar"><h1><span class="id num">地图 ${m.id}</span>${esc(m.name)}</h1>${m.displayName ? `<span class="tag">显示名：${esc(m.displayName)}</span>` : ''}
      <button class="small" id="mapSwitch" title="按地图编号或名称查找">切换地图</button>
      <span class="sp"></span>
      <button class="small" id="mapPlay" title="跳过标题，直接从这张地图开始（开始地图就站在开始位置，别的地图找一格能站的）">▶ 在这里试玩</button>
      <button class="small" id="mapWeather">天气</button>
      <button class="small" id="mapEnemies">敌人设置</button>
      <button class="small" id="mapResize">调整尺寸</button>
      <button class="small" id="mapProps">地图属性</button>
      ${moreMenu([{ id: 'mapChild', label: '新建子地图' }, { id: 'mapCopy', label: '复制这张地图' }, { id: 'mapDel', label: '删除这张地图', danger: true }])}
    </div>
    <div class="meta"><span class="num">${w} × ${h}</span><span>${esc(m.tileset)}</span>${m.bgm ? `<span>BGM：${esc(m.bgm)}</span>` : ''}${m.parallax ? `<span>远景：${esc(m.parallax)}</span>` : ''}<span id="mapWeatherLabel" ${m.weather.type === 'inherit' ? 'hidden' : ''}>进图天气：${WEATHER_LABELS[m.weather.type]}</span><span>${m.events.length} 个事件</span></div>
    ${ME.missing.length ? `<div class="warnline">图块集里有 ${ME.missing.length} 张图在 img/tilesets 里找不到：${ME.missing.map(esc).join('、')}。用到它们的格子会是空的。</div>` : ''}
    ${parallaxName && !plx ? `<div class="warnline">无法加载远景图「${esc(parallaxName)}」。可以在「地图属性」中重新选择。</div>` : ''}
    ${!ME.hasTiles && !plx ? `<div class="warnline">这张地图的图块集没有可用的图片。</div>` : ''}
    <div class="maptop">
      <div class="seg" id="mmode" role="tablist">
        <button data-mode="events">事件</button><button data-mode="tiles" ${ME.hasTiles ? '' : 'disabled'}>图块</button><button data-mode="passage" ${hasPassage ? '' : 'disabled title="重启 rpgStudio 后即可编辑通行"'}>通行</button><button data-mode="regions">区域</button><button data-mode="height">高低差</button>
        <button data-mode="lights" ${hasLights ? '' : 'disabled title="重启 rpgStudio 后即可编辑光源"'}>光源</button>
      </div>
      <span class="dim" id="modeHint"></span>
      <span class="stagenote" id="stageNote" hidden></span>
      <span class="sp"></span>
      <label style="display:inline-flex;gap:6px;align-items:center;cursor:pointer;font-size:12.5px"><input type="checkbox" id="gridToggle" ${ME.grid ? 'checked' : ''}> 网格</label>
      <label style="display:inline-flex;gap:6px;align-items:center;cursor:pointer;font-size:12.5px"><input type="checkbox" id="lblToggle" ${S.labels ? 'checked' : ''}> 事件名</label>
    </div>
    <div class="tools" id="tools"></div>
    <div class="mapedit" id="mapedit">
      <div>
        <div class="board-wrap">
          <div class="board-banner" id="boardBanner" hidden role="status" aria-live="polite"></div>
          <div class="board ${S.labels ? 'labels' : ''} ${ME.hasTiles ? 'tiled' : ''}" id="board">
            <div class="stage" id="stage">
              <canvas id="cvBase"></canvas><canvas id="cvOver"></canvas>
              <div class="hit" id="hit"></div>
              <div class="evlayer" id="evlayer"></div>
              <div class="cursorbox hidden" id="cbox"></div>
            </div>
          </div>
        </div>
        <div class="status" id="status"></div>
      </div>
      <aside class="map-sidebar" id="mapSidebar" aria-label="地图绘制">
        ${mapTilesetControl(sets?.tilesets || [], Number(m.props.tilesetId) || 0, tiles.tileset)}
        ${ME.hasTiles || ME.hasParallax || ME.walkLayer !== null ? mapLayerPanel() : ''}
        <div class="palette hidden" id="palette" aria-label="调色板"></div>
      </aside>
    </div>
    <div id="evTableBox" style="margin-top:14px"></div>
  </div>`;
  $('#gridToggle').onchange = e => { ME.grid = e.target.checked; try { localStorage.setItem('studio.grid', ME.grid ? '1' : '0'); } catch { } drawOverlay(); };
  $('#lblToggle').onchange = e => { S.labels = e.target.checked; remember(); $('#board').classList.toggle('labels', S.labels); };
  $('#mapProps').onclick = () => mapPropsDialog();
  $('#mapSwitch').onclick = async event => {
    const button = event.currentTarget;
    const maps = new Map(S.maps.map(x => [x.id + ' · ' + (x.name || '未命名') + (x.id === m.id ? '（当前）' : ''), x.id]));
    const id = maps.get(await chooseDialog('切换地图', [...maps.keys()]));
    if (button.isConnected && id && id !== m.id) location.hash = '#/map/' + id;
  };
  $('#mapWeather').onclick = () => mapWeatherDialog();
  $('#mapEnemies').onclick = () => mapEnemiesDialog(id).catch(e => toast(e.message, true));
  $('#mapResize').onclick = () => mapResizeDialog();
  bindMenu(main);
  $('#mapChild').onclick = () => newMapDialog(id);
  $('#mapPlay').onclick = () => { const st = S.project.start || {}; playGame(st.map === id ? { map: id, x: st.x, y: st.y } : { map: id, x: -1, y: -1 }); };
  $('#mapCopy').onclick = () => copyMap();
  $('#mapDel').onclick = () => deleteMap();
  $$('#mmode button').forEach(b => b.onclick = () => setMapMode(b.dataset.mode));
  const tilesetSelect = $('#mapTileset');
  tilesetSelect.onchange = () => switchMapTileset(tilesetSelect);
  bindMapLayers();
  await mountBoard(plx, w, h);
}
const meLayerShort = z => ME?.layerNames?.[z] ? `第 ${z + 1} 层「${ME.layerNames[z]}」` : `第 ${z + 1} 层`;
function showBoardBanner(msg = '') {
  const el = $('#boardBanner');
  if (!el || !ME || ME.embed) return;
  clearTimeout(ME.bannerTimer);
  const pinnedText = () => (ME.hasParallax && ME.showParallax && !ME.visibleLayers)
    ? '只看远景 · 已暂时隐藏图块层（再点一次或点「显示全部」恢复）' : '';
  const applyPinned = () => {
    const p = pinnedText();
    el.hidden = !p;
    el.classList.toggle('pinned', !!p);
    el.textContent = p;
  };
  if (!msg) { applyPinned(); return; }
  el.textContent = msg;
  el.classList.toggle('pinned', !!pinnedText() && msg === pinnedText());
  el.hidden = false;
  ME.bannerTimer = setTimeout(() => { if (el.isConnected) applyPinned(); }, 2200);
}
async function renameMapLayer(z) {
  if (!ME || !(z >= 0 && z < 4)) return;
  const cur = ME.layerNames[z] || '';
  const next = await promptDialog(
    `第 ${z + 1} 层备注名称`,
    '起个好记的名字（例如：墙体地面、雨夜血迹、机关层；留空恢复默认）',
    cur
  );
  if (next === null || next === undefined) return;
  const copy = ME.layerNames.slice();
  copy[z] = next;
  try {
    const r = await api('map/layers', { map: ME.id, layerNames: copy });
    ME.layerNames = FX.normalizeLayerNames(r.layerNames);
    if (ME.m) ME.m.layerNames = ME.layerNames.slice();
    syncMapLayers();
    if (ME.mode === 'lights') drawPalette();
    showBoardBanner(ME.layerNames[z] ? `已将第 ${z + 1} 层命名为「${ME.layerNames[z]}」` : `已恢复第 ${z + 1} 层默认名称`);
  } catch (e) { toast(e.message, true); }
}
function mapLayerPanel() {
  return `<section class="map-layers" id="mapLayers" aria-labelledby="mapLayersLabel">
    <div class="map-layers-head">
      <h2 id="mapLayersLabel">图层</h2><button type="button" class="quiet small hidden" id="showMapLayers">显示全部</button>
      ${ME.hasTiles ? '<button type="button" class="quiet small" data-layer="-1" aria-pressed="false" title="使用原来的自动分层规则">自动分层</button>' : ''}
    </div>
    ${ME.hasTiles ? TILE_LAYERS.map(z => `<div class="map-layer-row">
      <button type="button" data-layer="${z}" aria-pressed="false" title="切换到第 ${z + 1} 层（双击可改备注名）"><span class="layer-num">第 ${z + 1} 层</span><span class="layer-note" data-layer-note="${z}">${esc(ME.layerNames[z] || '')}</span></button>
      <button type="button" class="quiet small layer-rename" data-layer-rename="${z}" title="给第 ${z + 1} 层写备注名">改名</button>
      <button type="button" class="quiet small" data-layer-visible="${z}" aria-label="显示第 ${z + 1} 层" aria-pressed="true">隐藏</button>
    </div>`).join('') : ''}
    ${ME.hasParallax ? `<div class="map-layer-row map-parallax-row">
      <span class="parallax-label">远景${ME.m.parallax ? `<small class="layer-note">${esc(ME.m.parallax)}</small>` : ''}</span>
      ${ME.hasTiles ? '<button type="button" class="quiet small" id="mapParallaxOnly" aria-pressed="false" title="显示远景并隐藏上面的图块层">只看远景</button>' : ''}
      <button type="button" class="quiet small" id="mapParallaxVisible" aria-label="显示远景" aria-pressed="true">隐藏</button>
    </div>` : ''}
    ${ME.walkLayer !== null ? `<div class="map-walk-layer">
      <label for="mapWalkLayer">玩家行走层</label>
      <select id="mapWalkLayer" aria-describedby="mapWalkLayerHint">
        <option value="0">原生规则（☆）</option>
        ${Array.from({ length: FX.LAYER_COUNT }, (_, i) => `<option value="${i + 1}">${esc(FX.layerLabel(i + 1, ME.layerNames))}</option>`).join('')}
      </select>
      <p id="mapWalkLayerHint" class="dim" role="status"></p>
    </div>` : ''}
  </section>`;
}
const layerVisible = z => !!(ME.visibleLayers & (1 << z));
const mapLayerText = () => !ME.visibleLayers ? '未显示图层' : ME.layer < 0 ? '自动分层' : '正在编辑 ' + FX.layerLabel(ME.layer + 1, ME.layerNames);
function nextVisibleLayer(layer) {
  for (let z = layer + 1; z < 4; z++) if (layerVisible(z)) return z;
  return TILE_LAYERS.find(layerVisible) ?? layer;
}
function syncMapLayers() {
  const panel = $('#mapLayers');
  if (!panel) return;
  const allVisible = ME.visibleLayers === ALL_TILE_LAYERS;
  const auto = $('[data-layer="-1"]', panel);
  if (auto) {
    auto.disabled = !allVisible;
    auto.title = allVisible ? '使用原来的自动分层规则' : '显示全部图块层后可使用自动分层';
  }
  $$('[data-layer]', panel).forEach(button => {
    const z = Number(button.dataset.layer);
    button.setAttribute('aria-pressed', ME.mode === 'tiles' && !!ME.visibleLayers && z === ME.layer);
    if (z >= 0) {
      const noteEl = $('[data-layer-note]', button);
      if (noteEl) noteEl.textContent = ME.layerNames[z] || '';
      button.title = FX.layerLabel(z + 1, ME.layerNames) + '（双击可改备注名）';
    }
  });
  $$('[data-layer-visible]', panel).forEach(button => {
    const z = Number(button.dataset.layerVisible);
    const visible = layerVisible(z);
    button.setAttribute('aria-pressed', visible);
    button.textContent = visible ? '隐藏' : '显示';
  });
  const parallax = $('#mapParallaxVisible', panel);
  if (parallax) {
    parallax.setAttribute('aria-pressed', ME.showParallax);
    parallax.textContent = ME.showParallax ? '隐藏' : '显示';
  }
  const parallaxOnly = $('#mapParallaxOnly', panel);
  if (parallaxOnly) parallaxOnly.setAttribute('aria-pressed', ME.hasParallax && ME.showParallax && !ME.visibleLayers);
  const walk = $('#mapWalkLayer', panel);
  if (walk) {
    const n = ME.walkLayer;
    walk.value = String(n);
    for (let i = 1; i <= FX.LAYER_COUNT; i++) walk.options[i].textContent = FX.layerLabel(i, ME.layerNames);
    $('#mapWalkLayerHint', panel).textContent = !n ? '按图块集的 ☆ 显示角色遮挡。'
      : n === FX.LAYER_COUNT ? '角色显示在四层图块上方。'
        : `第 ${n + 1}${n + 1 === FX.LAYER_COUNT ? '' : '～' + FX.LAYER_COUNT} 层遮挡角色。通行由第 ${n} 层及以下图块决定。`;
  }
  $('#showMapLayers').classList.toggle('hidden', allVisible && (!parallax || ME.showParallax));
  const label = $('#mapEditingLayer');
  if (label) label.textContent = mapLayerText();
  if (ME.rulePoint) syncTileRuleSelection();
}
function bindMapLayers() {
  const panel = $('#mapLayers');
  if (!panel) return;
  const walk = $('#mapWalkLayer', panel);
  if (walk) walk.onchange = async () => {
    const editor = ME;
    walk.disabled = true;
    try {
      const r = await api('map/walk-layer', { map: editor.id, previous: editor.walkLayer, walkLayer: Number(walk.value) });
      editor.walkLayer = r.walkLayer;
      if (ME === editor && walk.isConnected) {
        drawAllCells();
        showBoardBanner(r.walkLayer ? '玩家行走层已设为 ' + FX.layerLabel(r.walkLayer, editor.layerNames) : '已恢复原生图块遮挡规则');
      }
    } catch (e) { toast(e.message, true); }
    finally {
      if (ME === editor && walk.isConnected) {
        walk.disabled = false;
        syncMapLayers();
      }
    }
  };
  $$('[data-layer]', panel).forEach(button => {
    const layer = Number(button.dataset.layer);
    button.onclick = () => {
      const reveal = layer >= 0 && !layerVisible(layer);
      if (reveal) ME.visibleLayers |= 1 << layer;
      ME.layer = layer;
      ME.ruleLayer = null;
      if (ME.mode !== 'tiles') setMapMode('tiles');
      else syncMapLayers();
      if (reveal) { drawAllCells(); showBoardBanner(meLayerShort(layer) + ' 已显示并切为当前编辑层'); }
    };
    if (layer >= 0) button.ondblclick = e => { e.preventDefault(); renameMapLayer(layer); };
  });
  $$('[data-layer-rename]', panel).forEach(button => button.onclick = () => renameMapLayer(Number(button.dataset.layerRename)));
  $$('[data-layer-visible]', panel).forEach(button => button.onclick = () => {
    const layer = Number(button.dataset.layerVisible);
    const wasVisible = layerVisible(layer);
    ME.visibleLayers ^= 1 << layer;
    if (wasVisible && (ME.layer === layer || ME.layer < 0)) ME.layer = nextVisibleLayer(layer);
    if (!wasVisible && (!layerVisible(ME.layer) || layer > ME.layer)) ME.layer = layer;
    syncMapLayers();
    drawAllCells();
    showBoardBanner(meLayerShort(layer) + (layerVisible(layer) ? ' 已显示' : ' 已隐藏'));
  });
  $('#mapParallaxVisible', panel)?.addEventListener('click', () => {
    ME.showParallax = !ME.showParallax;
    syncMapLayers();
    drawAllCells();
    showBoardBanner(ME.showParallax ? '远景底图已显示' : '远景底图已隐藏');
  });
  $('#mapParallaxOnly', panel)?.addEventListener('click', () => {
    if (ME.showParallax && !ME.visibleLayers) {
      ME.visibleLayers = ALL_TILE_LAYERS;
      syncMapLayers();
      drawAllCells();
      showBoardBanner('已恢复显示全部图块层');
      return;
    }
    ME.showParallax = true;
    ME.visibleLayers = 0;
    syncMapLayers();
    drawAllCells();
    showBoardBanner('只看远景 · 已暂时隐藏图块层（再点一次或点「显示全部」恢复）');
  });
  $('#showMapLayers').onclick = () => {
    ME.visibleLayers = ALL_TILE_LAYERS;
    ME.showParallax = ME.hasParallax;
    syncMapLayers();
    drawAllCells();
    showBoardBanner('已恢复显示全部图层');
  };
}
// 画布、事件层、缩放：独立页面和嵌入用同一套
async function mountBoard(plx, w, h) {
  const cv = $('#cvBase'), ov = $('#cvOver');
  cv.width = ov.width = w * ME.C; cv.height = ov.height = h * ME.C;
  ME.ctx = cv.getContext('2d'); ME.octx = ov.getContext('2d');
  ME.ctx.imageSmoothingEnabled = false;
  if (plx) {
    // 远景从地图左上角开始平铺，方便沿底图上的道路和边界刷格子。
    ME.plxPattern = ME.ctx.createPattern(plx, 'repeat');
    const k = ME.C / 48;
    if (k !== 1 && ME.plxPattern.setTransform) ME.plxPattern.setTransform(new DOMMatrix([k, 0, 0, k, 0, 0]));
  }
  drawAllCells();
  bindStage();
  setMapMode(ME.mode, true);
  if (S.stage) await applyMapStage();
  // 初始缩放：宽高都尽量放得下（先摆好调色板，再量地图区域的大小）
  const board = $('#board');
  if (!board) return;   // 等进度的时候已经换到别的页面了
  const fit = Math.floor(Math.min((board.clientWidth - 4) / w, (board.clientHeight - 4) / h));
  setZoom(ME.D || Math.max(8, Math.min(48, fit)));
}

// ---------- 画 ----------
const idx = (z, x, y) => (z * ME.h + y) * ME.w + x;
const heightCell = (x, y) => ME.data[idx(HEIGHT_LAYER, x, y)];
const passageCell = (x, y) => ME.data[idx(PASSAGE_LAYER, x, y)];
const heightColor = (level, alpha) => level ? `hsla(${205 - level * 17}, 85%, 55%, ${alpha})` : `rgba(128, 152, 181, ${alpha})`;
const HEIGHT_EDGES = [[8, 0, -1], [6, 1, 0], [2, 0, 1], [4, -1, 0]];
function heightNeighbor(x, y) {
  if (ME.scrollType & 2) x = (x + ME.w) % ME.w;
  if (ME.scrollType & 1) y = (y + ME.h) % ME.h;
  return inMap({ x, y }) ? y * ME.w + x : -1;
}
// 一格的画法和游戏一样（TM.drawSpot = 引擎的 Tilemap._addSpot）：远景在最底下，☆ 图块在最上面，桌子下面一格有桌沿
function drawCell(x, y) {
  const { ctx, C } = ME;
  const dx = x * C, dy = y * C;
  const pattern = ME.showParallax && ME.plxPattern;
  ctx.fillStyle = '#000'; ctx.fillRect(dx, dy, C, C);
  if (pattern) { ctx.fillStyle = pattern; ctx.fillRect(dx, dy, C, C); }
  if (!ME.hasTiles) { if (!pattern) { ctx.fillStyle = '#10151c'; ctx.fillRect(dx + 1, dy + 1, C - 2, C - 2); } return; }
  if (ME.visibleLayers) TM.drawSpot(ctx, ME.sheets, ME.flags, ME.data, ME.w, ME.h, x, y, dx, dy, C, ME.visibleLayers, ME.walkLayer);
  if (ME.showParallax && ME.fgImgs?.length && (!ME.hasTiles || (ME.visibleLayers & (1 << 3)))) {
    ctx.save();
    if (ME.mode === 'passage') ctx.globalAlpha = 0.55;
    for (const fg of ME.fgImgs) ctx.drawImage(fg, x * 48, y * 48, 48, 48, dx, dy, C, C);
    ctx.restore();
  }
}
function drawOverCell(x, y) {
  const { octx: o, C } = ME;
  const dx = x * C, dy = y * C;
  o.clearRect(dx, dy, C, C);
  if (ME.mode === 'regions') {
    const r = ME.data[idx(5, x, y)];
    if (r) {
      o.fillStyle = regionColor(r); o.fillRect(dx, dy, C, C);
      if (C >= 24) { o.fillStyle = '#fff'; o.font = `600 ${Math.round(C * 0.38)}px sans-serif`; o.textAlign = 'center'; o.textBaseline = 'middle'; o.fillText(String(r), dx + C / 2, dy + C / 2 + 1); }
    }
  }
  if (ME.mode === 'passage') {
    const brush = PASSAGE_BRUSHES[passageCell(x, y)];
    if (brush.fill) {
      o.fillStyle = brush.fill;
      o.fillRect(dx, dy, C, C);
      if (C >= 24) {
        o.fillStyle = brush.color;
        o.font = `700 ${Math.round(C * .38)}px sans-serif`;
        o.textAlign = 'center'; o.textBaseline = 'middle';
        o.fillText(brush.mark, dx + C / 2, dy + C / 2);
      }
    }
  }
  if (ME.mode === 'height') {
    const cell = heightCell(x, y), level = FX.level(cell), stair = FX.direction(cell);
    if (level) { o.fillStyle = heightColor(level, 0.48); o.fillRect(dx, dy, C, C); }
    let arrowOk = false;
    for (const [d, ax, ay] of HEIGHT_EDGES) {
      const neighborIdx = heightNeighbor(x + ax, y + ay);
      if (neighborIdx < 0) continue;
      const neighbor = ME.data[HEIGHT_LAYER * ME.w * ME.h + neighborIdx];
      if (d === stair) arrowOk = FX.level(neighbor) > level && FX.edgePassable(cell, neighbor, d);
      if (FX.level(neighbor) > level && !FX.edgePassable(cell, neighbor, d)) {
        o.fillStyle = 'rgba(8, 13, 20, .82)';
        const edge = Math.max(2, Math.floor(C / 12));
        o.fillRect(dx + (ax > 0 ? C - edge : 0), dy + (ay > 0 ? C - edge : 0), ax ? edge : C, ay ? edge : C);
      }
    }
    if ((level || stair) && C >= 14) {
      o.fillStyle = stair && !arrowOk ? '#ffb4a9' : '#fff';
      o.font = `700 ${Math.round(C * .42)}px sans-serif`; o.textAlign = 'center'; o.textBaseline = 'middle';
      o.fillText(`${level}${stair ? STAIRS.find(s => s[0] === stair)[1] : ''}`, dx + C / 2, dy + C / 2 + 1);
    }
  }
  if (ME.grid || ME.mode === 'regions' || ME.mode === 'passage' || ME.mode === 'height' || !ME.hasTiles) { o.strokeStyle = 'rgba(255,255,255,.12)'; o.lineWidth = 1; o.strokeRect(dx + 0.5, dy + 0.5, C - 1, C - 1); }
}
function drawAllCells() { for (let y = 0; y < ME.h; y++) for (let x = 0; x < ME.w; x++) drawCell(x, y); drawOverlay(); }
function drawOverlay(lightDraft) {
  ME.octx.clearRect(0, 0, ME.w * ME.C, ME.h * ME.C);
  if (ME.mode === 'lights') {
    if (ME.grid || !ME.hasTiles) {
      const { octx: ctx, C, w, h } = ME;
      ctx.beginPath();
      for (let x = 0; x <= w; x++) { ctx.moveTo(x * C + .5, 0); ctx.lineTo(x * C + .5, h * C); }
      for (let y = 0; y <= h; y++) { ctx.moveTo(0, y * C + .5); ctx.lineTo(w * C, y * C + .5); }
      ctx.strokeStyle = 'rgba(255,255,255,.12)'; ctx.lineWidth = 1; ctx.stroke();
    }
    drawMapLights(lightDraft);
    return;
  }
  for (let y = 0; y < ME.h; y++) for (let x = 0; x < ME.w; x++) drawOverCell(x, y);
}
function drawMapLights(draft) {
  const { octx: ctx, C } = ME;
  const lights = ME.lights.filter(light => light.target === 'tile' && (!light.layer || layerVisible(light.layer - 1)));
  const selected = draft || ME.lights.find(light => FX.lightKey(light) === ME.lightSelected);
  if (selected && (!selected.layer || layerVisible(selected.layer - 1))) {
    const start = S.project.start;
    const follow = selected.target === 'player';
    const position = follow ? (start?.map === ME.id && inMap(start) ? start : { x: Math.floor(ME.w / 2), y: Math.floor(ME.h / 2) }) : selected;
    const direction = follow ? ME.lightPreviewDirection : selected.direction;
    FX.lightShape(ctx, (position.x + .5) * C, (position.y + .5) * C, selected.radius * C, selected.mode, direction, selected.angle);
    ctx.fillStyle = `rgba(255,205,100,${selected.enabled ? .08 + .12 * selected.brightness / 100 : .06})`;
    ctx.strokeStyle = '#dfb36b'; ctx.lineWidth = 1;
    ctx.fill(); ctx.stroke();
  }
  for (const light of lights) {
    const x = (light.x + .5) * C, y = (light.y + .5) * C;
    ctx.beginPath(); ctx.arc(x, y, C * .22, 0, Math.PI * 2);
    ctx.fillStyle = light.enabled ? (light.color || '#ffd180') : '#545461';
    ctx.strokeStyle = FX.lightKey(light) === ME.lightSelected ? '#fff' : '#181a22';
    ctx.lineWidth = Math.max(1, C / 24); ctx.fill(); ctx.stroke();
  }
}
function redrawIdx(list) {
  const n = ME.w * ME.h, done = new Set();
  const one = c => { if (done.has(c)) return; done.add(c); const x = c % ME.w, y = Math.floor(c / ME.w); drawCell(x, y); drawOverCell(x, y); };
  for (const i of list) {
    const c = i % n;
    if (i >= PASSAGE_LAYER * n) {
      if (ME.mode === 'passage' && !done.has(c)) { done.add(c); drawOverCell(c % ME.w, Math.floor(c / ME.w)); }
      continue;
    }
    one(c);
    if (c + ME.w < n) one(c + ME.w);
    if (ME.mode !== 'height') continue;
    for (const [, ax, ay] of HEIGHT_EDGES) {
      const neighbor = heightNeighbor(c % ME.w + ax, Math.floor(c / ME.w) + ay);
      if (neighbor >= 0) one(neighbor);
    }
  }
}

function setZoom(D) {
  ME.D = D;
  const st = $('#stage');
  st.style.width = ME.w * D + 'px'; st.style.height = ME.h * D + 'px';
  st.classList.toggle('smooth', D < ME.C);        // 缩小显示时平滑，放大时保持像素
  st.classList.toggle('smoothspr', D < 48);
  $('#board').classList.toggle('short', ME.h * D + 4 < $('#board').clientHeight);
  if ($('#zoomV')) $('#zoomV').textContent = Math.round(D / 48 * 100) + '%';
  layoutEvents();
}
function zoomStep(dir) {
  let i = ZOOMS.findIndex(z => z >= ME.D);
  if (i < 0) i = ZOOMS.length - 1;
  if (dir > 0) i = ZOOMS[i] > ME.D ? i : Math.min(ZOOMS.length - 1, i + 1); else i = Math.max(0, ZOOMS[i] < ME.D ? i : i - 1);
  setZoom(ZOOMS[i]);
}

// ---------- 事件层 ----------
function layoutEvents() {
  const layer = $('#evlayer');
  if (!layer) return;
  const D = ME.D;
  layer.innerHTML = '';
  for (const e of ME.m.events) {
    const b = document.createElement('button');
    b.className = 'evbtn';
    b.dataset.ev = e.id;
    b.style.left = e.x * D + 'px'; b.style.top = e.y * D + 'px';
    b.style.width = b.style.height = Math.max(6, D) + 'px';
    b.style.zIndex = 10 + e.y;
    // 顶栏选了进度：这时不出现的变暗；图像和点开的那一页都换成那时显示的那一页
    const cell = stageCellOf(ME.stageCells, e.id);
    // 嵌在剧情进度里：这一天有专门的剧情页就画那一页（不一定的页后面藏着的也算）
    const special = ME.embed && cell ? stageSpecific(ME.stageCells, e.id) : -1;
    const mark = ME.embed && S.stage && ME.embed.marks ? ME.embed.marks.get(e.id) : null;
    if (cell && mark) cell.p = mark.page; else if (special >= 0) cell.p = special;
    const pg = e.pages[cell ? cell.p : 0] || e.pages[0] || {};
    b.dataset.page = cell ? cell.p : 0;
    if (cell === null) b.classList.add('off'); else if (cell && !cell.s) b.classList.add('maybe');
    // 嵌在剧情进度里：这一段不出现的事件不画（可以切换），有剧情的描边，跟进度无关的淡一点
    if (ME.embed && S.stage && ME.stageCells && ME.stageCells.axis) {
      if (cell === null && !ME.embed.showOff && !mark) continue;
      if (mark) { b.classList.add(mark.cls); b.dataset.page = mark.page; b.title += mark.cls === 'req' ? '\n必要：自动播 / 推进剧情' : '\n支线：自己去找的'; }
      else if (cell === undefined) b.classList.add('bg');
      else if (special >= 0) b.classList.add('story');
      if (ME.embed.selected === e.id) b.classList.add('on');
    }
    const stg = cell === null ? '\n这个进度不出现' : cell ? `\n这个进度显示第 ${cell.p + 1} 页${cell.s ? '' : '（不一定，还要看别的条件）'}` : '';
    const trig = e.pages.some(p => p.trigger === 3) ? 'auto' : e.pages.some(p => p.trigger === 4) ? 'par' : '';
    b.title = `${e.id} ${e.name}\n${pg.first || (e.pages.find(p => p.first) || {}).first || ''}${stg}\n拖动可以换位置`;
    b.setAttribute('aria-label', `事件 ${e.id} ${e.name}`);
    const mkText = pg.mark || '';
    b.innerHTML = `<span class="spr"></span>${trig ? `<span class="mk ${trig}"></span>` : ''}${mkText ? `<span class="evmark">${esc(mkText)}</span>` : ''}<span class="lb">${esc(e.name)}</span>`;
    eventGraphic($('.spr', b), pg.image, D).then(ok => { if (!ok) { b.classList.add('noimg'); if (D >= 14) b.insertAdjacentHTML('afterbegin', `<span class="glyph">${esc((e.name || '?').slice(0, 1))}</span>`); } });
    bindEventDrag(b, e);
    layer.appendChild(b);
  }
}
// 事件图像，和游戏里 Sprite_Character 的摆法一样：原大，水平居中、底边贴着格子底边；
// 人物往上抬 6 像素（名字带 ! 的物件、图块事件不抬）
async function eventGraphic(el, image, D) {
  if (!image) return false;
  const k = D / 48;
  if (image.tileId > 0) {
    if (!ME.hasTiles) return false;
    const c = document.createElement('canvas'); c.width = c.height = 48;
    const x = c.getContext('2d'); x.imageSmoothingEnabled = false;
    if (!TM.drawTile(x, ME.sheets, image.tileId, 0, 0, 48, ME.flags)) return false;
    Object.assign(el.style, { width: D + 'px', height: D + 'px', left: '0px', bottom: '0px' });
    c.style.width = c.style.height = '100%';
    el.appendChild(c);
    return true;
  }
  if (!image.characterName) return false;
  const sheet = await loadSheet(image.characterName);
  if (!sheet) return false;
  const big = /^[!]*\$/.test(image.characterName);
  const pw = sheet.naturalWidth / (big ? 3 : 12), ph = sheet.naturalHeight / (big ? 4 : 8);
  const ci = big ? 0 : image.characterIndex || 0;
  const col = (ci % 4) * 3 + (image.pattern == null ? 1 : image.pattern);
  const row = Math.floor(ci / 4) * 4 + Math.max(0, (image.direction || 2) / 2 - 1);
  const shift = /^[!$]*!/.test(image.characterName) ? 0 : 6;
  Object.assign(el.style, {
    width: pw * k + 'px', height: ph * k + 'px',
    left: (D - pw * k) / 2 + 'px', bottom: shift * k + 'px',
    backgroundImage: `url("${sheet.src}")`,
    backgroundSize: `${sheet.naturalWidth * k}px ${sheet.naturalHeight * k}px`,
    backgroundPosition: `${-col * pw * k}px ${-row * ph * k}px`,
  });
  return true;
}
function cellFromPoint(ev) {
  const r = $('#stage').getBoundingClientRect();
  return { x: Math.floor((ev.clientX - r.left) / ME.D), y: Math.floor((ev.clientY - r.top) / ME.D) };
}
const inMap = p => p.x >= 0 && p.y >= 0 && p.x < ME.w && p.y < ME.h;
const eventAt = p => ME.m.events.find(e => e.x === p.x && e.y === p.y);
function showBox(x, y, w, h, cls) {
  const b = $('#cbox');
  if (x == null) { b.classList.add('hidden'); return; }
  b.className = 'cursorbox ' + (cls || '');
  b.style.left = x * ME.D + 'px'; b.style.top = y * ME.D + 'px';
  b.style.width = w * ME.D + 'px'; b.style.height = h * ME.D + 'px';
}
// 拖事件换位置；不拖就是打开
function bindEventDrag(b, e) {
  if (ME.embed) {
    b.onclick = ev => { ev.preventDefault(); if (ME.embed.onEvent) ME.embed.onEvent(e, Number(b.dataset.page || 0), b); };
    return;
  }
  let start = null, dragging = false;
  b.onpointerdown = ev => { if (ev.button !== 0) return; start = { x: ev.clientX, y: ev.clientY }; dragging = false; b.setPointerCapture(ev.pointerId); };
  b.onpointermove = ev => {
    if (!start) return;
    if (!dragging && Math.hypot(ev.clientX - start.x, ev.clientY - start.y) > 5) { dragging = true; b.classList.add('dragging'); }
    if (dragging) { const p = cellFromPoint(ev); const free = inMap(p) && (!eventAt(p) || eventAt(p) === e); showBox(p.x, p.y, 1, 1, free ? 'drop' : 'erase'); }
  };
  b.onpointerup = async ev => {
    if (!start) return;
    start = null; b.classList.remove('dragging'); showBox(null);
    if (!dragging) { location.hash = `#/event/${ME.id}/${e.id}/${b.dataset.page || 0}`; return; }
    const p = cellFromPoint(ev);
    if (!inMap(p) || (p.x === e.x && p.y === e.y)) return;
    if (eventAt(p)) { toast(`(${p.x}, ${p.y}) 已经有事件了`, true); return; }
    try { await api('event/update', { map: ME.id, ev: e.id, x: p.x, y: p.y }); e.x = p.x; e.y = p.y; layoutEvents(); toast(`已把事件 ${e.id} 挪到 (${p.x}, ${p.y})`); }
    catch (err) { toast(err.message, true); }
  };
  b.onclick = ev => ev.preventDefault();
}

// ---------- 模式 / 工具栏 ----------
function setMapMode(mode, first) {
  if ((mode === 'tiles' && !ME.hasTiles) || (mode === 'passage' && !ME.hasPassage) || (mode === 'lights' && !ME.hasLights)) mode = 'events';
  ME.mode = mode;
  const h = `#/map/${ME.id}` + (mode === 'events' ? '' : '/' + mode);
  if (!ME.embed && location.hash !== h) { history.replaceState(null, '', h); lastHash = location.hash; }
  $$('#mmode button').forEach(b => b.classList.toggle('on', b.dataset.mode === mode));
  const ed = $('#mapedit');
  const showPalette = mode !== 'events';
  const showTileset = mode === 'tiles' || !ME.hasTiles;
  const showSidebar = !ME.embed;
  ed.className = 'mapedit mode-' + mode + (showSidebar ? ' withpal' : '');
  $('#board').className = 'board mode-' + mode + (S.labels ? ' labels' : '') + (ME.hasTiles ? ' tiled' : '');
  if ($('#modeHint')) $('#modeHint').textContent = mode === 'events' ? '点事件打开，拖动换位置，点空格子新建事件'
    : mode === 'tiles' ? (ME.tileset?.tileRules ? '右键查看已有图块，或用「选块设置」点选、框选' : '从右侧选图层和图块，左键画，右键吸取')
    : mode === 'passage' ? '在地图上拖动涂画，右键吸取已有标记'
    : mode === 'lights' ? '点地图放置或选中光源，在右侧调整'
    : mode === 'height' ? '给地面分层，用台阶连接相差一级的格子'
    : '区域编号给插件和遇敌用；左键刷，右键吸取';
  $('#palette').classList.toggle('hidden', !showPalette);
  $('#mapTilesetField')?.classList.toggle('hidden', !showTileset);
  $('#mapSidebar')?.classList.toggle('hidden', !showSidebar);
  if (ME.tool === 'eraser' && mode === 'events') ME.tool = 'pen';
  if (ME.tool === 'tileRules' && mode !== 'tiles') ME.tool = 'pen';
  syncMapLayers();
  drawTools(); drawPalette();
  drawOverlay();
  showBox(null);
  drawEventTable();
  if (ME.D) setZoom(ME.D);
}
function drawTools() {
  const box = $('#tools');
  if (ME.embed) { box.innerHTML = zoomTools() + (ME.embed.tools || ''); bindZoom(); if (ME.embed.onTools) ME.embed.onTools(box); return; }
  if (ME.mode === 'events') { box.innerHTML = zoomTools() + saveTools(); bindTools(); return; }
  const T = [['pen', '铅笔'], ['rect', '矩形'], ['fill', '油漆桶'], ['eraser', '橡皮'], ['pick', '吸管']];
  if (ME.mode === 'tiles' && ME.tileset?.tileRules) T.push(['tileRules', '选块设置']);
  box.innerHTML = `${ME.mode === 'lights' ? '' : `<div class="grp">${T.map(([k, t]) => `<button data-tool="${k}" class="${ME.tool === k ? 'on' : ''}">${t}</button>`).join('')}</div>`}
    ${ME.mode === 'tiles' ? `<span class="lbl" id="mapEditingLayer" aria-live="polite">${mapLayerText()}</span><button id="replaceSame" title="用吸管点要换掉的图块，再在右侧选新图块">替换相同图块</button>` : ''}
    <div class="grp"><button id="undoB" ${ME.undo.length ? '' : 'disabled'}>撤销</button><button id="redoB" ${ME.redo.length ? '' : 'disabled'}>重做</button></div>
    ${zoomTools()}${saveTools()}`;
  $$('[data-tool]', box).forEach(b => b.onclick = () => { ME.tool = b.dataset.tool; drawTools(); });
  if ($('#replaceSame', box)) $('#replaceSame', box).onclick = () => replaceSameTiles().catch(e => toast(e.message, true));
  $('#undoB').onclick = undo; $('#redoB').onclick = redo;
  bindTools();
}
const zoomTools = () => `<span class="lbl">缩放</span><div class="grp"><button id="zOut" aria-label="缩小">−</button><span class="zoomv" id="zoomV" style="padding:5px 4px">${Math.round(ME.D / 48 * 100)}%</span><button id="zIn" aria-label="放大">+</button><button id="z100" title="一格 48 像素，和游戏里一样大">原大</button><button id="zFit">适合</button></div>`;
const saveTools = () => `<span class="sp" style="flex:1"></span><span class="dim" id="dirtyNote" style="font-size:12.5px"></span><button class="quiet small" id="discardB">放弃修改</button><button class="primary small" id="saveB">保存地图</button>`;
function bindZoom() {
  $('#zOut').onclick = () => zoomStep(-1); $('#zIn').onclick = () => zoomStep(1); $('#z100').onclick = () => setZoom(48);
  $('#zFit').onclick = () => { const b = $('#board'); setZoom(Math.max(8, Math.min(96, Math.floor(Math.min((b.clientWidth - 4) / ME.w, (b.clientHeight - 4) / ME.h))))); };
}
function bindTools() {
  bindZoom();
  $('#saveB').onclick = saveTiles;
  $('#discardB').onclick = async () => { if (!await confirmDialog('放弃修改', '把这张地图恢复到上次保存的样子？', '放弃修改')) return; S.dirty = false; render(); };
  updateDirty();
}
const topId = () => (ME.undo.length ? ME.undo[ME.undo.length - 1].id : 0);
function updateDirty() {
  S.dirty = topId() !== ME.savedTop;
  if ($('#saveB')) { $('#saveB').disabled = !S.dirty || ME.saving; $('#discardB').disabled = !S.dirty || ME.saving; }
  if ($('#dirtyNote')) $('#dirtyNote').textContent = S.dirty ? '有未保存的修改' : '';
  if ($('#undoB')) { $('#undoB').disabled = !ME.undo.length; $('#redoB').disabled = !ME.redo.length; }
  if (ME.rulePoint) syncTileRuleSelection();
}

// ---------- 调色板 ----------
const paletteRuleIds = () => [...new Set(ME.sel.ids.flat().filter(id => id > 0))];
function placedTileRules(point) {
  const layers = TILE_LAYERS.map(layer => ({ layer, id: ME.data[idx(layer, point.x, point.y)] }))
    .filter(tile => layerVisible(tile.layer) && tile.id > 0);
  const preferred = ME.ruleLayer ?? ME.layer;
  const tile = layers.find(item => item.layer === preferred) || layers[0];
  return { layers, tile };
}
function syncTileRuleSelection() {
  const button = $('#tileRuleButton');
  if (!button || ME.mode !== 'tiles') return;
  const info = $('#pinfo'), details = $('#placedTileInfo'), layerSelect = $('#placedTileLayer');
  const point = ME.rulePoint;
  details.hidden = !point;
  if (!point) {
    const ids = paletteRuleIds(), first = ME.sel.ids[0][0];
    info.textContent = first == null ? '选择要绘制的图块' : ME.sel.w * ME.sel.h === 1
      ? '已选 ' + tileLabel(first) : `已选 ${ME.sel.w} × ${ME.sel.h} 格`;
    button.disabled = !ids.length || !ME.tileset.tileRules;
    button.textContent = ids.length > 1 ? `图块属性（${ids.length}）` : '图块属性';
    return;
  }
  const { layers, tile } = placedTileRules(point);
  info.textContent = `地图格（${point.x}, ${point.y}）`;
  button.disabled = !tile || !ME.tileset.tileRules;
  button.textContent = '图块属性';
  layerSelect.hidden = layers.length < 2;
  const options = layers.map(({ layer, id }) => `<option value="${layer}">${esc(meLayerShort(layer) + ' · ' + tileLabel(id))}</option>`).join('');
  if (layerSelect.innerHTML !== options) layerSelect.innerHTML = options;
  if (tile) layerSelect.value = tile.layer;
  $('#placedTileName').textContent = layers.length === 1 ? meLayerShort(tile.layer) + ' · ' + tileLabel(tile.id) : '';
  const rule = tile && FX.tileRule(ME.tileset.tileRules, tile.id);
  const passage = passageCell(point.x, point.y);
  const attributes = tile && [tileWalkLabel(ME.flags[tile.id] || 0), rule?.blockLight ? '挡光' : '透光'];
  if (tile && rule?.interaction) attributes.push('有交互模板');
  if (tile && passage) attributes.push('本格通行标记 ' + PASSAGE_BRUSHES[passage].label);
  $('#placedTileSummary').textContent = tile ? attributes.join(' · ') : '可见图层里没有图块';
}
function drawPalette() {
  const pal = $('#palette');
  if (ME.mode === 'events') { pal.innerHTML = ''; return; }
  if (ME.mode === 'lights') { drawLightPalette(pal); return; }
  if (ME.mode === 'passage') {
    const brushes = [FX.PASSAGE.OPEN, FX.PASSAGE.BLOCKED, FX.PASSAGE.DEFAULT];
    pal.innerHTML = `<div class="passage-palette">
      <div class="passage-brushes">${brushes.map(v => {
        const { mark, label, color } = PASSAGE_BRUSHES[v];
        return `<button type="button" data-passage="${v}" aria-pressed="${ME.passage === v}"><span aria-hidden="true" style="color:${color}">${mark}</span> ${label}</button>`;
      }).join('')}</div>
      <div class="dim">空白格按图块原有规则通行。橡皮可擦除标记。</div>
    </div>`;
    $$('[data-passage]', pal).forEach(b => b.onclick = () => selectPassage(Number(b.dataset.passage)));
    return;
  }
  if (ME.mode === 'height') {
    pal.innerHTML = `<div class="height-palette">
      <div class="lbl">高度</div>
      <div class="height-levels">${Array.from({ length: FX.MAX_LEVEL + 1 }, (_, n) => `<button type="button" data-height="${n}" aria-pressed="${ME.heightBrush === 'level' && ME.heightValue === n}" style="--height-color:${heightColor(n, .62)}">${n === 0 ? '0 地面' : n}</button>`).join('')}</div>
      <div class="lbl">台阶朝向</div>
      <div class="height-stairs">${STAIRS.map(([d, arrow]) => `<button type="button" data-stair="${d}" aria-pressed="${ME.heightBrush === 'stair' && ME.stair === d}" aria-label="${d ? STAIR_LABELS[d] + '上楼' : '清除台阶'}">${arrow}</button>`).join('')}</div>
      <div class="dim">在低处画箭头，指向高一级的格子。两端都要允许通行。</div>
    </div>`;
    $$('[data-height], [data-stair]', pal).forEach(b => b.onclick = () => {
      if (b.dataset.height !== undefined) { ME.heightBrush = 'level'; ME.heightValue = Number(b.dataset.height); }
      else { ME.heightBrush = 'stair'; ME.stair = Number(b.dataset.stair); }
      if (ME.tool === 'eraser' || ME.tool === 'pick') { ME.tool = 'pen'; drawTools(); }
      drawPalette();
    });
    return;
  }
  const P = 48;
  if (ME.mode === 'regions') {
    pal.innerHTML = `<div class="pscroll"><div class="pwrap"><canvas id="pcv"></canvas><div class="psel" id="psel"></div></div></div><div class="pinfo" id="pinfo"></div>`;
    const cv = $('#pcv'); cv.width = 8 * P; cv.height = 32 * P;
    const c = cv.getContext('2d');
    for (let r = 0; r < 256; r++) {
      const x = (r % 8) * P, y = Math.floor(r / 8) * P;
      c.fillStyle = r ? regionColor(r) : '#151a22'; c.fillRect(x + 2, y + 2, P - 4, P - 4);
      c.fillStyle = r ? '#fff' : '#6b7587'; c.font = '600 17px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(r ? String(r) : '无', x + P / 2, y + P / 2 + 1);
    }
    const mark = () => { const s = $('#psel'); s.style.left = (ME.region % 8) / 8 * 100 + '%'; s.style.top = Math.floor(ME.region / 8) / 32 * 100 + '%'; s.style.width = 100 / 8 + '%'; s.style.height = 100 / 32 + '%'; $('#pinfo').textContent = ME.region ? `区域 ${ME.region}` : '无区域（等于橡皮）'; };
    cv.onpointerdown = ev => { const r = cv.getBoundingClientRect(); const col = Math.floor((ev.clientX - r.left) / (r.width / 8)), row = Math.floor((ev.clientY - r.top) / (r.height / 32)); ME.region = Math.max(0, Math.min(255, row * 8 + col)); if (ME.tool === 'eraser' || ME.tool === 'pick') { ME.tool = 'pen'; drawTools(); } mark(); };
    mark();
    return;
  }
  const tabs = TM.paletteTabs(ME.tileset ? ME.tileset.names.map((n, i) => (ME.sheets[i] ? n : '')) : []);
  if (!tabs.length) { pal.innerHTML = '<div class="pempty">这个图块集没有可用的图片</div>'; return; }
  if (!ME.tab || !tabs.some(t => t.key === ME.tab)) ME.tab = tabs[0].key;
  const tab = tabs.find(t => t.key === ME.tab);
  const rows = Math.ceil(tab.cells.length / 8);
  pal.innerHTML = `<div class="tile-rule-selection">
      <div class="pinfo tile-rule-footer"><span id="pinfo"></span><button type="button" class="small" id="tileRuleButton">图块属性</button></div>
      <div class="placed-tile-info" id="placedTileInfo" hidden>
        <select id="placedTileLayer" aria-label="查看图层" hidden></select>
        <div id="placedTileName"></div><div id="placedTileSummary" class="dim" aria-live="polite"></div>
      </div>
    </div><div class="ptabs">${tabs.map(t => `<button data-tab="${t.key}" class="${t.key === ME.tab ? 'on' : ''}">${t.key}</button>`).join('')}</div>
    <div class="pscroll"><div class="pwrap"><canvas id="pcv"></canvas><div class="psel hidden" id="psel"></div></div></div>`;
  $$('[data-tab]', pal).forEach(b => b.onclick = () => { ME.tab = b.dataset.tab; drawPalette(); });
  const cv = $('#pcv'); cv.width = 8 * P; cv.height = rows * P;
  const c = cv.getContext('2d'); c.imageSmoothingEnabled = false;
  tab.cells.forEach((id, k) => {
    const x = (k % 8) * P, y = Math.floor(k / 8) * P;
    if (id === 0) { c.strokeStyle = '#5a6475'; c.lineWidth = 2; c.beginPath(); c.moveTo(x + 12, y + 12); c.lineTo(x + P - 12, y + P - 12); c.moveTo(x + P - 12, y + 12); c.lineTo(x + 12, y + P - 12); c.stroke(); return; }
    TM.drawTile(c, ME.sheets, TM.previewId(id), x, y, P, ME.flags);
  });
  // 选中框：如果当前选的就在这一页，标出来
  const ruleButton = $('#tileRuleButton', pal);
  ruleButton.title = ME.tileset.tileRules ? '查看和编辑所选素材的属性' : '重启 rpgStudio 后可查看图块属性';
  $('#placedTileLayer', pal).onchange = e => { ME.ruleLayer = Number(e.target.value); syncTileRuleSelection(); };
  const mark = () => {
    const s = $('#psel'), r = ME.selRect;
    if (!r || r.tab !== ME.tab) { s.classList.add('hidden'); } else {
      s.classList.remove('hidden');
      s.style.left = r.c / 8 * 100 + '%'; s.style.top = r.r / rows * 100 + '%';
      s.style.width = r.w / 8 * 100 + '%'; s.style.height = r.h / rows * 100 + '%';
    }
    syncTileRuleSelection();
  };
  ruleButton.onclick = () => {
    const point = ME.rulePoint;
    if (point) openPlacedTileRules(point);
    else editMapTileRules(ME, paletteRuleIds()).catch(e => toast(e.message, true));
  };
  let a = null;
  const cellOf = ev => { const r = cv.getBoundingClientRect(); return { c: Math.max(0, Math.min(7, Math.floor((ev.clientX - r.left) / (r.width / 8)))), r: Math.max(0, Math.min(rows - 1, Math.floor((ev.clientY - r.top) / (r.height / rows)))) }; };
  const setSel = (p, q) => {
    const c0 = Math.min(p.c, q.c), r0 = Math.min(p.r, q.r), w = Math.abs(p.c - q.c) + 1, h = Math.abs(p.r - q.r) + 1;
    const ids = [];
    for (let y = 0; y < h; y++) { const row = []; for (let x = 0; x < w; x++) row.push(tab.cells[(r0 + y) * 8 + c0 + x] || 0); ids.push(row); }
    ME.rulePoint = null;
    ME.ruleLayer = null;
    ME.sel = { w, h, ids }; ME.selRect = { tab: ME.tab, c: c0, r: r0, w, h };
    mark();
  };
  cv.onpointerdown = ev => { if (ev.button !== 0) return; a = cellOf(ev); cv.setPointerCapture(ev.pointerId); setSel(a, a); if (ME.tool === 'eraser' || ME.tool === 'pick') { ME.tool = 'pen'; drawTools(); } };
  cv.oncontextmenu = ev => {
    ev.preventDefault();
    const point = cellOf(ev), rect = ME.selRect;
    if (ME.rulePoint || !rect || rect.tab !== ME.tab || point.c < rect.c || point.c >= rect.c + rect.w || point.r < rect.r || point.r >= rect.r + rect.h) setSel(point, point);
    ruleButton.click();
  };
  cv.onpointermove = ev => { if (a) setSel(a, cellOf(ev)); };
  cv.onpointerup = () => { a = null; };
  mark();
}
// 吸管选中的图块：在调色板里找到它所在的位置
function selectTile(id) {
  const base = TM.isAuto(id) ? TM.kindBase(TM.kindOf(id)) : id;
  ME.sel = { w: 1, h: 1, ids: [[base]] };
  ME.selRect = null;
  const tabs = TM.paletteTabs(ME.tileset ? ME.tileset.names.map((n, i) => (ME.sheets[i] ? n : '')) : []);
  for (const t of tabs) { const k = t.cells.indexOf(base); if (k >= 0) { ME.tab = t.key; ME.selRect = { tab: t.key, c: k % 8, r: Math.floor(k / 8), w: 1, h: 1 }; break; } }
  drawPalette();
}

function selectPassage(value) {
  ME.passage = value;
  if (ME.tool === 'eraser' || ME.tool === 'pick') { ME.tool = 'pen'; drawTools(); }
  drawPalette();
}

function selectMapLight(target, point = {}) {
  const light = FX.normalizeLight(target === 'player'
    ? { target, mode: 'flashlight', radius: 6 }
    : { target, ...point, mode: 'circle', radius: 4, direction: 6 });
  ME.lightSelected = FX.lightKey(light);
  if (ME.lights.some(item => FX.lightKey(item) === ME.lightSelected)) {
    drawPalette(); drawOverlay();
  } else editMapLights([...ME.lights, light]);
}
function editMapLights(lights, refresh = true) {
  const before = ME.lights;
  ME.lights = lights;
  commit([], { before, after: lights, beforeDaylight: ME.daylight, afterDaylight: ME.daylight });
  if (refresh) drawPalette();
  drawOverlay();
}
function editMapDaylight(daylight) {
  const beforeDaylight = ME.daylight;
  if (beforeDaylight === daylight) return;
  ME.daylight = daylight;
  commit([], { before: ME.lights, after: ME.lights, beforeDaylight, afterDaylight: daylight });
  drawPalette();
  drawOverlay();
}
const mapLightLabel = light => light.target === 'player' ? '主角光源' : `地图光源（${light.x}, ${light.y}）`;
function drawLightPalette(pal) {
  const selected = ME.lights.find(light => FX.lightKey(light) === ME.lightSelected);
  const hasPlayer = ME.lights.some(light => light.target === 'player');
  const followsPlayer = selected?.target === 'player';
  const direction = followsPlayer ? ME.lightPreviewDirection : selected?.direction;
  pal.innerHTML = `<div class="light-palette">
    <div class="light-settings" style="margin-bottom:8px">
      <label for="mapDaylight">随时间改变灯光</label>
      <select id="mapDaylight">${FX.DAYLIGHT_MODES.map(m => `<option value="${m}" ${ME.daylight === m ? 'selected' : ''}>${DAYLIGHT_LABELS[m]}</option>`).join('')}</select>
    </div>
    ${hasPlayer ? '' : '<button type="button" id="addPlayerLight">＋ 主角光源</button>'}
    ${ME.lights.length ? `<div class="light-list">${ME.lights.map(light => `<button type="button" data-map-light="${FX.lightKey(light)}" aria-pressed="${selected === light}">${mapLightLabel(light)}</button>`).join('')}</div>` : ''}
    ${selected ? `<div class="light-settings">
      <label for="lightMode">光束</label><select id="lightMode">${FX.LIGHT_MODES.map(mode => `<option value="${mode}" ${selected.mode === mode ? 'selected' : ''}>${LIGHT_LABELS[mode]}</option>`).join('')}</select>
      <label for="lightRadius">照射距离（格）</label><input id="lightRadius" type="number" min="${ME.lightRanges ? .5 : 1}" max="${ME.lightRanges ? FX.LIGHT_MAX_RADIUS : 16}" step="${ME.lightRanges ? .5 : 1}" value="${selected.radius}">
      ${selected.mode === 'flashlight' || selected.mode === 'window' ? `
        ${ME.lightRanges ? `<label for="lightAngle">${selected.mode === 'window' ? '窗格宽幅（°）' : '光束张角（°）'}</label><input id="lightAngle" type="number" min="1" max="360" step="1" value="${selected.angle ?? FX.LIGHT_DEFAULT_ANGLE}">`
          : '<div class="dim light-check">重启 rpgStudio 后可调整光束张角。</div>'}
        <label for="lightDirection">${followsPlayer ? '预览朝向' : selected.mode === 'window' ? '透光射入方向' : '朝向'}</label><select id="lightDirection">${[8, 6, 2, 4].map(d => `<option value="${d}" ${direction === d ? 'selected' : ''}>${STAIR_LABELS[d]}</option>`).join('')}</select>` : ''}
      <label for="lightBrightness">亮度（%）</label><input id="lightBrightness" type="number" min="1" max="100" step="1" value="${selected.brightness}">
      <label for="lightRole">光源用途</label><select id="lightRole">${(FX.LIGHT_ROLES || ['general', 'indoor', 'emergency']).map(r => `<option value="${r}" ${(selected.role || 'general') === r ? 'selected' : ''}>${LIGHT_ROLE_LABELS[r] || r}</option>`).join('')}</select>
      <label for="lightSchedule">亮灯时段</label><select id="lightSchedule">${FX.LIGHT_SCHEDULES.map(s => `<option value="${s}" ${(selected.schedule || 'always') === s ? 'selected' : ''}>${LIGHT_SCHEDULE_LABELS[s]}</option>`).join('')}</select>
      <label for="lightColor">灯光颜色</label><div style="display:flex;gap:6px;align-items:center"><input id="lightColor" type="color" value="${selected.color || '#ffffff'}" style="height:28px;padding:2px"><button type="button" class="quiet small" id="resetLightColor">白光</button></div>
      ${selected.target === 'tile' ? `
        <label for="lightLayer">所属图层</label><select id="lightLayer">${[0, 1, 2, 3, 4].map(n => `<option value="${n}" ${selected.layer === n ? 'selected' : ''}>${n ? esc(FX.layerLabel(n, ME.layerNames)) : '独立显示'}</option>`).join('')}</select>
        <label class="light-check"><input id="lightInteract" type="checkbox" ${selected.interact ? 'checked' : ''}> 靠近后按确定键切换</label>` : ''}
      <label class="light-check"><input id="lightEnabled" type="checkbox" ${selected.enabled ? 'checked' : ''}> ${selected.role === 'indoor' ? '默认开灯（受世界时间设置影响）' : '进图默认亮起'}</label>
      <button type="button" class="quiet small light-check" id="removeMapLight">移除光源</button>
    </div>` : ''}
    <button type="button" class="small" id="mapWorldClock">世界时间与昼夜设置</button>
    <div class="dim">用 <code>#光源 室内 开</code> 或 <code>#光源 室内 关</code> 控制室内灯。停电时段由世界时间决定。</div>
  </div>`;
  const dlSel = $('#mapDaylight', pal);
  $('#mapWorldClock', pal).onclick = () => worldClockDialog().catch(e => toast(e.message, true));
  if (dlSel) dlSel.onchange = () => editMapDaylight(dlSel.value);
  const add = $('#addPlayerLight', pal);
  if (add) add.onclick = () => selectMapLight('player');
  $$('[data-map-light]', pal).forEach(button => button.onclick = () => {
    ME.lightSelected = button.dataset.mapLight;
    drawPalette(); drawOverlay();
  });
  if (!selected) return;
  const id = FX.lightKey(selected);
  const change = (control, key, read) => {
    const input = $(control, pal);
    if (!input) return;
    const currentLight = () => ME.lights.find(light => FX.lightKey(light) === id);
    if (key === 'radius' || key === 'angle') {
      input.oninput = () => drawOverlay(input.value && input.checkValidity() ? { ...currentLight(), [key]: read(input) } : undefined);
    }
    input.onchange = () => {
      const current = currentLight();
      const previous = key === 'angle' ? (current.angle ?? FX.LIGHT_DEFAULT_ANGLE) : key === 'schedule' ? (current.schedule || 'always') : key === 'role' ? (current.role || 'general') : key === 'color' ? (current.color || '#ffffff') : current[key];
      if (input.type === 'number' && (!input.value || !input.checkValidity())) {
        input.reportValidity(); input.value = previous; drawOverlay(); return;
      }
      const value = read(input);
      if (value !== previous) editMapLights(ME.lights.map(item => item === current ? FX.normalizeLight({ ...item, [key]: value }) : item), key === 'mode' || key === 'role');
    };
  };
  change('#lightMode', 'mode', input => input.value);
  change('#lightRadius', 'radius', input => input.valueAsNumber);
  change('#lightAngle', 'angle', input => input.valueAsNumber);
  change('#lightBrightness', 'brightness', input => input.valueAsNumber);
  change('#lightRole', 'role', input => input.value);
  change('#lightSchedule', 'schedule', input => input.value);
  change('#lightColor', 'color', input => input.value.toLowerCase());
  const resetColor = $('#resetLightColor', pal);
  if (resetColor) resetColor.onclick = () => editMapLights(ME.lights.map(item => FX.lightKey(item) === id ? FX.normalizeLight({ ...item, color: '' }) : item));
  const previewDirection = followsPlayer && $('#lightDirection', pal);
  if (previewDirection) previewDirection.onchange = () => { ME.lightPreviewDirection = Number(previewDirection.value); drawOverlay(); };
  else change('#lightDirection', 'direction', input => Number(input.value));
  change('#lightLayer', 'layer', input => Number(input.value));
  change('#lightEnabled', 'enabled', input => input.checked);
  change('#lightInteract', 'interact', input => input.checked);
  $('#removeMapLight', pal).onclick = () => editMapLights(ME.lights.filter(light => FX.lightKey(light) !== id));
}

// ---------- 画图块 / 区域 / 通行 / 高低差 ----------
function commit(changes, lighting) {
  if (!changes.length && !lighting) return;
  ME.undo.push({ id: ++ME.seq, ch: changes, lighting });
  if (ME.undo.length > 300) ME.undo.shift();
  ME.redo = [];
  updateDirty();
}
// 在 (x, y) 盖一个「章」：选中的图块块（橡皮 = 空），返回改动
function stampAt(x, y, out, cells, pattern) {
  const sel = ME.sel;
  if (ME.mode === 'regions' || ME.mode === 'height' || ME.mode === 'passage') {
    if (!inMap({ x, y })) return;
    const layer = ME.mode === 'regions' ? 5 : ME.mode === 'passage' ? PASSAGE_LAYER : HEIGHT_LAYER;
    const i = idx(layer, x, y), old = ME.data[i];
    let v = 0;
    if (ME.tool !== 'eraser') {
      if (ME.mode === 'regions') v = ME.region;
      else if (ME.mode === 'passage') v = ME.passage;
      else if (ME.heightBrush === 'level') v = FX.cell(ME.heightValue, FX.direction(old));
      else v = FX.cell(FX.level(old), ME.stair);
    }
    if (old !== v) { out.push([i, old, v]); ME.data[i] = v; cells.push([x, y]); }
    return;
  }
  const w = pattern ? 1 : sel.w, h = pattern ? 1 : sel.h;
  for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) {
    const cx = x + dx, cy = y + dy;
    if (!inMap({ x: cx, y: cy })) continue;
    const id = ME.tool === 'eraser' ? 0 : pattern ? pattern(cx, cy) : sel.ids[dy][dx];
    const ch = TM.place(ME.data, ME.w, ME.h, cx, cy, id, ME.layer);
    if (ch.length) { out.push(...ch); cells.push([cx, cy]); }
  }
}
function finishStamp(out, cells) {
  if (ME.mode === 'tiles' && cells.length) {
    const layers = ME.layer < 0 ? undefined : [ME.layer];
    out.push(...TM.refreshAuto(ME.data, ME.w, ME.h, cells, layers));
  }
  redrawIdx(out.map(c => c[0]));
}
// 油漆桶：和起点「一样」的相连格子（四个方向）
function floodCells(x0, y0) {
  const key = (x, y) => {
    if (ME.mode === 'regions') return ME.data[idx(5, x, y)];
    if (ME.mode === 'passage') return passageCell(x, y);
    if (ME.mode === 'height') return ME.heightBrush === 'level' ? FX.level(heightCell(x, y)) : FX.direction(heightCell(x, y));
    const k = v => (TM.isAuto(v) ? 'k' + TM.kindOf(v) : String(v));
    if (ME.layer >= 0) return k(ME.data[idx(ME.layer, x, y)]);
    const first = ME.sel.ids[0][0];
    if (ME.tool !== 'eraser' && TM.isATile(first)) return k(ME.data[idx(0, x, y)]);
    return k(ME.data[idx(0, x, y)]) + '|' + ME.data[idx(2, x, y)] + '|' + ME.data[idx(3, x, y)];
  };
  const want = key(x0, y0), seen = new Uint8Array(ME.w * ME.h), out = [], q = [[x0, y0]];
  seen[y0 * ME.w + x0] = 1;
  while (q.length && out.length < 65536) {
    const [x, y] = q.pop();
    out.push([x, y]);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= ME.w || ny >= ME.h || seen[ny * ME.w + nx]) continue;
      seen[ny * ME.w + nx] = 1;
      if (key(nx, ny) === want) q.push([nx, ny]);
    }
  }
  return out;
}
function pickAt(p) {
  if (ME.mode === 'regions') { ME.region = ME.data[idx(5, p.x, p.y)]; drawPalette(); toast(ME.region ? '已吸取区域 ' + ME.region : '这一格没有区域'); return; }
  if (ME.mode === 'passage') { selectPassage(passageCell(p.x, p.y)); return; }
  if (ME.mode === 'height') {
    const cell = heightCell(p.x, p.y);
    ME.heightValue = FX.level(cell); ME.stair = FX.direction(cell);
    if (ME.tool === 'pick' || ME.tool === 'eraser') { ME.tool = 'pen'; drawTools(); }
    drawPalette();
    return;
  }
  const id = mapTileSelection(p.x, p.y);
  ME.rulePoint = p;
  ME.ruleLayer = null;
  ME.replaceFrom = id;
  selectTile(id);
  if (ME.tool === 'pick' || ME.tool === 'eraser') { ME.tool = 'pen'; drawTools(); }
}
const mapTileSelection = (x, y) => ME.layer >= 0 ? ME.data[idx(ME.layer, x, y)] : TM.topTile(ME.data, ME.w, ME.h, x, y);
function openPlacedTileRules(point) {
  const { tile } = placedTileRules(point);
  if (!tile) { toast('这一格的可见图层里没有图块'); return; }
  editMapTileRules(ME, [FX.tileRuleId(tile.id)], { ...point, layer: tile.layer }).catch(e => toast(e.message, true));
}
function bindStage() {
  const hit = $('#hit');
  let drag = null;
  hit.oncontextmenu = ev => ev.preventDefault();
  hit.onpointerdown = ev => {
    const p = cellFromPoint(ev);
    if (!inMap(p)) return;
    if (ev.button === 1) {   // 中键拖动画面
      const b = $('#board'); drag = { pan: true, x: ev.clientX, y: ev.clientY, sl: b.scrollLeft, st: b.scrollTop };
      hit.setPointerCapture(ev.pointerId); ev.preventDefault(); return;
    }
    if (ME.mode === 'events') {
      if (ev.button !== 0 || eventAt(p)) return;
      if (ME.embed) { if (ME.embed.onEmpty) ME.embed.onEmpty(p); } else newEventPopover(p);
      return;
    }
    if (ME.mode === 'lights') {
      if (ev.button === 0) selectMapLight('tile', p);
      return;
    }
    if (ME.mode === 'tiles' && !ME.visibleLayers) {
      toast('请先显示要编辑的图层', true);
      return;
    }
    if (ev.button === 2 || ME.tool === 'pick') { pickAt(p); return; }
    if (ev.button !== 0) return;
    if (ME.mode === 'tiles' && ME.tool === 'tileRules') {
      drag = { rect: true, rules: true, a: p, b: p };
      hit.setPointerCapture(ev.pointerId); showRectBox(drag);
      return;
    }
    if (ME.mode === 'tiles' && ME.tool !== 'eraser' && ME.sel.ids[0][0] == null) {
      toast('请先选一个图块', true);
      return;
    }
    hit.setPointerCapture(ev.pointerId);
    if (ME.tool === 'fill') {
      const out = [], cells = [];
      const sel = ME.sel;
      const pattern = (x, y) => sel.ids[((y - p.y) % sel.h + sel.h) % sel.h][((x - p.x) % sel.w + sel.w) % sel.w];
      for (const [x, y] of floodCells(p.x, p.y)) stampAt(x, y, out, cells, pattern);
      finishStamp(out, cells); commit(out);
      return;
    }
    if (ME.tool === 'rect') { drag = { rect: true, a: p, b: p }; showRectBox(drag); return; }
    drag = { pen: true, out: [], last: null };
    penTo(drag, p);
  };
  hit.onpointermove = ev => {
    const p = cellFromPoint(ev);
    if (drag && drag.pan) { const b = $('#board'); b.scrollLeft = drag.sl - (ev.clientX - drag.x); b.scrollTop = drag.st - (ev.clientY - drag.y); return; }
    status(p);
    if (!inMap(p)) { if (!drag) showBox(null); return; }
    if (drag && drag.rect) { drag.b = p; showRectBox(drag); return; }
    if (drag && drag.pen) { penTo(drag, p); return; }
    if (ME.mode === 'events') { showBox(eventAt(p) ? null : p.x, p.y, 1, 1, 'drop'); return; }
    const one = ME.mode !== 'tiles' || ['fill', 'pick', 'tileRules'].includes(ME.tool);
    showBox(p.x, p.y, one ? 1 : ME.sel.w, one ? 1 : ME.sel.h, ME.tool === 'eraser' && ME.mode !== 'lights' ? 'erase' : '');
  };
  hit.onpointerup = ev => {
    if (!drag) return;
    const d = drag; drag = null;
    if (d.pen) { commit(d.out); return; }
    if (d.rect) {
      const x0 = Math.min(d.a.x, d.b.x), y0 = Math.min(d.a.y, d.b.y), x1 = Math.max(d.a.x, d.b.x), y1 = Math.max(d.a.y, d.b.y);
      if (d.rules) {
        showBox(null);
        if (x0 === x1 && y0 === y1) {
          ME.rulePoint = d.a;
          ME.ruleLayer = null;
          syncTileRuleSelection();
          openPlacedTileRules(d.a);
          return;
        }
        const ids = new Set();
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
          const id = mapTileSelection(x, y);
          if (id > 0) ids.add(FX.tileRuleId(id));
        }
        if (ids.size) editMapTileRules(ME, [...ids]).catch(e => toast(e.message, true));
        else toast('所选区域在当前图层没有图块');
        return;
      }
      const out = [], cells = [], sel = ME.sel;
      const pattern = (x, y) => sel.ids[(y - y0) % sel.h][(x - x0) % sel.w];
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) stampAt(x, y, out, cells, pattern);
      finishStamp(out, cells); commit(out);
      showBox(null);
    }
  };
  hit.onlostpointercapture = () => {
    if (drag && drag.pen) commit(drag.out);
    drag = null;
    showBox(null);
  };
  hit.onpointerleave = () => { if (!drag) showBox(null); };
  $('#board').onwheel = ev => { if (!(ev.ctrlKey || ev.metaKey)) return; ev.preventDefault(); zoomStep(ev.deltaY < 0 ? 1 : -1); };
}
function penTo(d, p) {
  if (d.last && d.last.x === p.x && d.last.y === p.y) return;
  // 鼠标移得快时把中间的格子补上
  const pts = [];
  if (d.last) { const n = Math.max(Math.abs(p.x - d.last.x), Math.abs(p.y - d.last.y)); for (let k = 1; k <= n; k++) pts.push({ x: Math.round(d.last.x + (p.x - d.last.x) * k / n), y: Math.round(d.last.y + (p.y - d.last.y) * k / n) }); }
  else pts.push(p);
  const out = [], cells = [];
  for (const q of pts) stampAt(q.x, q.y, out, cells);
  finishStamp(out, cells);
  d.out.push(...out);
  d.last = p;
}
function showRectBox(d) { showBox(Math.min(d.a.x, d.b.x), Math.min(d.a.y, d.b.y), Math.abs(d.a.x - d.b.x) + 1, Math.abs(d.a.y - d.b.y) + 1, ME.tool === 'eraser' ? 'erase' : ''); }
function status(p) {
  const s = $('#status');
  if (!s) return;
  if (!inMap(p)) { s.innerHTML = ''; return; }
  const e = eventAt(p);
  const layers = [0, 1, 2, 3].map(z => ME.data[idx(z, p.x, p.y)]);
  s.innerHTML = `<span><b class="num">(${p.x}, ${p.y})</b></span>` +
    (ME.mode === 'tiles' ? layers.map((v, z) => v ? `<span>第 ${z + 1} 层：${esc(tileLabel(v))}</span>` : '').join('') : '') +
    (ME.mode === 'height' ? `<span>高度 ${FX.level(heightCell(p.x, p.y))}</span><span>台阶 ${STAIR_LABELS[FX.direction(heightCell(p.x, p.y))]}</span>` : '') +
    (ME.mode === 'passage' ? `<span>通行：${PASSAGE_BRUSHES[passageCell(p.x, p.y)].label}</span>` : '') +
    `<span>区域 ${ME.data[idx(5, p.x, p.y)] || '无'}</span>` + (e ? `<span>事件 ${e.id}「${esc(e.name)}」</span>` : '');
}
function undo() {
  const u = ME.undo.pop(); if (!u) return;
  for (let k = u.ch.length - 1; k >= 0; k--) ME.data[u.ch[k][0]] = u.ch[k][1];
  if (u.lighting) {
    ME.lights = u.lighting.before;
    if (u.lighting.beforeDaylight != null) ME.daylight = u.lighting.beforeDaylight;
  }
  ME.redo.push(u); redrawIdx(u.ch.map(c => c[0]));
  if (ME.mode === 'lights') { drawPalette(); drawOverlay(); }
  updateDirty();
}
function redo() {
  const u = ME.redo.pop(); if (!u) return;
  for (const c of u.ch) ME.data[c[0]] = c[2];
  if (u.lighting) {
    ME.lights = u.lighting.after;
    if (u.lighting.afterDaylight != null) ME.daylight = u.lighting.afterDaylight;
  }
  ME.undo.push(u); redrawIdx(u.ch.map(c => c[0]));
  if (ME.mode === 'lights') { drawPalette(); drawOverlay(); }
  updateDirty();
}
async function saveTiles() {
  const editor = ME;
  if (!S.dirty || editor.saving) return;
  editor.saving = true;
  const savedTop = topId(), area = editor.w * editor.h, terrainStart = area * HEIGHT_LAYER, passageStart = area * PASSAGE_LAYER;
  updateDirty();
  try {
    const body = { map: editor.id, data: editor.data.slice(0, terrainStart), terrain: editor.data.slice(terrainStart, passageStart), hash: editor.hash };
    if (editor.hasPassage) body.passage = editor.data.slice(passageStart);
    if (editor.hasLights) { body.lights = editor.lights; body.daylight = editor.daylight; }
    const r = await api('map/tiles', body);
    editor.hash = r.hash; editor.savedTop = savedTop;
    toast('已保存地图');
  } catch (e) { toast(e.message, true); }
  finally { editor.saving = false; if (ME === editor && $('#saveB')) updateDirty(); }
}
document.addEventListener('keydown', e => {
  if (!ME || ME.switchingTileset || route().name !== 'map' || !$('#stage') || $('#dlg').open) return;
  if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
  const k = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey;
  if (mod && k === 's') { e.preventDefault(); saveTiles(); return; }
  if (mod && k === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
  if (mod && k === 'y') { e.preventDefault(); redo(); return; }
  if (mod || ME.mode === 'events') return;
  const tool = { b: 'pen', p: 'pen', r: 'rect', g: 'fill', e: 'eraser', i: 'pick' }[k];
  if (tool) { ME.tool = tool; drawTools(); }
  if (k === '=' || k === '+') zoomStep(1);
  if (k === '-') zoomStep(-1);
});

// 点空格子新建事件
function newEventPopover(p) {
  $$('.newpop').forEach(x => x.remove());
  const pop = document.createElement('div');
  pop.className = 'newpop';
  pop.style.left = Math.max(0, Math.min(p.x * ME.D + ME.D + 6, ME.w * ME.D - 236)) + 'px';
  pop.style.top = Math.max(0, p.y * ME.D - 8) + 'px';
  pop.innerHTML = `<div class="dim" style="font-size:12.5px">在 (${p.x}, ${p.y}) 新建事件</div>
    <div class="row"><input placeholder="事件名（可以不填）" maxlength="40"><button class="primary small">新建</button></div>
    <div class="row"><button class="small" type="button" data-place-npc>放置 NPC</button><button class="small" type="button" data-interaction-template>交互模板</button><button class="small" type="button" data-place-enemy>放置敌人</button><button class="quiet small" type="button">取消</button></div>`;
  $('#stage').appendChild(pop);
  const inp = $('input', pop); inp.focus();
  const go = async () => {
    try {
      const r = await api('event/create', { map: ME.id, x: p.x, y: p.y, name: inp.value });
      toast('已新建事件 ' + r.id);
      await refreshMaps();
      location.hash = `#/event/${ME.id}/${r.id}/0`;
    } catch (e) { toast(e.message, true); }
  };
  $('button.primary', pop).onclick = go;
  $('button.quiet', pop).onclick = () => pop.remove();
  $('[data-interaction-template]', pop).onclick = () => {
    const map = ME.id;
    const template = [3, 2, 1, 0].map(z => FX.tileRule(ME.tileset?.tileRules, ME.data[idx(z, p.x, p.y)])?.interaction).find(Boolean);
    pop.remove();
    placeMapTemplate(map, p, { kind: template }).catch(e => toast(e.message, true));
  };
  $('[data-place-enemy]', pop).onclick = () => {
    const map = ME.id;
    pop.remove();
    placeMapEnemy(map, p).catch(e => toast(e.message, true));
  };
  $('[data-place-npc]', pop).onclick = () => {
    const map = ME.id;
    pop.remove();
    placeNpc({ map, point: p }).catch(e => toast(e.message, true));
  };
  inp.onkeydown = e => { if (e.key === 'Enter') go(); if (e.key === 'Escape') pop.remove(); };
  pop.onpointerdown = e => e.stopPropagation();
}

function drawEventTable() {
  const box = $('#evTableBox');
  if (!box) return;
  if (ME.mode !== 'events') { box.innerHTML = ''; return; }
  const m = ME.m;
  const evRows = m.events.map(e => {
    const auto = e.pages.some(p => p.trigger === 3), par = e.pages.some(p => p.trigger === 4);
    const first = (e.pages.find(p => p.first) || {}).first || '';
    return `<tr data-ev="${e.id}"><td class="num faint">${e.id}</td>
      <td><div style="white-space:nowrap">${esc(e.name)} ${auto ? '<span class="dot auto" style="display:inline-block" title="自动执行"></span>' : ''}${par ? '<span class="dot par" style="display:inline-block" title="并行处理"></span>' : ''}</div>${e.hint ? `<span class="hint">${esc(e.hint)}</span>` : ''}</td>
      <td class="num dim hide-narrow">${e.x}, ${e.y}</td>
      <td><div class="pgpills">${e.pages.map((p, i) => `<span class="pgpill ${p.conditionText.length ? 'cond' : ''}" title="${esc(p.conditionText.join('，') || '没有条件')}">${i + 1}${p.lines ? ' · ' + p.lines + '句' : ''}</span>`).join('')}</div></td>
      <td class="first">${esc(first)}</td></tr>`;
  }).join('');
  box.innerHTML = `<div class="card" style="overflow:auto">${m.events.length ? `<table class="evtable"><thead><tr><th>#</th><th>事件</th><th class="hide-narrow">位置</th><th>页</th><th>第一句台词</th></tr></thead><tbody>${evRows}</tbody></table>` : '<div class="empty" style="border:0">这张地图还没有事件，在上面的地图里点一个空格子就能新建</div>'}</div>`;
  $$('tr[data-ev]', box).forEach(tr => tr.onclick = () => { location.hash = `#/event/${ME.id}/${tr.dataset.ev}/0`; });
}

// ---------- 天气 ----------
async function mapWeatherDialog() {
  const editor = ME, previous = editor.m.weather;
  let stopPreview;
  try {
    await openDialog(`<header><h3>地图天气</h3></header>
      <div class="dbody"><div class="fgrid">
        <label for="mw_type">进图天气</label><select id="mw_type">${FX.WEATHER_TYPES.map(type => `<option value="${type}" ${type === previous.type ? 'selected' : ''}>${WEATHER_LABELS[type]}</option>`).join('')}</select>
        <label for="mw_power">强度</label><div class="weather-power"><input id="mw_power" type="range" min="1" max="9" value="${previous.power}"><output for="mw_power" class="num">${previous.power}</output></div>
        <label for="mw_time">过渡（秒）</label><input id="mw_time" type="number" min="0" max="10" step="0.1" value="${previous.frames / 60}">
      </div>
      <canvas class="weather-preview" width="560" height="220" aria-label="天气预览"></canvas>
      <div class="fnote">从其他地图进入时应用。剧情途中可用事件的「天气」指令切换。</div><div id="mw_error" role="alert"></div></div>
      <footer><span class="sp"></span><button data-x>取消</button><button class="primary" data-ok>保存设置</button></footer>`,
    (d, done) => {
      const type = $('#mw_type', d), power = $('#mw_power', d), time = $('#mw_time', d);
      const save = $('[data-ok]', d);
      const sync = () => {
        power.disabled = type.value === 'inherit' || type.value === 'none';
        time.disabled = type.value === 'inherit';
        $('output', d).value = power.disabled ? '—' : power.value;
      };
      type.onchange = power.oninput = sync;
      sync();
      stopPreview = previewMapWeather($('.weather-preview', d), editor.ctx.canvas, type, power);
      $('[data-x]', d).onclick = () => done(null);
      save.onclick = async () => {
        const seconds = time.disabled ? 1 : time.valueAsNumber;
        if (!(seconds >= 0 && seconds <= 10)) { $('#mw_error', d).textContent = '过渡时间要在 0~10 秒之间'; return; }
        save.disabled = true;
        try {
          const r = await api('map/weather', { map: editor.id, previous,
            weather: { type: type.value, power: Number(power.value), frames: Math.round(seconds * 60) } });
          editor.m.weather = r.weather;
          const label = ME === editor && $('#mapWeatherLabel');
          if (label) {
            label.hidden = r.weather.type === 'inherit';
            label.textContent = '进图天气：' + WEATHER_LABELS[r.weather.type];
          }
          toast('已保存地图天气'); done(true);
        } catch (e) { $('#mw_error', d).textContent = e.message; }
        finally { save.disabled = false; }
      };
    });
  } finally { if (stopPreview) stopPreview(); }
}

function previewMapWeather(canvas, source, type, power) {
  const ctx = canvas.getContext('2d'), w = canvas.width, h = canvas.height;
  const cropW = Math.min(source.width, source.height * w / h), cropH = cropW * h / w;
  const particles = Array.from({ length: 144 }, () => [Math.random(), Math.random(), .6 + Math.random() * .8]);
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let frame;
  function draw(now) {
    const weather = type.value, strength = Number(power.value), t = reduced ? 0 : now / 1000;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(source, (source.width - cropW) / 2, (source.height - cropH) / 2, cropW, cropH, 0, 0, w, h);
    if (weather === 'rain' || weather === 'storm' || weather === 'snow') {
      const snow = weather === 'snow', storm = weather === 'storm';
      ctx.fillStyle = `rgba(12, 21, 38, ${(snow ? .015 : .029) * strength})`;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = ctx.strokeStyle = snow ? 'rgba(255,255,255,.78)' : 'rgba(210,233,255,.63)';
      ctx.lineWidth = storm ? 1.8 : 1;
      ctx.beginPath();
      for (const [x0, y0, speed] of particles.slice(0, strength * 16)) {
        const y = (y0 * h + t * speed * (snow ? 45 : storm ? 570 : 420)) % h;
        const x = (x0 * w + t * speed * (snow ? 18 : storm ? 176 : 74)) % w;
        if (snow) { ctx.moveTo(x + 2 * speed, y); ctx.arc(x, y, 2 * speed, 0, Math.PI * 2); }
        else { ctx.moveTo(x, y); ctx.lineTo(x + (storm ? 12 : 4) * speed, y + (storm ? 36 : 19) * speed); }
      }
      if (snow) ctx.fill(); else ctx.stroke();
    }
    frame = requestAnimationFrame(draw);
  }
  draw(performance.now());
  return () => cancelAnimationFrame(frame);
}

// ---------- 地图属性 / 新建 / 复制 / 删除 ----------
function tilesetOptions(tilesets, sel) {
  return tilesets.map(t => `<option value="${esc(t.id)}" ${t.id === sel ? 'selected' : ''}>${esc(t.id)} ${esc(t.name || '未命名')}${t.names ? '' : '（没有图）'}</option>`).join('');
}
function mapTilesetControl(tilesets, currentId, current) {
  const choices = tilesets.filter(t => t.name || t.names || t.id === currentId);
  if (!choices.some(t => t.id === currentId)) choices.unshift({ id: currentId, name: current?.name || '当前图块集不可用', names: current?.names?.some(Boolean) });
  return `<div class="map-tileset-field hidden" id="mapTilesetField"><label for="mapTileset">图块集</label>
    <select id="mapTileset" ${choices.length < 2 ? 'disabled' : ''} title="切换这张地图使用的整套图块">${tilesetOptions(choices, currentId)}</select>
  </div>`;
}
async function switchMapTileset(select) {
  const editor = ME;
  const next = Number(select.value), label = select.selectedOptions[0]?.textContent;
  const current = Number(editor.m.props.tilesetId) || 0;
  select.value = current;
  if (next === current || !label || editor.switchingTileset) return;
  if (S.dirty || editor.saving) { toast('先保存或放弃地图修改，再切换图块集', true); return; }
  const hasPlacedTiles = editor.data.slice(0, 4 * editor.w * editor.h).some(Boolean) ||
    editor.m.events.some(event => event.pages.some(page => page.image?.tileId > 0));
  if (hasPlacedTiles && !await confirmDialog('切换地图图块集', `将这张地图的图块集换成「${label}」？已放置的图块和使用图块图像的事件会按新图块集重新显示，外观和通行规则可能变化。`, '切换图块集')) return;
  if (ME !== editor || !select.isConnected || S.dirty || editor.saving) return;

  const page = select.closest('.page');
  editor.switchingTileset = true;
  page.inert = true;
  try {
    await api('map/update', { map: editor.id, tilesetId: next });
    if (ME === editor && select.isConnected) {
      await render({ map: { mode: 'tiles', preserveView: true } });
      toast('已切换图块集');
    }
  } catch (error) { toast(error.message, true); }
  finally { editor.switchingTileset = false; page.inert = false; }
}
function paintResizePreview(canvas, editor, edges, points) {
  const g = canvas.getContext('2d'), { width: cw, height: ch } = canvas;
  const { w, h } = editor;
  const x = -edges.left, y = -edges.top, right = w + edges.right, bottom = h + edges.bottom;
  const minX = Math.min(0, x), minY = Math.min(0, y);
  const maxX = Math.max(w, right), maxY = Math.max(h, bottom);
  const scale = Math.min((cw - 24) / (maxX - minX), (ch - 24) / (maxY - minY));
  const ox = (cw - (maxX - minX) * scale) / 2 - minX * scale;
  const oy = (ch - (maxY - minY) * scale) / 2 - minY * scale;
  const nx = ox + x * scale, ny = oy + y * scale;
  const nw = (right - x) * scale, nh = (bottom - y) * scale;
  g.fillStyle = '#10151c'; g.fillRect(0, 0, cw, ch);
  g.imageSmoothingEnabled = false;
  g.globalAlpha = 0.35;
  g.drawImage(editor.ctx.canvas, ox, oy, w * scale, h * scale);
  g.globalAlpha = 1;
  g.save();
  g.beginPath(); g.rect(nx, ny, nw, nh); g.clip();
  g.fillStyle = '#284567'; g.fillRect(nx, ny, nw, nh);
  g.drawImage(editor.ctx.canvas, ox, oy, w * scale, h * scale);
  g.restore();
  g.strokeStyle = '#7f8c9d'; g.setLineDash([4, 4]);
  g.strokeRect(ox, oy, w * scale, h * scale);
  g.setLineDash([]); g.strokeStyle = '#65bdf4'; g.lineWidth = 2; g.strokeRect(nx, ny, nw, nh);
  g.lineWidth = 1;
  for (const p of points) {
    g.fillStyle = p.cropped ? '#ff8d85' : '#ffe0a3';
    g.beginPath(); g.arc(ox + (p.x + 0.5) * scale, oy + (p.y + 0.5) * scale, Math.max(2, Math.min(4, scale / 4)), 0, Math.PI * 2); g.fill();
  }
}

async function mapResizeDialog() {
  const editor = ME;
  if (S.dirty || editor.saving) { toast('先保存或放弃图块、区域或高低差修改，再调整尺寸', true); return; }
  const limit = editor.resizeLimit || 256;
  const sides = [['left', '左边'], ['right', '右边'], ['top', '上边'], ['bottom', '下边']];
  const result = await openDialog(`<header><h3>调整地图尺寸</h3></header>
    <div class="dbody">
      <p class="dim">按格数修改各边。扩大填正数，裁剪填负数，填 0 保留原边界。</p>
      ${editor.resizeLimit ? '' : '<p class="fnote">当前服务可调整右边和下边。重启本地工具后可调整左边和上边。</p>'}
      <div class="resize-edges">${sides.map(([key, label]) => `<label for="resize-${key}">${label}<input id="resize-${key}" type="number" min="-${limit}" max="${limit}" step="1" value="0" ${!editor.resizeLimit && (key === 'left' || key === 'top') ? 'disabled' : ''}></label>`).join('')}</div>
      <div class="dim" id="resizeSummary" aria-live="polite"></div>
      <canvas class="resize-preview" width="700" height="250" role="img" aria-label="地图扩大和裁剪预览"></canvas>
      <p class="dim">蓝线是新边界，变暗的部分会被裁掉。</p>
      <div id="resizeWarning" role="status"></div><div id="resizeError" role="alert"></div>
    </div>
    <footer><span class="sp"></span><button type="button" data-x>取消</button><button type="button" class="primary" data-ok disabled>应用尺寸</button></footer>`, (d, done) => {
    const inputs = sides.map(([key]) => [key, $('#resize-' + key, d)]);
    const canvas = $('.resize-preview', d), ok = $('[data-ok]', d), cancel = $('[data-x]', d), gen = d._gen;
    const summary = $('#resizeSummary', d), warning = $('#resizeWarning', d), error = $('#resizeError', d);
    const start = S.project.start || {};
    const positions = editor.m.events.map(e => ({ x: e.x, y: e.y, label: '事件 ' + e.id + '「' + e.name + '」' }));
    if (start.map === editor.id) positions.push({ x: start.x, y: start.y, label: '游戏起点' });
    let saving = false, current = null;
    const active = () => d.open && d._gen === gen;
    const update = () => {
      error.textContent = ''; warning.textContent = '';
      const edges = Object.fromEntries(inputs.map(([key, input]) => [key, input.valueAsNumber]));
      const width = editor.w + edges.left + edges.right, height = editor.h + edges.top + edges.bottom;
      const valid = Object.values(edges).every(n => Number.isInteger(n) && Math.abs(n) <= limit) && width >= 1 && height >= 1 && width <= limit && height <= limit;
      summary.textContent = `${editor.w} × ${editor.h} 格` + (valid ? ` → ${width} × ${height} 格` : '');
      current = null; ok.disabled = true;
      if (!valid) {
        error.textContent = `填入整数，调整后的宽和高须在 1～${limit} 格之间。`;
        paintResizePreview(canvas, editor, { left: 0, right: 0, top: 0, bottom: 0 }, positions);
        return;
      }
      const points = positions.filter(p => p.x >= 0 && p.y >= 0 && p.x < editor.w && p.y < editor.h).map(p => {
        const x = p.x + edges.left, y = p.y + edges.top;
        return { ...p, cropped: x < 0 || y < 0 || x >= width || y >= height };
      });
      paintResizePreview(canvas, editor, edges, points);
      const blocked = points.filter(p => p.cropped);
      if (blocked.length) { warning.textContent = '请先移入保留范围：' + blocked.slice(0, 5).map(p => p.label).join('、'); return; }
      if (Object.values(edges).some(n => n < 0)) warning.textContent = '裁掉的格子会移除，应用前会自动备份。';
      if (Object.values(edges).some(Boolean)) { current = { edges, width, height }; ok.disabled = false; }
    };
    for (const [, input] of inputs) input.oninput = update;
    d.classList.add('dlg-map-resize');
    const preventClose = event => { if (saving) event.preventDefault(); };
    d.addEventListener('cancel', preventClose);
    d.addEventListener('close', () => { d.classList.remove('dlg-map-resize'); d.removeEventListener('cancel', preventClose); }, { once: true });
    d.onclick = event => { if (event.target === d && !saving) done(); };
    cancel.onclick = () => done();
    ok.onclick = async () => {
      if (!current || saving) return;
      const { edges, width, height } = current;
      saving = ok.disabled = cancel.disabled = true;
      for (const [, input] of inputs) input.readOnly = true;
      try {
        let saved = { width, height };
        if (editor.resizeLimit) saved = await api('map/resize', { map: editor.id, hash: editor.hash, edges });
        else await api('map/update', { map: editor.id, width, height });
        if (active()) done(saved);
      } catch (e) { if (active()) error.textContent = e.message; }
      finally {
        if (active()) {
          saving = ok.disabled = cancel.disabled = false;
          for (const [, input] of inputs) input.readOnly = false;
        }
      }
    };
    update();
  });
  if (result && ME === editor) {
    if (result.start) S.project.start = result.start;
    toast(`地图尺寸已调整为 ${result.width} × ${result.height} 格`);
    await refreshMaps();
    if (ME === editor && route().name === 'map' && Number(route().a) === Number(editor.id)) render();
  }
}

async function mapParallaxName(picture) {
  let blob = picture.file;
  if (!blob) {
    const response = await fetch(img(picture.sub, picture.name));
    if (!response.ok) throw new Error('无法读取图片「' + picture.name + '」');
    blob = await response.blob();
    if (picture.sub === 'parallaxes' && blob.type === 'image/png') return picture.name;
  }
  const base = picture.name.split('/').pop().replace(/^[!$]+/, '').replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
    .replace(/\.{2,}/g, '.').slice(0, 120).replace(/[ .]+$/, '');
  return importImage(blob, 'parallaxes', '!' + (base || '远景图'));
}

async function mapPropsDialog() {
  if (S.dirty) { toast('先保存或放弃地图修改，再改地图属性', true); return; }
  const p = ME.m.props;
  const r = await openDialog(`<header><h3>地图 ${ME.id} 的属性</h3></header>
    <div class="dbody"><div class="fgrid">
      <label for="mp_n">名字</label><input id="mp_n" maxlength="40" value="${esc(p.name)}">
      <label for="mp_d">显示名</label><input id="mp_d" maxlength="40" value="${esc(p.displayName)}" placeholder="进地图时左上角显示的名字">
      <label>大小</label><span style="display:flex;gap:6px;align-items:center"><input id="mp_w" type="number" class="num" min="1" max="256" style="width:90px" value="${p.width}"><span>×</span><input id="mp_h" type="number" class="num" min="1" max="256" style="width:90px" value="${p.height}"></span>
      <label for="mp_b">BGM</label><input id="mp_b" maxlength="200" value="${esc(p.autoplayBgm ? p.bgmName : '')}" placeholder="audio/bgm 里的文件名，不填 = 不自动播放">
      <label for="mp_p">远景图</label><div class="map-property-picture">
        <input id="mp_p" maxlength="200" value="${esc(p.parallaxName)}" placeholder="未设置">
        <button type="button" id="mp_pick" aria-haspopup="dialog">选择图片</button>
      </div>
      <label for="mp_note">备注</label><textarea id="mp_note" rows="3">${esc(p.note)}</textarea>
    </div>
    <div class="fnote">这里的大小从右边和下边调整。可用地图顶部的「调整尺寸」预览并调整各边。</div><div id="mpErr"></div></div>
    <footer><span class="sp"></span><button data-x>取消</button><button class="primary" data-ok>保存属性</button></footer>`,
    (d, done) => {
      const parallax = $('#mp_p', d), pick = $('#mp_pick', d);
      const cancel = $('[data-x]', d), save = $('[data-ok]', d);
      let selected = null;
      parallax.oninput = () => { selected = null; };
      pick.onclick = async () => {
        const picture = await pickPictureAsset('选择远景图', 'parallaxes', IMAGE_SUB_LABEL);
        if (picture) { selected = picture; parallax.value = picture.name; }
      };
      cancel.onclick = () => done(null);
      d.addEventListener('cancel', e => { if (save.disabled) e.preventDefault(); });
      d.addEventListener('click', e => { if (e.target === d && save.disabled) e.stopImmediatePropagation(); }, true);
      save.onclick = async () => {
        const v = id => $('#' + id, d).value;
        const fields = { map: ME.id, name: v('mp_n'), displayName: v('mp_d'), width: Number(v('mp_w')), height: Number(v('mp_h')), bgmName: v('mp_b'), note: v('mp_note') };
        save.disabled = pick.disabled = cancel.disabled = parallax.readOnly = true;
        try {
          if (selected) {
            parallax.value = await mapParallaxName(selected);
            selected = null;
          }
          await api('map/update', { ...fields, parallaxName: parallax.value });
          done(true);
        } catch (e) { $('#mpErr', d).innerHTML = `<div class="err">${esc(e.message)}</div>`; }
        finally { save.disabled = pick.disabled = cancel.disabled = parallax.readOnly = false; }
      };
    });
  if (r) { toast('已保存地图属性'); await refreshMaps(); render(); }
}
function sameTile(a, b) {
  if (!a || !b) return a === b;
  if (TM.isAuto(a) && TM.isAuto(b)) return TM.kindOf(a) === TM.kindOf(b);
  return a === b;
}
function swappedTile(old, from, to) {
  if (TM.isAuto(from) && TM.isAuto(to)) return TM.kindBase(TM.kindOf(to)) + TM.shapeOf(old);
  return to;
}
async function replaceSameTiles() {
  if (!ME.visibleLayers) { toast('请先显示要编辑的图层', true); return; }
  const layer = ME.layer;
  const from = ME.replaceFrom;
  const to = ME.sel && ME.sel.w === 1 && ME.sel.h === 1 ? ME.sel.ids[0][0] : null;
  if (!from) { toast('先用吸管点一块要换掉的图块', true); return; }
  if (to == null) { toast('在右侧只选一块新图块', true); return; }
  if (sameTile(from, to) && from === to) { toast('新旧图块是同一块'); return; }
  const n = ME.w * ME.h, hits = [];
  const layers = layer < 0 ? TILE_LAYERS : [layer];
  for (const z of layers) for (let i = 0; i < n; i++) if (sameTile(ME.data[z * n + i], from)) hits.push(z * n + i);
  if (!hits.length) { toast('这张地图上没有这种图块', true); return; }
  const scope = layer < 0 ? '所有图层' : `第 ${layer + 1} 层`;
  const ok = await confirmDialog('替换相同图块', `把${scope}的 ${hits.length} 格「${tileLabel(from)}」换成「${tileLabel(to)}」。`, '替换');
  if (!ok) return;
  const out = [];
  for (const i of hits) {
    const next = swappedTile(ME.data[i], from, to);
    if (next === ME.data[i]) continue;
    out.push([i, ME.data[i], next]);
    ME.data[i] = next;
  }
  const cells = out.map(([i]) => { const p = i % n; return [p % ME.w, Math.floor(p / ME.w)]; });
  const extra = cells.length ? TM.refreshAuto(ME.data, ME.w, ME.h, cells, layers) : [];
  commit(out.concat(extra));
  redrawIdx(out.concat(extra).map(c => c[0]));
  toast(`已替换 ${out.length} 格`);
}
async function newMapDialog(parentId, preferTemplate) {
  if (S.dirty && !confirm('地图的修改还没保存，确定继续？')) return;
  const parent = S.maps.find(m => m.id === parentId);
  let tsId = 1;
  if (parentId && ME && ME.id === parentId) tsId = ME.m.props.tilesetId;
  const [{ tilesets }, pack] = await Promise.all([api('tilesets'), api('map/layouts')]);
  const r = await openDialog(`<header><h3>新建地图${parent ? `（放在「${esc(parent.name)}」下面）` : ''}</h3></header>
    <div class="dbody"><div class="fgrid">
      <label for="nm_n">名字</label><input id="nm_n" maxlength="40" placeholder="例：灯塔地下室">
      <label for="nm_layout">模板</label><select id="nm_layout"><option value="">空白地图</option>${pack.layouts.map(item => `<option value="${esc(item.id)}">${esc(item.name)}（${item.width}×${item.height}）</option>`).join('')}</select>
      <label>大小</label><span style="display:flex;gap:6px;align-items:center"><input id="nm_w" type="number" class="num" min="1" max="256" style="width:90px" value="17"><span>×</span><input id="nm_h" type="number" class="num" min="1" max="256" style="width:90px" value="13"></span>
      <label for="nm_t">图块集</label><select id="nm_t">${tilesetOptions(tilesets, tsId)}</select>
    </div><div class="fnote" id="nm_layout_note">17 × 13 正好是一屏。新地图是空的，建好后切到「图块」开始画。</div><div id="nmErr"></div></div>
    <footer><span class="sp"></span><button data-x>取消</button><button class="primary" data-ok>新建地图</button></footer>`,
    (d, done) => {
      $('#nm_n', d).focus();
      const layout = $('#nm_layout', d);
      const applyLayout = () => {
        const item = pack.layouts.find(x => x.id === layout.value);
        $('#nm_w', d).disabled = $('#nm_h', d).disabled = $('#nm_t', d).disabled = !!item;
        $('#nm_layout_note', d).textContent = item
          ? `${item.width} × ${item.height}。${item.hint} 用基础图块画，工程里已经有这套图块就不会再导入。建好后可以一键换成自己的图块。`
          : '17 × 13 正好是一屏。新地图是空的，建好后切到「图块」开始画。';
      };
      layout.onchange = applyLayout;
      if (preferTemplate && pack.layouts[0]) { layout.value = pack.layouts[0].id; applyLayout(); }
      $('[data-x]', d).onclick = () => done(null);
      $('[data-ok]', d).onclick = async () => {
        try {
          const made = layout.value
            ? await api('map/layout', { kind: layout.value, name: $('#nm_n', d).value, parentId })
            : await api('map/create', { name: $('#nm_n', d).value, parentId, width: Number($('#nm_w', d).value), height: Number($('#nm_h', d).value), tilesetId: Number($('#nm_t', d).value) });
          done(made);
        } catch (e) { $('#nmErr', d).innerHTML = `<div class="err">${esc(e.message)}</div>`; }
      };
    });
  if (r) {
    S.dirty = false;
    const id = r.id || r;
    toast(r.imported === true ? '已新建地图，并导入了基础图块' : r.imported === false ? '已新建地图。基础图块已经有了，没有再导入' : '已新建地图 ' + id);
    if (parentId) S.open.add(parentId); remember(); await refreshMaps(); location.hash = `#/map/${id}/tiles`;
  }
}
async function copyMap() {
  if (S.dirty) { toast('先保存或放弃地图修改', true); return; }
  const name = await promptDialog('复制地图', '新地图的名字（图块、事件、高低差和天气会一起复制）', ME.m.name + ' 副本');
  if (!name) return;
  try { const r = await api('map/create', { name, parentId: ME.m.props.parentId, copyFrom: ME.id }); toast('已复制成地图 ' + r.id); await refreshMaps(); location.hash = '#/map/' + r.id; }
  catch (e) { toast(e.message, true); }
}
async function deleteMap() {
  if (ME.m.children) { toast('这张地图下面还有子地图，先删掉或挪走它们', true); return; }
  if (ME.m.isStart) { toast('这是游戏开始时所在的地图，不能删', true); return; }
  let refs = [];
  try { refs = (await api('refs?kind=map&id=' + ME.id)).refs; } catch { }
  const text = `删除地图 ${ME.id}「${ME.m.name}」？它有 ${ME.m.events.length} 个事件。` + (refs.length ? `\n另外有 ${refs.length} 处传送到这张地图（${refs.slice(0, 3).map(x => x.where).join('；')}${refs.length > 3 ? '…' : ''}），删了以后这些传送会失效。` : '') + '\n删除前会自动备份。';
  if (!await confirmDialog('删除地图', text, '删除地图')) return;
  try { S.dirty = false; await api('map/delete', { map: ME.id }); toast('已删除地图 ' + ME.id); const parent = ME.m.props.parentId; await refreshMaps(); location.hash = parent ? '#/map/' + parent : '#/'; }
  catch (e) { toast(e.message, true); }
}
async function refreshMaps() { try { await loadMaps(); } catch { } }
