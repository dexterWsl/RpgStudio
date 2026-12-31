/*:
 * @target MZ
 * @plugindesc rpgStudio 世界时间与人物日程
 * @command 跳到
 * @text 跳到
 * @desc 把时钟拨到今天的某个时刻，或睡到次日 工程设置的起床时间
 * @arg time
 * @text 时刻
 * @desc 08:30 这种今天的时刻；次日 = 明天 工程设置的起床时间
 * @default 次日
 */
(() => {
  'use strict';
  // 不依赖数据库中的开关名称。编辑器和游戏共用同一套缺省值。
  function rulesOf(world) {
    const raw = world?.rules || {};
    const periods = (Array.isArray(raw.periods) && raw.periods.length ? raw.periods : [
      { start: 360, label: '清晨' }, { start: 480, label: '上午' }, { start: 720, label: '下午' },
      { start: 1020, label: '黄昏' }, { start: 1140, label: '夜晚' },
    ]).map(p => ({
      ...p, timeText: String(Math.floor(p.start / 60)).padStart(2, '0') + ':' + String(p.start % 60).padStart(2, '0'),
      period: p.period || p.label, color: p.color || '#dff0ff', switchId: p.switchId || 0,
    })).sort((a, b) => a.start - b.start);
    return {
      wake: world?.clock?.start ?? 480, quickSkip: false, weekdaySwitch: 0, weekendSwitch: 0,
      weekdays: ['周一', '周二', '周三', '周四', '周五', '周六', '周日'], ...raw, periods,
      lighting: { dawn: 360, dusk: 1020, night: 1100, nightOnly: false, npcLights: false,
        npcText: '', blackout: false, from: 1320, to: 360, notice: '', ...raw.lighting },
    };
  }
  if (typeof Game_Map === 'undefined' && typeof module === 'object' && module.exports) {
    module.exports = { rulesOf };
    return;
  }
  const config = () => $dataSystem?.rpgStudioWorldTime;
  let cachedWorld, cachedRules;
  const rules = () => {
    const world = config();
    if (!cachedRules || cachedWorld !== world) {
      cachedWorld = world;
      cachedRules = rulesOf(world);
    }
    return cachedRules;
  };
  const clockState = clock => {
    if (!$gameSystem._rpgStudioClock) $gameSystem._rpgStudioClock = { minutes: clock.start, frames: 0 };
    return $gameSystem._rpgStudioClock;
  };
  const inSlot = (minute, start, end) => start < end ? minute >= start && minute < end : minute >= start || minute < end;
  const weekdayOf = (day, origin) => {
    const o = origin >= 1 && origin <= 7 ? origin : 1;
    return ((day - 1 + o - 1) % 7) + 1;
  };
  const currentStopOf = minute => {
    const m = ((minute % 1440) + 1440) % 1440;
    let cur = rules().periods[rules().periods.length - 1];
    for (const s of rules().periods) {
      if (m >= s.start) cur = s;
    }
    return cur;
  };
  const periodOf = minute => currentStopOf(minute).period;
  const detailedPeriodOf = minute => {
    const cur = currentStopOf(minute);
    return { label: cur.label, color: cur.color };
  };
  function nextPeriodTarget(totalMinutes) {
    const dayIndex = Math.floor(totalMinutes / 1440);
    const minute = ((totalMinutes % 1440) + 1440) % 1440;
    const sameDay = rules().periods.find(s => s.start > minute);
    if (sameDay) {
      return {
        targetMinutes: dayIndex * 1440 + sameDay.start,
        day: dayIndex + 1,
        isNextDay: false,
        isNewMorning: minute < rules().lighting.dawn && sameDay.start >= rules().lighting.dawn,
        stop: sameDay,
      };
    }
    const first = rules().periods[0];
    return {
      targetMinutes: (dayIndex + 1) * 1440 + first.start,
      day: dayIndex + 2,
      isNextDay: true,
      isNewMorning: true,
      stop: first,
    };
  }
  function playTimeSkipChime(isNextDay) {
    try {
      const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
      if (!AC) return;
      const ctx = (typeof WebAudio !== 'undefined' && WebAudio._context) || (playTimeSkipChime._ctx ||= new AC());
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      const now = ctx.currentTime;
      const freqs = isNextDay ? [523.25, 659.25, 783.99] : [587.33, 783.99];
      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        const t0 = now + idx * 0.065;
        osc.frequency.setValueAtTime(f, t0);
        gain.gain.setValueAtTime(0.001, t0);
        gain.gain.linearRampToValueAtTime(0.09, t0 + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.24);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t0);
        osc.stop(t0 + 0.25);
      });
    } catch { }
  }
  const setVar = (id, value) => {
    if (!id || id >= ($dataSystem.variables || []).length) return;
    if ($gameVariables.value(id) !== value) $gameVariables.setValue(id, value);
  };
  const setSw = (id, on) => {
    if (!id || id >= ($dataSystem.switches || []).length) return;
    if (!!$gameSwitches.value(id) !== on) $gameSwitches.setValue(id, on);
  };
  const clockMeta = (clock, state) => {
    const day = Math.floor(state.minutes / 1440) + 1;
    const minute = ((state.minutes % 1440) + 1440) % 1440;
    const week = rules().weekdays[weekdayOf(day, clock.weekOrigin) - 1];
    const hh = String(Math.floor(minute / 60)).padStart(2, '0');
    const mm = String(minute % 60).padStart(2, '0');
    const detail = detailedPeriodOf(minute);
    return { day, minute, week, timeText: hh + ':' + mm, period: periodOf(minute), detail };
  };
  const labelOf = (clock, state) => {
    const meta = clockMeta(clock, state);
    return meta.week + ' ' + meta.timeText;
  };

  function publish(clock, state, notifyDay = false) {
    const day = Math.floor(state.minutes / 1440) + 1, minute = ((state.minutes % 1440) + 1440) % 1440;
    const prevDay = state.publishedDay ?? day;
    state.publishedDay = day;
    setVar(clock.dayVariable, day);
    setVar(clock.minuteVariable, minute);
    setVar(clock.weekdayVariable, weekdayOf(day, clock.weekOrigin));
    const r = rules();
    const active = currentStopOf(minute);
    for (const id of new Set(r.periods.map(p => p.switchId).filter(Boolean))) setSw(id, id === active.switchId);
    const weekday = weekdayOf(day, clock.weekOrigin) <= 5;
    setSw(r.weekdaySwitch, weekday);
    setSw(r.weekendSwitch, !weekday);
    if (notifyDay && day > prevDay) {
      // 通用跨日事件：具体工程或插件自己监听 rpgstudio:daychange，世界时间不直接调用任何专用插件。
      try {
        if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof window.CustomEvent === 'function') {
          window.dispatchEvent(new window.CustomEvent('rpgstudio:daychange', { detail: { day, previousDay: prevDay } }));
        }
      } catch { }
    }
  }

  function skipToNextPeriod(options = {}) {
    const world = config();
    if (!world) return null;
    const state = clockState(world.clock);
    const next = nextPeriodTarget(state.minutes);
    state.minutes = next.targetMinutes;
    state.frames = 0;
    if (rules().lighting.nightOnly && next.isNewMorning && typeof $gameMap?.rpgStudioResetRoomLights === 'function') {
      $gameMap.rpgStudioResetRoomLights();
    }
    publish(world.clock, state, !options.skipDayHook);
    if ($gameMap) $gameMap.requestRefresh();
    if (!options.silent) {
      playTimeSkipChime(next.isNextDay);
      const hint = next.isNextDay
        ? `🌅 第${next.day}天 · ${next.stop.timeText} ${next.stop.label}`
        : `⏭ ${next.stop.timeText} ${next.stop.label}`;
      if (Array.isArray($gameTemp?._rsFloats)) {
        $gameTemp._rsFloats = $gameTemp._rsFloats.filter(f => !f._rsTimeSkip);
      }
      if (window.RpgStudioStageFloat) {
        window.RpgStudioStageFloat($gamePlayer, hint);
        const list = $gameTemp?._rsFloats;
        if (Array.isArray(list) && list.length) list[list.length - 1]._rsTimeSkip = true;
      }
    }
    return {
      day: next.day,
      timeText: next.stop.timeText,
      label: next.stop.label,
      isNextDay: next.isNextDay,
      minutes: state.minutes,
    };
  }

  function getNextPeriodInfo() {
    const world = config();
    if (!world) return null;
    const state = clockState(world.clock);
    const next = nextPeriodTarget(state.minutes);
    return {
      day: next.day,
      timeText: next.stop.timeText,
      label: next.stop.label,
      isNextDay: next.isNextDay,
      start: next.stop.start,
    };
  }

  function jumpClock(spec, skipDayHook = false) {
    const world = config();
    if (!world) return;
    const state = clockState(world.clock);
    const text = String(spec || '').trim();
    if (text === '下一时段' || text === '下个时段' || text === '跳过时段' || text === 'next') {
      skipToNextPeriod({ skipDayHook });
      return;
    }
    if (!text || text === '次日' || text === '明天') state.minutes = (Math.floor(state.minutes / 1440) + 1) * 1440 + rules().wake;
    else {
      const m = /^(\d{1,2})[:：](\d{2})$/.exec(text);
      if (!m) return;
      const hour = Number(m[1]), minute = Number(m[2]);
      if (hour > 23 || minute > 59) return;
      state.minutes = Math.floor(state.minutes / 1440) * 1440 + hour * 60 + minute;
    }
    state.frames = 0;
    publish(world.clock, state, !skipDayHook);
    if ($gameMap) $gameMap.requestRefresh();
  }

  function syncClockDay(day) {
    const world = config();
    if (!world) return;
    const state = clockState(world.clock);
    const curMin = ((state.minutes % 1440) + 1440) % 1440;
    const targetDay = Math.max(1, Math.floor(Number(day) || 1));
    state.minutes = (targetDay - 1) * 1440 + (rules().syncStart != null && (curMin < rules().wake || curMin >= rules().lighting.from) ? rules().syncStart : curMin);
    state.frames = 0;
    publish(world.clock, state, false);
    if ($gameMap) $gameMap.requestRefresh();
  }

  function activeSlotFor(actorId) {
    const world = config();
    const list = world?.schedules?.[actorId];
    if (!Array.isArray(list) || !list.length) return null;
    const minute = ((clockState(world.clock).minutes % 1440) + 1440) % 1440;
    return list.find(slot => inSlot(minute, slot.start, slot.end)) || null;
  }

  function nextSlotFor(actorId) {
    const world = config();
    const list = world?.schedules?.[actorId];
    if (!Array.isArray(list) || !list.length) return null;
    const minute = ((clockState(world.clock).minutes % 1440) + 1440) % 1440;
    const sorted = list.slice().sort((a, b) => a.start - b.start);
    return sorted.find(slot => slot.start > minute) || sorted[0] || null;
  }

  PluginManager.registerCommand('RpgStudio_WorldTime', '跳到', args => jumpClock(args.time));

  // ---------- 轻量级 2D 网格 BFS 寻路（严格遵守地图物理通行矩阵与事件避障） ----------
  const DIRS = [[0, 1, 2], [-1, 0, 4], [1, 0, 6], [0, -1, 8]];
  function nextStepToward(ev, tx, ty) {
    const sx = ev.x, sy = ev.y;
    if (sx === tx && sy === ty) return 0;
    const w = $gameMap.width(), h = $gameMap.height();
    if (tx < 0 || ty < 0 || tx >= w || ty >= h) return 0;
    const size = w * h;
    const firstDir = new Uint8Array(size);
    const visited = new Uint8Array(size);
    const queue = [sx, sy];
    visited[sy * w + sx] = 1;
    let head = 0, bestDir = 0, bestDist = Math.abs(tx - sx) + Math.abs(ty - sy);
    let steps = 0;
    while (head < queue.length && steps < 400) {
      const cx = queue[head++], cy = queue[head++];
      steps++;
      const curFirst = firstDir[cy * w + cx];
      for (let i = 0; i < 4; i++) {
        const dx = DIRS[i][0], dy = DIRS[i][1], d = DIRS[i][2];
        const nx = cx + dx, ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const ni = ny * w + nx;
        if (visited[ni]) continue;
        if (!$gameMap.isPassable(cx, cy, d)) continue;
        // 避开主角与其他同优先级静止 NPC（终点格允许靠近）
        const isGoal = nx === tx && ny === ty;
        if (!isGoal && $gamePlayer.pos(nx, ny)) continue;
        if (!isGoal && ev.isCollidedWithEvents(nx, ny)) continue;
        visited[ni] = 1;
        const fd = curFirst || d;
        firstDir[ni] = fd;
        if (isGoal) return fd;
        const dist = Math.abs(tx - nx) + Math.abs(ty - ny);
        if (dist < bestDist) { bestDist = dist; bestDir = fd; }
        queue.push(nx, ny);
      }
    }
    return bestDir;
  }

  function showBubble(ev, id) {
    if (!ev || !id) return;
    if (typeof $gameTemp?.requestBalloon === 'function') $gameTemp.requestBalloon(ev, id);
    else if (typeof ev.requestBalloon === 'function') ev.requestBalloon(id);
  }

  function floatLeaveHint(ev, text) {
    if (!text) return;
    if (window.$gameMap && window.RpgStudioStageFloat) {
      window.RpgStudioStageFloat(ev, text);
    }
  }

  // ---------- 世界时钟 HUD ----------
  function Window_RpgStudioClock() {
    this.initialize(...arguments);
  }
  Window_RpgStudioClock.prototype = Object.create(Window_Base.prototype);
  Window_RpgStudioClock.prototype.constructor = Window_RpgStudioClock;
  Window_RpgStudioClock.prototype.initialize = function() {
    const rich = config()?.hudDetail === true;
    const width = rich ? 312 : 268;
    const height = rich ? 84 : 76;
    Window_Base.prototype.initialize.call(this, new Rectangle(Graphics.boxWidth - width - 56, 6, width, height));
    this._label = '';
    this._rich = rich;
    this.opacity = 186;
  };
  Window_RpgStudioClock.prototype.refresh = function() {
    this.contents.clear();
    if (!this._rich) {
      this.contents.fontSize = 22;
      this.drawText(this._label, 0, 0, this.contentsWidth(), 'center');
      return;
    }
    const world = config();
    if (!world) return;
    const meta = clockMeta(world.clock, clockState(world.clock));
    const ls = typeof $gameMap?.rpgStudioLightStatus === 'function' ? $gameMap.rpgStudioLightStatus() : null;
    this.contents.fontSize = 20;
    this.changeTextColor('#ffffff');
    this.drawText(`第${meta.day}天 · ${meta.week} ${meta.timeText}`, 0, 0, this.contentsWidth(), 'center');
    this.contents.fontSize = 15;
    const subColor = ls?.source === 'indoor' ? '#ffe6a3' : ls?.source === 'flashlight' ? '#a6c6ff' : ls?.source === 'moonlight' ? '#b7d4ff' : meta.detail.color;
    this.changeTextColor(subColor);
    const lightTag = ls ? `${ls.icon} ${ls.label}` : String(config()?.hudLabel || $dataSystem?.gameTitle || '');
    const sub = lightTag ? `${meta.detail.label} · ${lightTag}` : meta.detail.label;
    this.drawText(sub, 0, 29, this.contentsWidth(), 'center');
    this.resetTextColor();
  };
  Window_RpgStudioClock.prototype.update = function() {
    Window_Base.prototype.update.call(this);
    const world = config();
    if (!world) { this.visible = false; return; }
    this.visible = true;
    const meta = clockMeta(world.clock, clockState(world.clock));
    const ls = typeof $gameMap?.rpgStudioLightStatus === 'function' ? $gameMap.rpgStudioLightStatus() : null;
    const key = this._rich ? `${meta.day}|${meta.timeText}|${meta.detail.label}|${ls ? ls.source + ':' + ls.label : ''}` : labelOf(world.clock, clockState(world.clock));
    if (key !== this._label) { this._label = key; this.refresh(); }
  };

  // ---------- 挂钩事件显隐：支持“到点先走向门口，再离开当前房间” ----------
  const eventConditions = Game_Event.prototype.meetsConditions;
  Game_Event.prototype.meetsConditions = function(page) {
    const world = config();
    const event = this.event();
    const marker = /<RpgStudioSchedule:(\d+)>/.exec(event?.note || '');
    const actorId = marker ? Number(marker[1]) : 0;
    const schedule = actorId && world?.schedules?.[actorId];
    const slots = schedule && schedule.filter(slot => slot.map === this._mapId && slot.event === this.eventId());
    if (slots && slots.length) {
      const minute = ((clockState(world.clock).minutes % 1440) + 1440) % 1440;
      const active = slots.find(slot => inSlot(minute, slot.start, slot.end));
      if (active) {
        if (this._wtSlot !== active) this._wtWpIdx = 0;
        this._wtLeftDone = false;
        this._wtSlot = active;
        this._wtLeaving = null;
        this._wtWasActive = true;
      } else {
        // 如果刚才还在地图上，而现在时段切换到了别的地图，先走到门口再离开！
        const prevSlot = this._wtSlot || slots[0];
        if (this._wtWasActive && prevSlot?.door && !this._wtLeftDone) {
          if (!this._wtLeaving) {
            const nextSlot = activeSlotFor(actorId);
            const nextName = nextSlot && $dataMapInfos?.[nextSlot.map]?.name || '';
            this._wtLeaving = {
              x: prevSlot.door.x,
              y: prevSlot.door.y,
              ticks: 0,
              announced: false,
              nextName,
            };
          }
          return eventConditions.apply(this, arguments);
        }
        this._wtWasActive = false;
        this._wtSlot = null;
        return false;
      }
    }
    return eventConditions.apply(this, arguments);
  };

  // ---------- 挂钩事件自主移动：房内多点巡逻 + 停留观望冒泡 + 换房走向门口 ----------
  const _evInit = Game_Event.prototype.initialize;
  Game_Event.prototype.initialize = function(mapId, eventId) {
    this._wtMoveTimer = 30 + ((eventId * 37) % 110);
    this._wtWpIdx = 0;
    this._wtLeaving = null;
    this._wtWasActive = false;
    this._wtLeftDone = false;
    this._wtStuck = 0;
    _evInit.call(this, mapId, eventId);
  };

  const _updateSelfMove = Game_Event.prototype.updateSelfMovement;
  Game_Event.prototype.updateSelfMovement = function() {
    // 1. 正在走去门口换房间
    if (this._wtLeaving) {
      if ($gameMap.isEventRunning() || $gameMessage.isBusy()) return;
      const lv = this._wtLeaving;
      if (!lv.announced) {
        lv.announced = true;
        showBubble(this, 3); // ♪ 动身气泡
        this.setMoveSpeed(3.6);
      }
      if (this.isMoving() || this.isJumping()) return;
      lv.ticks++;
      if ((this.x === lv.x && this.y === lv.y) || lv.ticks > 140) {
        this._wtLeaving = null;
        this._wtWasActive = false;
        this._wtLeftDone = true;
        this.refresh();
        return;
      }
      const d = nextStepToward(this, lv.x, lv.y);
      if (d) {
        this.moveStraight(d);
      } else {
        // 被人短暂堵住就稍等或直接靠近门口
        if (lv.ticks > 28) {
          this._wtLeaving = null;
          this._wtWasActive = false;
          this._wtLeftDone = true;
          this.refresh();
        }
      }
      return;
    }

    // 2. 房内自主巡逻 / 区域自由漫步（waypoints；slot.roam=true 时在各点之间随机乱转）
    const slot = this._wtSlot;
    const wps = slot?.waypoints;
    if (Array.isArray(wps) && wps.length && !this._locked) {
      if ($gameMap.isEventRunning() || $gameMessage.isBusy()) return;
      if (this.isMoving() || this.isJumping()) return;
      if (this._wtMoveTimer > 0) {
        this._wtMoveTimer--;
        return;
      }
      const pickNextIdx = curIdx => {
        if (!slot.roam || wps.length <= 1) return (curIdx + 1) % wps.length;
        const offset = 1 + Math.floor(Math.random() * (wps.length - 1));
        return (curIdx + offset) % wps.length;
      };
      const curIdx = ((this._wtWpIdx || 0) % wps.length + wps.length) % wps.length;
      const target = wps[curIdx];
      if (!target) return;
      if (this.x === target.x && this.y === target.y) {
        if (target.dir) this.setDirection(target.dir);
        else if (slot.roam) this.setDirection([2, 4, 6, 8][Math.floor(Math.random() * 4)]);
        if (target.balloon && Math.random() < (slot.roam ? 0.45 : 0.65)) showBubble(this, target.balloon);
        if (target.hop && Math.random() < 0.55) this.jump(0, 0);
        this._wtWpIdx = pickNextIdx(curIdx);
        const baseWait = Number(target.wait || (slot.roam ? 115 : 180));
        this._wtMoveTimer = Math.floor(baseWait * (slot.roam ? (0.4 + Math.random() * 0.55) : (0.55 + Math.random() * 0.4)));
        this._wtStuck = 0;
        return;
      }
      this.setMoveSpeed(slot.speed || 3);
      const d = nextStepToward(this, target.x, target.y);
      if (d) {
        this.moveStraight(d);
        this._wtMoveTimer = slot.roam ? 6 : 8;
        this._wtStuck = 0;
      } else {
        this._wtStuck = (this._wtStuck || 0) + 1;
        this._wtMoveTimer = slot.roam ? 28 : 45;
        if (this._wtStuck >= (slot.roam ? 3 : 4)) {
          this._wtWpIdx = pickNextIdx(curIdx);
          this._wtStuck = 0;
        }
      }
      return;
    }

    _updateSelfMove.call(this);
  };

  // 重置单图进入时的初始位置到当前时段首个 waypoint
  const setupMap = Game_Map.prototype.setup;
  Game_Map.prototype.setup = function(mapId) {
    const world = config();
    if (world) publish(world.clock, clockState(world.clock), false);
    setupMap.call(this, mapId);
    for (const ev of this.events()) {
      if (ev?._wtSlot?.waypoints?.length) {
        const wps = ev._wtSlot.waypoints;
        const pickIdx = ev._wtSlot.roam ? Math.floor(Math.random() * wps.length) : 0;
        const pick = wps[pickIdx];
        if (pick && !$gamePlayer.pos(pick.x, pick.y) && this.isPassable(pick.x, pick.y, 2)) {
          ev.locate(pick.x, pick.y);
          if (pick.dir) ev.setDirection(pick.dir);
          ev._wtWpIdx = (ev._wtSlot.roam && wps.length > 1)
            ? (pickIdx + 1 + Math.floor(Math.random() * (wps.length - 1))) % wps.length
            : (pickIdx + 1) % wps.length;
          ev._wtMoveTimer = ev._wtSlot.roam ? (10 + Math.floor(Math.random() * 28)) : (15 + Math.floor(Math.random() * 45));
        }
      }
    }
  };

  const startMap = Scene_Map.prototype.start;
  Scene_Map.prototype.start = function() {
    const world = config();
    if (world) publish(world.clock, clockState(world.clock), false);
    startMap.apply(this, arguments);
  };

  // ---------- 右上角「跳过至下个时间段」精致快捷按钮（支持鼠标点击 & 键盘 T 键） ----------
  function canQuickSkipOnMap() {
    if (!config() || !rules().quickSkip) return false;
    if (typeof Scene_Map === 'undefined' || !(SceneManager._scene instanceof Scene_Map)) return false;
    if (SceneManager.isSceneChanging()) return false;
    if ($gameMessage?.isBusy() || $gameMap?.isEventRunning() || $gamePlayer?.isTransferring()) return false;
    return true;
  }

  function Window_RpgStudioSkipTime() {
    this.initialize(...arguments);
  }
  Window_RpgStudioSkipTime.prototype = Object.create(Window_Base.prototype);
  Window_RpgStudioSkipTime.prototype.constructor = Window_RpgStudioSkipTime;
  Window_RpgStudioSkipTime.prototype.initialize = function() {
    const rich = config()?.hudDetail === true;
    const width = rich ? 312 : 268;
    const height = 48;
    const topY = rich ? 92 : 84;
    Window_Base.prototype.initialize.call(this, new Rectangle(Graphics.boxWidth - width - 56, topY, width, height));
    this._key = '';
    this._hovered = false;
    this.opacity = 186;
  };
  Window_RpgStudioSkipTime.prototype.isPointInside = function(px, py) {
    return this.visible && px >= this.x && px <= this.x + this.width && py >= this.y && py <= this.y + this.height;
  };
  Window_RpgStudioSkipTime.prototype.refresh = function() {
    this.contents.clear();
    const next = getNextPeriodInfo();
    if (!next) return;
    this.contents.fontSize = 15;
    this.changeTextColor(this._hovered ? '#ffe68c' : '#d8ebff');
    const prefix = next.isNextDay ? '⏭ 次日' : '⏭ 跳过';
    this.drawText(`${prefix} → ${next.timeText} ${next.label} [T]`, 0, -2, this.contentsWidth(), 'center');
    this.resetTextColor();
  };
  Window_RpgStudioSkipTime.prototype.update = function() {
    Window_Base.prototype.update.call(this);
    const world = config();
    if (!world) { this.visible = false; return; }
    this.visible = !$gameMessage?.isBusy();
    const hovered = this.isPointInside(TouchInput.x, TouchInput.y);
    if (hovered !== this._hovered) {
      this._hovered = hovered;
      this.opacity = hovered ? 236 : 186;
      this._key = '';
    }
    const next = getNextPeriodInfo();
    const key = next ? `${next.day}|${next.timeText}|${next.label}|${hovered ? 1 : 0}` : '';
    if (key !== this._key) { this._key = key; this.refresh(); }
    if (this.visible && TouchInput.isTriggered() && hovered && canQuickSkipOnMap()) {
      TouchInput.clear();
      skipToNextPeriod();
    }
  };

  if (typeof window !== 'undefined' && !window._rsWorldTimeSkipKeyBound) {
    window._rsWorldTimeSkipKeyBound = true;
    window.addEventListener('keydown', e => {
      if (e.repeat || e.ctrlKey || e.altKey || e.metaKey) return;
      const tag = (e.target && e.target.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 't' || e.key === 'T') {
        if (canQuickSkipOnMap()) {
          e.preventDefault();
          skipToNextPeriod();
        }
      }
    });
  }

  const createDisplay = Scene_Map.prototype.createDisplayObjects;
  Scene_Map.prototype.createDisplayObjects = function() {
    createDisplay.apply(this, arguments);
    this._rpgStudioClockWindow = new Window_RpgStudioClock();
    this.addWindow(this._rpgStudioClockWindow);
    if (config() && rules().quickSkip) {
      this._rpgStudioSkipWindow = new Window_RpgStudioSkipTime();
      this.addWindow(this._rpgStudioSkipWindow);
    }
  };

  const isMapTouchOk = Scene_Map.prototype.isMapTouchOk;
  Scene_Map.prototype.isMapTouchOk = function() {
    if (this._rpgStudioSkipWindow?.isPointInside?.(TouchInput.x, TouchInput.y)) return false;
    if (this._rpgStudioClockWindow && this._rpgStudioClockWindow.visible &&
      TouchInput.x >= this._rpgStudioClockWindow.x && TouchInput.x <= this._rpgStudioClockWindow.x + this._rpgStudioClockWindow.width &&
      TouchInput.y >= this._rpgStudioClockWindow.y && TouchInput.y <= this._rpgStudioClockWindow.y + this._rpgStudioClockWindow.height) {
      return false;
    }
    return isMapTouchOk.apply(this, arguments);
  };

  // ---------- 通用现实彩蛋引擎：NPC 原地循环喊话 (<RpgStudioChant:台词|间隔>) + 周围 N 格 NPC 自动附和 (<RpgStudioAuraReact:格数|台词|冷却> + 可选 <RpgStudioAuraPool:台词*权重;;...>) ----------
  const CHANT_RE = /<RpgStudioChant:([^>]+)>/i;
  const AURA_RE = /<RpgStudioAuraReact:([^>]+)>/i;
  const AURA_POOL_RE = /<RpgStudioAuraPool:([^>]+)>/i;

  function parseChantSpec(ev) {
    if (!ev || typeof ev.event !== 'function') return null;
    if (ev._rsChantSpec !== undefined) return ev._rsChantSpec;
    const note = String(ev.event()?.note || '');
    const m = CHANT_RE.exec(note);
    if (!m) { ev._rsChantSpec = null; return null; }
    const parts = m[1].split('|').map(s => s.trim());
    const lines = String(parts[0] || '').split(';;').map(s => s.trim()).filter(Boolean);
    const interval = Math.max(90, Number(parts[1]) || 220);
    const offset = parts[2] !== undefined && parts[2] !== '' ? Math.max(10, Number(parts[2]) || 32) : 32;
    ev._rsChantSpec = lines.length ? { lines, text: lines[0], interval, offset } : null;
    return ev._rsChantSpec;
  }

  function parseAuraSpec(ev) {
    if (!ev || typeof ev.event !== 'function') return null;
    if (ev._rsAuraSpec !== undefined) return ev._rsAuraSpec;
    const note = String(ev.event()?.note || '');
    const m = AURA_RE.exec(note);
    if (!m) { ev._rsAuraSpec = null; return null; }
    const parts = m[1].split('|').map(s => s.trim());
    const radius = Math.max(1, Number(parts[0]) || 10);
    // 优先读取独立加权池 <RpgStudioAuraPool:台词*权重;;...>，向后兼容直接写在 AuraReact 第二段
    const pm = AURA_POOL_RE.exec(note);
    const poolStr = pm ? pm[1] : String(parts[1] || '');
    const rawPool = poolStr.split(';;').map(s => s.trim()).filter(Boolean);
    const entries = [];
    for (const item of rawPool) {
      const wm = /^(.*?)\*(\d+(?:\.\d+)?)$/.exec(item);
      if (wm) {
        const txt = wm[1].trim();
        const w = Math.max(0.01, Number(wm[2]) || 1);
        if (txt) entries.push({ text: txt, weight: w });
      } else {
        entries.push({ text: item, weight: 1 });
      }
    }
    const totalWeight = entries.reduce((sum, e) => sum + e.weight, 0);
    const cooldown = Math.max(180, Number(parts[2]) || 600);
    ev._rsAuraSpec = entries.length ? { radius, text: entries[0].text, entries, totalWeight, cooldown } : null;
    return ev._rsAuraSpec;
  }

  function pickWeightedAuraText(aura) {
    if (!aura || !aura.entries || !aura.entries.length) return '';
    if (aura.entries.length === 1) return aura.entries[0].text;
    let r = Math.random() * aura.totalWeight;
    for (const e of aura.entries) {
      r -= e.weight;
      if (r <= 0) return e.text;
    }
    return aura.entries[aura.entries.length - 1].text;
  }

  // ---------- 玩家可自由编辑的 NPC 随机语录词库（文件由工程配置 rpgStudioNpcMemes.file 指定） ----------
  const npcMemeState = {
    loaded: false,
    loading: false,
    reqId: 0,
    promise: null,
    lines: [],
    source: '',
    lastLine: '',
    timer: 70,
  };

  function parseMemeText(raw) {
    return String(raw || '')
      .replace(/^\uFEFF/, '')
      .split(/\r?\n/)
      .map(s => s.trim())
      .filter(s => s && !s.startsWith('#') && !s.startsWith('//'));
  }

  function loadNpcMemes(force = false) {
    if (!force && npcMemeState.loading && npcMemeState.promise) return npcMemeState.promise;
    if (!force && npcMemeState.loaded) return Promise.resolve(npcMemeState.lines);
    const cfg = $dataSystem?.rpgStudioNpcMemes;
    if (!cfg?.file || cfg.enabled === false) {
      npcMemeState.loaded = true;
      npcMemeState.loading = false;
      npcMemeState.lines = [];
      return Promise.resolve([]);
    }
    const candidates = [String(cfg.file)];

    const myReq = ++npcMemeState.reqId;
    npcMemeState.loading = true;
    const tryNext = idx => {
      if (myReq !== npcMemeState.reqId) return Promise.resolve(npcMemeState.lines);
      if (idx >= candidates.length) {
        npcMemeState.loading = false;
        npcMemeState.loaded = true;
        return Promise.resolve(npcMemeState.lines);
      }
      const rel = candidates[idx];
      // 优先尝试 NW.js 本地文件直读（离线打包 exe 场景），浏览器/试玩模式走 fetch 无缓存读取
      if (typeof Utils !== 'undefined' && Utils.isNwjs && Utils.isNwjs()) {
        try {
          const fs = require('fs');
          const path = require('path');
          const full = path.join(path.dirname(process.mainModule.filename), rel);
          if (fs.existsSync(full)) {
            npcMemeState.lines = parseMemeText(fs.readFileSync(full, 'utf8'));
            npcMemeState.source = rel;
            npcMemeState.loading = false;
            npcMemeState.loaded = true;
            return Promise.resolve(npcMemeState.lines);
          }
        } catch { }
      }
      const url = encodeURI(rel) + '?t=' + Date.now() + '_' + myReq;
      return fetch(url, { cache: 'no-store' })
        .then(r => (r.ok ? r.text() : Promise.reject(new Error('HTTP ' + r.status))))
        .then(text => {
          if (myReq !== npcMemeState.reqId) return npcMemeState.lines;
          const parsed = parseMemeText(text);
          if (parsed.length) {
            npcMemeState.lines = parsed;
            npcMemeState.source = rel;
            npcMemeState.loading = false;
            npcMemeState.loaded = true;
            return parsed;
          }
          return tryNext(idx + 1);
        })
        .catch(() => tryNext(idx + 1));
    };
    const p = tryNext(0);
    npcMemeState.promise = p;
    return p;
  }

  function pickRandomMemeLine() {
    const lines = npcMemeState.lines;
    if (!lines.length) return '';
    if (lines.length === 1) return lines[0];
    let pick = lines[Math.floor(Math.random() * lines.length)];
    if (pick === npcMemeState.lastLine) {
      pick = lines[(lines.indexOf(pick) + 1 + Math.floor(Math.random() * (lines.length - 1))) % lines.length];
    }
    npcMemeState.lastLine = pick;
    return pick;
  }

  // ---------- 联动人物菜单的「主要人物 / NPC」分类（主要人物绝不喊游戏外玩梗台词） ----------
  const peopleMetaState = {
    loaded: false,
    loading: false,
    reqId: 0,
    promise: null,
    items: null,
  };

  function loadPeopleMeta(force = false) {
    if (!force && peopleMetaState.loading && peopleMetaState.promise) return peopleMetaState.promise;
    if (!force && peopleMetaState.loaded) return Promise.resolve(peopleMetaState.items);
    const myReq = ++peopleMetaState.reqId;
    peopleMetaState.loading = true;
    const finish = items => {
      if (myReq !== peopleMetaState.reqId) return peopleMetaState.items;
      peopleMetaState.items = items && typeof items === 'object' ? items : {};
      peopleMetaState.loading = false;
      peopleMetaState.loaded = true;
      return peopleMetaState.items;
    };
    if (typeof Utils !== 'undefined' && Utils.isNwjs && Utils.isNwjs()) {
      try {
        const fs = require('fs');
        const path = require('path');
        const full = path.join(path.dirname(process.mainModule.filename), 'rpgstudio.json');
        if (fs.existsSync(full)) {
          const parsed = JSON.parse(fs.readFileSync(full, 'utf8'));
          return Promise.resolve(finish(parsed?.settings?.peopleMeta?.items || {}));
        }
      } catch { }
    }
    const p = fetch('rpgstudio.json?t=' + Date.now() + '_' + myReq, { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : null))
      .then(data => finish(data?.settings?.peopleMeta?.items || {}))
      .catch(() => finish({}));
    peopleMetaState.promise = p;
    return p;
  }

  function getMainActorSets() {
    const mainIds = new Set();
    const explicitNpcIds = new Set();
    const items = peopleMetaState.items;
    if (items && typeof items === 'object') {
      for (const [k, v] of Object.entries(items)) {
        const m = /^a(\d+)$/.exec(k);
        if (!m || !v) continue;
        const id = Number(m[1]);
        if (v.role === 'main') mainIds.add(id);
        else if (v.role === 'npc') explicitNpcIds.add(id);
      }
    }
    const cfgEx = $dataSystem?.rpgStudioNpcMemes?.excludeActorIds;
    if (Array.isArray(cfgEx)) {
      for (const id of cfgEx) {
        const n = Number(id);
        if (n > 0 && !explicitNpcIds.has(n)) mainIds.add(n);
      }
    }
    const mainChars = new Set();
    const looksMap = $dataSystem?.rpgStudioActorLooks || {};
    for (const id of mainIds) {
      const actor = Array.isArray($dataActors) ? $dataActors[id] : null;
      if (actor && actor.characterName) mainChars.add(String(actor.characterName));
      const looks = looksMap[id] || looksMap[String(id)];
      if (Array.isArray(looks)) {
        for (const lk of looks) {
          if (lk && lk.characterName) mainChars.add(String(lk.characterName));
        }
      }
    }
    return { mainIds, explicitNpcIds, mainChars };
  }

  function isMainCharacterEvent(ev) {
    if (!ev || typeof ev.event !== 'function') return false;
    const note = String(ev.event()?.note || '');
    const { mainIds, explicitNpcIds, mainChars } = getMainActorSets();
    const sm = /<RpgStudioSchedule:(\d+)>/i.exec(note);
    if (sm) {
      const aid = Number(sm[1]);
      if (mainIds.has(aid)) return true;
      if (explicitNpcIds.has(aid)) return false;
    }
    // 标记了工程角色编号的剧情 NPC 事件，未显式标为 NPC 时默认视作主要角色。
    if (/<RpgStudioNpc:/i.test(note)) return true;
    const ch = ev.characterName ? String(ev.characterName() || '') : '';
    if (ch && mainChars.has(ch)) return true;
    return false;
  }

  function isAmbientNpcEvent(ev) {
    return isLivingNpcEvent(ev) && !isMainCharacterEvent(ev);
  }

  function updateRandomNpcMemes(map) {
    if (!map || !window.RpgStudioStageFloat) return;
    if (!$dataSystem.rpgStudioNpcMemes?.file || $dataSystem.rpgStudioNpcMemes.enabled === false) return;
    if (!npcMemeState.loaded && !npcMemeState.loading) {
      loadNpcMemes(false);
      return;
    }
    if (!peopleMetaState.loaded && !peopleMetaState.loading) {
      loadPeopleMeta(false);
      return;
    }
    if (!peopleMetaState.loaded) return;
    if (!npcMemeState.lines.length) return;
    const events = map.events();
    if (!events || !events.length) return;

    // 递减各 NPC 独立冒泡冷却
    for (const ev of events) {
      if (ev && ev._rsMemeCooldown > 0) ev._rsMemeCooldown--;
    }

    if (npcMemeState.timer > 0) {
      npcMemeState.timer--;
      return;
    }

    const px = $gamePlayer ? $gamePlayer.x : 0;
    const py = $gamePlayer ? $gamePlayer.y : 0;
    const candidates = [];
    for (const ev of events) {
      if (!isAmbientNpcEvent(ev)) continue;
      if (parseChantSpec(ev)) continue;
      if (ev._rsMemeCooldown > 0) continue;
      if (hasActiveSpeechBubble(ev, '')) continue;
      const dist = Math.max(Math.abs(ev.x - px), Math.abs(ev.y - py));
      if (dist <= 16) candidates.push(ev);
    }

    if (candidates.length) {
      const chosen = candidates[Math.floor(Math.random() * candidates.length)];
      const line = pickRandomMemeLine();
      if (line && emitNpcSpeech(chosen, line)) {
        chosen._rsMemeCount = (chosen._rsMemeCount || 0) + 1;
        chosen._rsLastMeme = line;
        chosen._rsMemeCooldown = 660 + Math.floor(Math.random() * 240);
      }
    }
    npcMemeState.timer = 150 + Math.floor(Math.random() * 110);
  }

  const NON_NPC_CHAR_RE = /(?:^!|^(?:\$)?(?:fx_|obj_|prop_|item_|door|chest|crystal|flame|switch|sign|light|spark|vehicle|boat|ship|airship))/i;
  const NON_NPC_NOTE_RE = /<(?:RpgStudioNoMeme|RpgStudioNoAura|RpgStudioObject|RpgStudioProp)\b/i;
  const NON_NPC_NAME_RE = /(?:开关|电闸|灯控|纸箱|宝箱|箱子|入口|出口|传送|告示|招牌|牌子|黑板|书架|课桌|讲台|售货机|路灯|道具|拾取|展品|雕像|模型)/;

  function isVisibleNpcEvent(ev) {
    if (!ev || ev._erased || ev.isTransparent?.()) return false;
    if (typeof ev.tileId === 'function' && ev.tileId() > 0) return false;
    if (!ev.characterName || !ev.characterName()) return false;
    if (ev._wtLeaving) return false;
    return true;
  }

  function isLivingNpcEvent(ev) {
    if (!isVisibleNpcEvent(ev)) return false;
    const ch = String(ev.characterName() || '');
    // RPG Maker 标准：以 ! 开头的行走图（如 !$fx_switch 开关、!Door 门、!Chest 宝箱、!$obj_xxx 摆件）一律是地图物件/特效，绝非活人 NPC
    if (typeof ImageManager !== 'undefined' && typeof ImageManager.isObjectCharacter === 'function' && ImageManager.isObjectCharacter(ch)) return false;
    if (NON_NPC_CHAR_RE.test(ch)) return false;
    const note = String(ev.event()?.note || '');
    if (NON_NPC_NOTE_RE.test(note)) return false;
    const isMarkedPerson = /<(?:RpgStudioSchedule|RpgStudioNpc)\b/i.test(note);
    if (!isMarkedPerson) {
      const name = String(ev.event()?.name || '');
      if (NON_NPC_NAME_RE.test(name)) return false;
    }
    return true;
  }

  function hasActiveSpeechBubble(ev, text) {
    const list = $gameTemp?._rsFloats;
    if (!Array.isArray(list)) return false;
    const eid = ev.eventId();
    return list.some(f => f && f.speech && (f.ref?.e === eid || (f.ref?.kind === 'event' && f.ref.id === eid)) && (!text || f.text === text) && (f.life - f.t) > 22);
  }

  function emitNpcSpeech(ev, text) {
    if (!ev || !text || !window.RpgStudioStageFloat) return false;
    if (hasActiveSpeechBubble(ev, text)) return false;
    window.RpgStudioStageFloat(ev, text, true);
    return true;
  }

  function updateAmbientChantsAndAuras(map) {
    if (!map || !window.RpgStudioStageFloat) return;
    const events = map.events();
    if (!events || !events.length) return;
    const px = $gamePlayer ? $gamePlayer.x : 0;
    const py = $gamePlayer ? $gamePlayer.y : 0;

    for (const ev of events) {
      if (!isVisibleNpcEvent(ev)) continue;

      // 1. 原地循环喊话（支持单句或 ;; 分隔多句轮播）
      const chant = parseChantSpec(ev);
      if (chant) {
        if (ev._rsChantTimer === undefined) ev._rsChantTimer = chant.offset;
        if (ev._rsChantTimer > 0) ev._rsChantTimer--;
        const nearPlayer = Math.max(Math.abs(ev.x - px), Math.abs(ev.y - py)) <= 26;
        if (nearPlayer && ev._rsChantTimer <= 0 && !hasActiveSpeechBubble(ev, '')) {
          const lineIdx = (ev._rsChantCount || 0) % chant.lines.length;
          const lineText = chant.lines[lineIdx];
          if (emitNpcSpeech(ev, lineText)) {
            ev._rsChantCount = (ev._rsChantCount || 0) + 1;
            if (!ev.isMoving() && !ev.isJumping() && ev._rsChantCount % 2 === 1) {
              ev.jump(0, 0);
            }
            ev._rsChantTimer = chant.interval;
          }
        }
      }

      // 2. 周围 N 格普通 NPC 自动附和（自动过滤死物件/开关/道具/主要人物/专职喊话 NPC/展品模型）
      const aura = parseAuraSpec(ev);
      if (aura) {
        const srcKey = 'a_' + ev.eventId();
        for (const other of events) {
          if (other === ev || !isAmbientNpcEvent(other) || parseChantSpec(other)) continue;
          other._rsAuraMem ||= {};
          const mem = (other._rsAuraMem[srcKey] ||= { inside: false, cooldown: 0, pending: 0 });
          if (mem.cooldown > 0) mem.cooldown--;

          const dist = Math.max(Math.abs(other.x - ev.x), Math.abs(other.y - ev.y));
          const nowInside = dist <= aura.radius;

          if (nowInside) {
            if (!mem.inside) {
              mem.inside = true;
              // 刚踏入周围 N 格：若未在短防抖期内则立即排期附和
              if (mem.cooldown <= Math.max(0, aura.cooldown - 200) && mem.pending <= 0) {
                mem.pending = 4 + ((other.eventId() * 7) % 16);
              }
            } else if (mem.cooldown <= 0 && mem.pending <= 0) {
              // 一直在范围内游荡：冷却后再次感叹附和
              mem.pending = 12 + ((other.eventId() * 11) % 28);
            }

            if (mem.pending > 0) {
              mem.pending--;
              if (mem.pending === 0) {
                const chosenLine = pickWeightedAuraText(aura);
                if (chosenLine && !hasActiveSpeechBubble(other, '') && emitNpcSpeech(other, chosenLine)) {
                  other._rsAuraReactCount = (other._rsAuraReactCount || 0) + 1;
                  other._rsLastAuraText = chosenLine;
                  mem.cooldown = aura.cooldown;
                } else {
                  mem.pending = 20;
                }
              }
            }
          } else {
            mem.inside = false;
            mem.pending = 0;
          }
        }
      }
    }
  }

  const updateMap = Game_Map.prototype.update;
  Game_Map.prototype.update = function(sceneActive) {
    const world = config();
    if (world && sceneActive && !$gameMessage.isBusy() && !this.isEventRunning() && !$gamePlayer.isTransferring()) {
      const state = clockState(world.clock);
      state.frames++;
      if (state.frames >= Math.max(15, Math.round(world.clock.secondsPerMinute * 60))) {
        state.frames = 0;
        state.minutes++;
        const nextMin = ((state.minutes % 1440) + 1440) % 1440;
        publish(world.clock, state, true);
        const lighting = rules().lighting;
        if (lighting.nightOnly && nextMin === lighting.dawn) this.rpgStudioResetRoomLights?.();
        if (lighting.npcLights && nextMin === lighting.night) {
          const st = this.rpgStudioLightStatus?.();
          const npc = this.events().find(e => e?._wtSlot && !e._wtLeaving && !e._erased && e.page());
          if (st?.hasIndoor && !st.roomLightsOn && npc && this.rpgStudioSetRoomLights(true, false).ok) {
            showBubble(npc, 9);
            if (lighting.npcText) floatLeaveHint(npc, lighting.npcText);
          }
        }
        if (lighting.blackout && nextMin === lighting.from && lighting.notice && this.rpgStudioLightStatus?.().hasIndoor) {
          window.RpgStudioStageFloat?.(null, lighting.notice);
        }
        this.requestRefresh();
      }
    }
    if (sceneActive && !$gameMessage.isBusy() && !this.isEventRunning() && !$gamePlayer.isTransferring()) {
      updateAmbientChantsAndAuras(this);
      updateRandomNpcMemes(this);
    }
    updateMap.apply(this, arguments);
  };

  // 每次进入地图自动热重载一次玩家可编辑的 txt 语录词库和主要人物列表（改完切图或刷新即刻生效）
  const _setupMapMemes = Game_Map.prototype.setup;
  Game_Map.prototype.setup = function(mapId) {
    _setupMapMemes.call(this, mapId);
    npcMemeState.timer = 65;
    if ($dataSystem.rpgStudioNpcMemes?.file && $dataSystem.rpgStudioNpcMemes.enabled !== false) {
      loadNpcMemes(true);
      loadPeopleMeta(true);
    }
  };

  // 暴露全局时钟与日程查询 API（供编辑器预览、工程插件与事件脚本调用）
  window.RpgStudioWorldTime = {
    getClockInfo: () => {
      const world = config();
      return world ? clockMeta(world.clock, clockState(world.clock)) : null;
    },
    getNextPeriodInfo,
    skipToNextPeriod,
    get PERIOD_STOPS() { return rules().periods; },
    jumpClock,
    syncClockDay,
    activeSlotFor,
    nextSlotFor,
    periodOf,
    detailedPeriodOf,
    reloadNpcMemes: () => Promise.all([loadNpcMemes(true), loadPeopleMeta(true)]).then(([lines]) => lines),
    getNpcMemes: () => ({ source: npcMemeState.source, loaded: npcMemeState.loaded, lines: npcMemeState.lines.slice() }),
    parseAuraSpec,
    pickWeightedAuraText,
    isLivingNpcEvent,
    isMainCharacterEvent,
    isAmbientNpcEvent,
  };
})();
