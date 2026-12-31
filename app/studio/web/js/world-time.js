'use strict';
const clockText = minute => `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
function clockMinutes(value, allowEnd = false) {
  const m = /^(\d\d?):(\d\d)$/.exec(String(value).trim());
  if (!m || Number(m[2]) >= 60 || Number(m[1]) > 24 || (Number(m[1]) === 24 && (!allowEnd || Number(m[2])))) throw new Error('时间请按 08:30 填写，结束时间可用 24:00');
  return Number(m[1]) * 60 + Number(m[2]);
}

async function worldClockDialog() {
  const r = await api('world-time');
  const c = r.clock, rules = r.rules, lights = rules.lighting;
  const time = (key, label, value) => `<label for="wt-${key}">${label}</label><input type="time" id="wt-${key}" value="${clockText(value)}">`;
  const check = (key, label, on) => `<label class="wt-check"><input type="checkbox" id="wt-${key}" ${on ? 'checked' : ''}> ${label}</label>`;
  const switches = id => valueOptions(r.switches, id || 0, '不关联开关');
  return openDialog(`<header><h3>世界时间</h3><button class="quiet small" type="button" data-x>关闭</button></header>
    <div class="dbody wt-editor"><fieldset ${r.canWrite ? '' : 'disabled'}><div class="fgrid">
      <label for="worldStart">新游戏开始时间</label><input id="worldStart" type="time" value="${clockText(c.start)}">
      <label for="worldRate">游戏内每分钟</label><div class="folder-input"><input id="worldRate" type="number" min="1" max="600" value="${c.secondsPerMinute}"><span>现实秒</span></div>
      ${time('wake', '次日起床时间', rules.wake)}
      <label for="wt-weekOrigin">第一天是</label><select id="wt-weekOrigin">${valueOptions(rules.weekdays.map((name,i) => ({ id:i+1, name })), c.weekOrigin)}</select>
    </div>
    <p class="dim">自由探索时计时，剧情、菜单和战斗中暂停。人物日程每天重复。</p>
    ${check('detail', '时钟显示日期、时段和光照状态', r.hudDetail)}
    ${check('skip', '允许玩家点击或按 T 跳到下一时段', rules.quickSkip)}
    <details><summary>每天的时段 · <span data-period-count></span></summary>
      <p class="dim">按开始时间自动排序。时段会持续到下一行，最后一行跨到次日。仅同步在这里关联的开关。</p>
      <div data-periods></div><button class="small" type="button" data-add-period>＋ 添加时段</button>
    </details>
    <details><summary>昼夜、室内照明与停电</summary>
      <p class="dim">在地图的光源面板选择随时间变化的环境光。天气沿用地图和剧情设置。</p>
      <div class="fgrid">${time('dawn','日出',lights.dawn)}${time('dusk','黄昏',lights.dusk)}${time('night','入夜',lights.night)}</div>
      ${check('nightOnly','入夜才启用室内灯的默认状态，天亮时重置',lights.nightOnly)}
      ${check('npcLights','入夜时让在场的日程 NPC 开灯',lights.npcLights)}
      <div class="fgrid" data-npc-text><label for="wt-npcText">开灯台词</label><input id="wt-npcText" maxlength="200" value="${esc(lights.npcText)}" placeholder="留空不说话"></div>
      ${check('blackout','每天定时断电，期间禁止打开室内灯',lights.blackout)}
      <section data-outage><div class="fgrid">${time('from','断电',lights.from)}${time('to','恢复供电',lights.to)}
        <label for="wt-notice">断电提示</label><input id="wt-notice" maxlength="200" value="${esc(lights.notice)}" placeholder="留空不提示"></div>
        <p class="dim">允许跨午夜。需要手电时，在地图的「光源」里给主角选择应急照明，设置扇形、范围和亮度。</p>
      </section>
    </details>
    <details><summary>同步变量和开关</summary><div class="fgrid">
      <label for="worldDay">天数</label><select id="worldDay">${valueOptions(r.variables, c.dayVariable, '不关联')}</select>
      <label for="worldMinute">当日分钟</label><select id="worldMinute">${valueOptions(r.variables, c.minuteVariable, '不关联')}</select>
      <label for="wt-weekday">星期</label><select id="wt-weekday">${valueOptions(r.variables, c.weekdayVariable, '不关联')}</select>
      <label for="wt-work">周一至周五</label><select id="wt-work">${switches(rules.weekdaySwitch)}</select>
      <label for="wt-rest">周六和周日</label><select id="wt-rest">${switches(rules.weekendSwitch)}</select>
    </div></details></fieldset>
    <div role="alert" data-error></div></div>
    <footer><span class="sp"></span><button type="button" data-x>关闭</button>${r.canWrite ? '<button type="button" class="primary" data-ok>保存世界时间</button>' : ''}</footer>`, (d, done) => {
    $$('[data-x]', d).forEach(b => b.onclick = () => done(false));
    const field = k => $('#wt-' + k, d);
    const periods = $('[data-periods]', d), add = $('[data-add-period]', d);
    const update = () => {
      $('[data-period-count]', d).textContent = periods.children.length + ' 段';
      add.disabled = periods.children.length >= 32;
      $('[data-npc-text]', d).hidden = !field('npcLights').checked;
      $('[data-outage]', d).hidden = !field('blackout').checked;
    };
    const addPeriod = p => {
      const row = document.createElement('div');
      row.className = 'wt-period';
      row.innerHTML = `<input type="time" aria-label="时段起点" value="${p ? clockText(p.start) : ''}">
        <input aria-label="时段名称" placeholder="名称" maxlength="40" value="${esc(p?.label || '')}">
        <select aria-label="时段开关">${switches(p?.switchId)}</select><button class="quiet small" type="button">移除</button>`;
      if (p) row.dataset.original = p.start;
      $('button', row).onclick = () => { row.remove(); update(); };
      periods.append(row);
      if (!p) $('input', row).focus();
    };
    rules.periods.forEach(addPeriod);
    add.onclick = () => { addPeriod(); update(); };
    field('npcLights').onchange = field('blackout').onchange = update;
    update();
    const save = $('[data-ok]', d);
    if (!save) return;
    save.onclick = async () => {
      save.disabled = true;
      const error = $('[data-error]', d);
      error.textContent = '';
      try {
        await api('world-time/clock', { start: clockMinutes($('#worldStart', d).value), secondsPerMinute: Number($('#worldRate', d).value),
          dayVariable: Number($('#worldDay', d).value), minuteVariable: Number($('#worldMinute', d).value),
          weekdayVariable: Number(field('weekday').value), weekOrigin: Number(field('weekOrigin').value),
          hudDetail: field('detail').checked,
          rules: {
            wake: clockMinutes(field('wake').value), quickSkip: field('skip').checked,
            weekdaySwitch: Number(field('work').value), weekendSwitch: Number(field('rest').value),
            periods: [...periods.children].map(row => ({
              originalStart: row.dataset.original == null ? -1 : Number(row.dataset.original),
              start: clockMinutes(row.children[0].value), label: row.children[1].value, switchId: Number(row.children[2].value),
            })),
            lighting: {
              ...Object.fromEntries(['dawn','dusk','night','from','to'].map(k => [k, clockMinutes(field(k).value)])),
              nightOnly: field('nightOnly').checked, npcLights: field('npcLights').checked,
              npcText: field('npcText').value, blackout: field('blackout').checked, notice: field('notice').value,
            },
          } });
        toast('已保存世界时间'); done(true);
      } catch (e) { error.textContent = e.message; }
      finally { save.disabled = false; }
    };
  });
}

// 路点沿用地图选格器，只改本时段的草稿，最后随日程一次保存。
function scheduleRouteDialog(mapId, row) {
  const points = [...(row.waypoints || [])];
  let door = row.door || null;
  return openDialog(`<header><h3>巡逻与离场</h3><button type="button" class="quiet small" data-x>取消</button></header>
    <div class="dbody wt-route">
      <div class="folder-input"><select data-mode aria-label="点选模式"><option value="path">依次添加路点</option><option value="door">指定离场格</option></select>
        <button type="button" class="small" data-undo>撤回一点</button><button type="button" class="small" data-clear>清除出口</button></div>
      <p class="dim">点击地图上的可走格。没有路点时沿用原事件移动，时段结束时可先走向出口。</p>
      <div data-map-picker></div><p role="status"></p>
      <label><input type="checkbox" data-roam ${row.roam ? 'checked' : ''}> 随机走访路点</label>
    </div><footer><span class="sp"></span><button class="primary" type="button" data-done disabled>应用到此时段</button></footer>`, (d, done) => {
    const holder = $('[data-map-picker]', d), msg = $('[role="status"]', d);
    const apply = $('[data-done]', d), mode = $('[data-mode]', d);
    let grid, markers;
    const draw = () => {
      if (!grid) return;
      const c = grid.cellSize;
      markers.replaceChildren();
      const mark = (point, text) => {
        const tag = document.createElement('span');
        tag.style.left = ((point.x + .5) * c) + 'px';
        tag.style.top = ((point.y + .5) * c) + 'px';
        tag.textContent = text;
        markers.append(tag);
      };
      points.forEach((p, i) => mark(p, i + 1));
      if (door) mark(door, '出');
      msg.textContent = points.length + ' 个路点 · ' + (door ? '离场格 (' + door.x + ', ' + door.y + ')' : '到点直接离场');
      $('[data-undo]', d).disabled = !points.length;
      $('[data-clear]', d).disabled = !door;
    };
    const pick = (p, dbl) => {
      if (dbl || !grid) return;
      const { tiles } = grid;
      const passage = tiles.passage?.[p.y * tiles.width + p.x];
      const flags = tiles.tileset?.flags;
      const flag = flags && FX.walkTileFlag({ ...tiles, rpgStudioWalkLayer: tiles.walkLayer }, flags, p.x, p.y);
      if (passage === FX.PASSAGE.BLOCKED || (passage !== FX.PASSAGE.OPEN && flags && (flag == null || (flag & 15) === 15))) {
        msg.textContent = '这格无法通行，请选择过道或门前的空格。'; return;
      }
      if (mode.value === 'door') door = p;
      else {
        const last = points[points.length - 1];
        if (last?.x === p.x && last?.y === p.y) return;
        if (points.length >= 64) { msg.textContent = '每段路线最多设置 64 个路点。'; return; }
        points.push(p);
      }
      draw();
    };
    $('[data-x]', d).onclick = () => done(null);
    $('[data-undo]', d).onclick = () => { points.pop(); draw(); };
    $('[data-clear]', d).onclick = () => { door = null; draw(); };
    apply.onclick = () => done({ waypoints: points, door, roam: $('[data-roam]', d).checked });
    mountMapPicker(holder, mapId, pick, points[0] || door).then(result => {
      grid = result;
      markers = document.createElement('div');
      markers.className = 'wt-markers';
      $('.mpkstack', holder).append(markers);
      draw();
      apply.disabled = false;
    }).catch(e => { msg.textContent = e.message; });
  });
}

async function npcScheduleDialog(actor, name) {
  const r = await api('world-time?actor=' + actor);
  return openDialog(`<header><h3>${esc(name)}的日程</h3><button class="quiet small" type="button" data-x>关闭</button></header>
    <div class="dbody"><p class="dim">每个时段关联一个地图上的 NPC 事件。时段内沿用事件页原有的出现条件和台词。跨午夜可写 22:00 到 06:00。</p>
      <div class="folder-input"><button type="button" class="small" data-clock>世界时间</button><button type="button" class="small" data-add-slot>添加时段</button></div>
      <div class="npc-schedule"></div><div role="alert" data-error></div>
    </div><footer><span class="sp"></span><button type="button" data-x>取消</button>${r.canWrite ? '<button type="button" class="primary" data-ok>保存日程</button>' : ''}</footer>`, (d, done) => {
    const rows = $('.npc-schedule', d), add = $('[data-add-slot]', d), error = $('[data-error]', d);
    const events = new Map();
    const updateAdd = () => { add.disabled = !r.canWrite || rows.children.length >= 32; };
    const addSlot = (row, index = -1) => {
      const el = document.createElement('div');
      el.className = 'schedule-slot';
      el.dataset.original = index;
      el.innerHTML = `<div class="fgrid"><label>开始时间</label><input data-start value="${clockText(row.start)}" maxlength="5" aria-label="开始时间">
        <label>结束时间</label><input data-end value="${clockText(row.end)}" maxlength="5" aria-label="结束时间">
        <label>地图</label><select data-map aria-label="地图">${valueOptions(r.maps, row.map, '选择地图')}</select>
        <label>地图上的事件</label><select data-event aria-label="地图上的事件"></select>
        <label>当前活动</label><input data-activity aria-label="当前活动" value="${esc(row.activity || '')}" maxlength="200" placeholder="可选，例如在柜台值班"></div>
        <button type="button" class="small" data-route></button>
        ${r.canWrite ? '<button type="button" class="quiet small" data-remove-slot>移除时段</button>' : ''}`;
      rows.append(el);
      const map = $('[data-map]', el), select = $('[data-event]', el);
      const routeButton = $('[data-route]', el);
      const routes = new Map();
      const updateRoute = () => {
        const id = Number(map.value);
        const current = routes.get(id) || (id === row.map ? row : {});
        el.routeDraft = routes.get(id);
        routeButton.disabled = !r.canWrite || !id;
        routeButton.textContent = '地图选点 · ' + (current.waypoints?.length ? (current.roam ? '随机' : '依次') + '巡逻 ' + current.waypoints.length + ' 点' : '设置巡逻') +
          (current.door ? ' · 出口 (' + current.door.x + ', ' + current.door.y + ')' : '与离场');
      };
      routeButton.onclick = async () => {
        const id = Number(map.value);
        const draft = await scheduleRouteDialog(id, routes.get(id) || (id === row.map ? row : {}));
        if (draft) { routes.set(id, draft); updateRoute(); }
      };
      const populate = async selected => {
        updateRoute();
        const id = Number(map.value);
        select.disabled = true;
        select.innerHTML = '<option value="0">' + (id ? '正在加载事件…' : '先选地图') + '</option>';
        if (!id) return;
        try {
          if (!events.has(id)) events.set(id, api('world-time/events?map=' + id).catch(e => { events.delete(id); throw e; }));
          const result = await events.get(id);
          if (!d.open || Number(map.value) !== id || !el.isConnected) return;
          const choices = result.events.map(e => ({ id: e.id, name: `${e.name} #${e.id}（${e.x}, ${e.y}）` }));
          select.innerHTML = valueOptions(choices, choices.some(e => e.id === selected) ? selected : 0, '选择事件');
          select.disabled = !r.canWrite;
          if (selected && !choices.some(e => e.id === selected)) error.textContent = '原日程地点的事件已移除，请重新选一个事件。';
        } catch (e) { if (d.open && Number(map.value) === id) error.textContent = e.message; }
      };
      map.onchange = () => populate(0);
      const remove = $('[data-remove-slot]', el);
      if (remove) remove.onclick = () => { el.remove(); updateAdd(); };
      if (!r.canWrite) $$('input, select', el).forEach(input => input.disabled = true);
      populate(row.event);
    };
    r.schedules.forEach(addSlot);
    add.onclick = () => { addSlot({ start: 480, end: 1080, map: 0, event: 0 }); updateAdd(); };
    updateAdd();
    $$('[data-x]', d).forEach(b => b.onclick = () => done(false));
    $('[data-clock]', d).onclick = () => worldClockDialog().catch(e => { error.textContent = e.message; });
    const save = $('[data-ok]', d);
    if (!save) return;
    save.onclick = async () => {
      error.textContent = '';
      save.disabled = true;
      try {
        const schedule = [...rows.children].map(el => ({ start: clockMinutes($('[data-start]', el).value), end: clockMinutes($('[data-end]', el).value, true),
          map: Number($('[data-map]', el).value), event: Number($('[data-event]', el).value),
          originalIndex: Number(el.dataset.original), activity: $('[data-activity]', el).value, ...el.routeDraft }));
        await api('world-time/schedule', { actor, rows: schedule });
        toast('已保存人物日程'); done(true);
      } catch (e) { error.textContent = e.message; }
      finally { save.disabled = false; }
    };
  });
}
