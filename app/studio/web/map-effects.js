/*:
 * @target MZ
 * @plugindesc rpgStudio 地图通行、高低差、天气和照明（MV / MZ）
 * @help 请在 rpgStudio 的地图页中编辑通行、玩家行走层、高低差、天气和照明。
 */
'use strict';
(() => {
  const MAX_LEVEL = 8;
  const DIRECTIONS = [0, 2, 4, 6, 8]; // 台阶箭头从低处指向高处
  const CODES = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghi';
  const PASSAGE = { DEFAULT: 0, OPEN: 1, BLOCKED: 2 };
  const PASSAGE_CODES = '012';
  const WEATHER_TYPES = ['inherit', 'none', 'rain', 'storm', 'snow'];
  const LIGHT_MODES = ['circle', 'flashlight', 'window'];
  const DAYLIGHT_MODES = ['off', 'indoor', 'outdoor', 'dim', 'night'];
  const LIGHT_SCHEDULES = ['always', 'day', 'dusk', 'night'];
  const LIGHT_ROLES = ['general', 'indoor', 'emergency'];
  const LIGHT_ANGLES = { 2: Math.PI / 2, 4: Math.PI, 6: 0, 8: -Math.PI / 2 };
  const LIGHT_MAX_RADIUS = 256;
  const LIGHT_DEFAULT_ANGLE = 60;
  const LIGHT_COLOR_RE = /^#[0-9a-f]{6}$/i;
  const validDaylight = mode => DAYLIGHT_MODES.includes(mode);
  const readDaylight = map => (validDaylight(map?.rpgStudioDaylight) ? map.rpgStudioDaylight : 'off');
  const validLightSchedule = schedule => schedule == null || LIGHT_SCHEDULES.includes(schedule);
  const validLightRole = role => role == null || LIGHT_ROLES.includes(role);
  const validLightColor = color => color == null || color === '' || (typeof color === 'string' && LIGHT_COLOR_RE.test(color));
  const LAYER_COUNT = 4;
  const LAYER_NAME_LIMIT = 24;
  const validWalkLayer = n => Number.isInteger(n) && n >= 0 && n <= LAYER_COUNT;
  const readWalkLayer = map => validWalkLayer(map?.rpgStudioWalkLayer) ? map.rpgStudioWalkLayer : 0;
  const cleanLayerName = value => String(value ?? '').replace(/[\r\n\t<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, LAYER_NAME_LIMIT);
  const normalizeLayerNames = names => Array.from({ length: LAYER_COUNT }, (_, i) => cleanLayerName(Array.isArray(names) ? names[i] : ''));
  const readLayerNames = map => normalizeLayerNames(map?.rpgStudioLayerNames);
  function layerLabel(layer, names) {
    const n = Number(layer);
    if (!(n >= 1 && n <= LAYER_COUNT)) return '第 ' + layer + ' 层';
    const note = cleanLayerName(Array.isArray(names) ? names[n - 1] : '');
    return note ? `第 ${n} 层 · ${note}` : `第 ${n} 层`;
  }
  const terrainTag = () => /(?:\r?\n)?<RpgStudioTerrain:(\d+):([0-9A-Za-i]+)>/g;
  const passageTag = () => /(?:\r?\n)?<RpgStudioPassage:(\d+):([012]+)>/g;
  const weatherTag = () => /(?:\r?\n)?<RpgStudioWeather:(none|rain|storm|snow),(\d+),(\d+)>/g;
  const level = v => Math.floor(v / DIRECTIONS.length);
  const direction = v => DIRECTIONS[v % DIRECTIONS.length];
  const cell = (height, stair) => height * DIRECTIONS.length + DIRECTIONS.indexOf(stair);
  const validCell = v => Number.isInteger(v) && v >= 0 && v < CODES.length;
  const validPassage = v => Number.isInteger(v) && v >= PASSAGE.DEFAULT && v <= PASSAGE.BLOCKED;
  const edgePassable = (from, to, d) => {
    const rise = level(to) - level(from);
    return rise === 0 || (rise === 1 && direction(from) === d) || (rise === -1 && direction(to) === 10 - d);
  };

  function readGrid(tag, codes, width, height, targetWidth = width, targetHeight = height) {
    if (!tag) return [];
    const sourceWidth = Number(tag[1]);
    if (!Number.isInteger(sourceWidth) || sourceWidth < 1 || sourceWidth > 256) return [];
    const data = new Array(targetWidth * targetHeight).fill(0);
    for (let i = 0; i < tag[2].length; i++) {
      const x = i % sourceWidth, y = Math.floor(i / sourceWidth);
      if (y >= Math.min(height, targetHeight)) break;
      if (x < Math.min(width, targetWidth)) data[y * targetWidth + x] = codes.indexOf(tag[2][i]);
    }
    return data;
  }
  const readTerrain = (note, width, height, targetWidth, targetHeight) => readGrid(terrainTag().exec(note || ''), CODES, width, height, targetWidth, targetHeight);
  const readPassage = (note, width, height) => readGrid(passageTag().exec(note || ''), PASSAGE_CODES, width, height);
  const passageByMap = new WeakMap();
  function passageAt(map, x, y) {
    if (!map || x < 0 || y < 0 || x >= map.width || y >= map.height) return PASSAGE.DEFAULT;
    let cached = passageByMap.get(map);
    if (!cached || cached.note !== map.note || cached.width !== map.width || cached.height !== map.height) {
      const { note, width, height } = map;
      cached = { note, width, height, data: readPassage(note, width, height) };
      passageByMap.set(map, cached);
    }
    return cached.data[y * map.width + x] ?? PASSAGE.DEFAULT;
  }
  // 图块事件仍按引擎规则优先。选中行走层后，更高的地图图块纯粹用于遮挡。
  function walkTileFlag(map, flags, x, y, eventTiles = []) {
    for (const tile of eventTiles) {
      const flag = flags[tile] || 0;
      if (!(flag & 0x10)) return flag;
    }
    const start = (readWalkLayer(map) || LAYER_COUNT) - 1;
    for (let z = start; z >= 0; z--) {
      const tile = map.data?.[(z * map.height + y) * map.width + x] || 0;
      if (!tile && z > 0) continue;
      const flag = flags[tile] || 0;
      if (!(flag & 0x10)) return flag;
    }
  }
  function readWeather(note) {
    const tag = weatherTag().exec(note || '');
    return tag ? { type: tag[1], power: Math.max(1, Math.min(Number(tag[2]), 9)), frames: Math.min(Number(tag[3]), 600) }
      : { type: 'inherit', power: 5, frames: 60 };
  }
  function withTag(note, pattern, tag) {
    const plain = (note || '').replace(pattern, '');
    return tag ? plain + (plain ? '\n' : '') + tag : plain;
  }
  function writeGrid(note, pattern, name, codes, width, data) {
    const encoded = data.map(v => codes[v]).join('').replace(/0+$/, '');
    return withTag(note, pattern, encoded ? `<${name}:${width}:${encoded}>` : '');
  }
  const writeTerrain = (note, width, data) => writeGrid(note, terrainTag(), 'RpgStudioTerrain', CODES, width, data);
  const writePassage = (note, width, data) => writeGrid(note, passageTag(), 'RpgStudioPassage', PASSAGE_CODES, width, data);
  function writeWeather(note, { type, power, frames }) {
    return withTag(note, weatherTag(), type === 'inherit' ? '' : `<RpgStudioWeather:${type},${power},${frames}>`);
  }
  const mapNote = note => (note || '').replace(terrainTag(), '').replace(passageTag(), '').replace(weatherTag(), '');
  function writeMapNote(note, text) {
    const tags = [...(note || '').matchAll(terrainTag()), ...(note || '').matchAll(passageTag()), ...(note || '').matchAll(weatherTag())];
    tags.sort((a, b) => a.index - b.index);
    return [mapNote(text), ...tags.map(m => m[0].trimStart())].filter(Boolean).join('\n');
  }

  const lightKey = light => light.target === 'player' ? 'player' : light.x + ',' + light.y;
  const validLightRange = (radius, angle = LIGHT_DEFAULT_ANGLE) =>
    Number.isFinite(radius) && Number.isInteger(radius * 2) && radius >= .5 && radius <= LIGHT_MAX_RADIUS &&
    Number.isInteger(angle) && angle >= 1 && angle <= 360;
  function validLight(light, width, height) {
    if (!light || !LIGHT_MODES.includes(light.mode) || !validLightRange(light.radius, light.angle ?? LIGHT_DEFAULT_ANGLE)) return false;
    if (light.brightness != null && (!Number.isInteger(light.brightness) || light.brightness < 1 || light.brightness > 100)) return false;
    if (light.enabled != null && typeof light.enabled !== 'boolean') return false;
    if (!validLightColor(light.color) || !validLightSchedule(light.schedule) || !validLightRole(light.role)) return false;
    return light.target === 'player' || (light.target === 'tile' &&
      Number.isInteger(light.x) && light.x >= 0 && light.x < width &&
      Number.isInteger(light.y) && light.y >= 0 && light.y < height &&
      [2, 4, 6, 8].includes(light.direction) &&
      (light.layer == null || (Number.isInteger(light.layer) && light.layer >= 0 && light.layer <= 4)) &&
      (light.interact == null || typeof light.interact === 'boolean'));
  }
  function normalizeLight({ target, x, y, mode, radius, angle, direction, brightness, enabled, layer, interact, color, schedule, role }) {
    const light = { target, mode, radius, brightness: brightness ?? 100, enabled: enabled ?? true };
    if (angle != null && angle !== LIGHT_DEFAULT_ANGLE) light.angle = angle;
    const normColor = typeof color === 'string' ? color.toLowerCase() : '';
    if (normColor && normColor !== '#ffffff' && LIGHT_COLOR_RE.test(normColor)) light.color = normColor;
    if (schedule && schedule !== 'always' && LIGHT_SCHEDULES.includes(schedule)) light.schedule = schedule;
    if (role && role !== 'general' && LIGHT_ROLES.includes(role)) light.role = role;
    return target === 'player' ? light : { ...light, x, y, direction, layer: layer ?? 0, interact: interact ?? true };
  }
  function readForeground(map) {
    if (!map || !Array.isArray(map.rpgStudioForeground)) return [];
    const list = [];
    for (const item of map.rpgStudioForeground) {
      if (!item || typeof item.image !== 'string' || !item.image.trim()) continue;
      const x = Number(item.x) || 0, y = Number(item.y) || 0;
      const width = Math.max(1, Number(item.width) || 1), height = Math.max(1, Number(item.height) || 1);
      const fadeAlpha = Math.max(0.05, Math.min(0.95, Number(item.fadeAlpha ?? 0.34)));
      const z = Number.isFinite(Number(item.z)) ? Number(item.z) : 5;
      list.push({ image: item.image.trim(), x, y, width, height, fadeAlpha, z });
    }
    return list;
  }
  function readLights(map) {
    if (!map) return [];
    if (Array.isArray(map.rpgStudioLights)) return map.rpgStudioLights
      .filter(light => validLight(light, map.width, map.height)).map(normalizeLight);
    const light = { target: 'player', mode: map.rpgStudioLightMode === 'flashlight' ? 'flashlight' : 'circle', radius: map.rpgStudioLightRadius };
    return validLight(light, map.width, map.height) ? [normalizeLight(light)] : [];
  }
  function lightShape(ctx, x, y, radius, mode, direction, aperture = LIGHT_DEFAULT_ANGLE) {
    if (mode === 'window') {
      const ang = LIGHT_ANGLES[direction] || 0;
      const halfW = radius * Math.max(0.28, Math.min(1.2, (aperture || LIGHT_DEFAULT_ANGLE) / 90));
      const farW = halfW * 1.24;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.moveTo(0, -halfW * 0.72);
      ctx.lineTo(radius, -farW);
      ctx.lineTo(radius, farW);
      ctx.lineTo(0, halfW * 0.72);
      ctx.closePath();
      ctx.restore();
      return;
    }
    const beam = mode === 'flashlight' && aperture < 360;
    const angle = LIGHT_ANGLES[direction] || 0;
    const half = aperture * Math.PI / 360;
    ctx.beginPath();
    if (beam) ctx.moveTo(x, y);
    ctx.arc(x, y, radius, beam ? angle - half : 0, beam ? angle + half : Math.PI * 2);
    ctx.closePath();
  }
  function lightStamp(radius, mode, angle) {
    const canvas = document.createElement('canvas');
    const center = Math.ceil(radius * 1.16 + 4);
    canvas.width = canvas.height = center * 2;
    const ctx = canvas.getContext('2d');
    const fade = ctx.createRadialGradient(center, center, radius * .6, center, center, radius);
    fade.addColorStop(0, '#000');
    fade.addColorStop(1, 'rgba(0,0,0,0)');
    if (mode === 'flashlight') {
      ctx.shadowColor = 'rgba(0,0,0,.8)';
      ctx.shadowBlur = Math.max(3, radius * .055);
    }
    ctx.fillStyle = fade;
    lightShape(ctx, center, center, radius, mode, 6, angle);
    ctx.fill();
    return canvas;
  }
  function parseHexColor(hex) {
    const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex || '');
    return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : [255, 255, 255];
  }
  function glowStamp(radius, mode, angle, color) {
    const canvas = document.createElement('canvas');
    const center = Math.ceil(radius * 1.16 + 4);
    canvas.width = canvas.height = center * 2;
    const ctx = canvas.getContext('2d');
    const [r, g, b] = parseHexColor(color);
    const fade = ctx.createRadialGradient(center, center, radius * .06, center, center, radius);
    fade.addColorStop(0, `rgba(${r},${g},${b},0.38)`);
    fade.addColorStop(0.55, `rgba(${r},${g},${b},0.14)`);
    fade.addColorStop(1, `rgba(${r},${g},${b},0)`);
    ctx.fillStyle = fade;
    lightShape(ctx, center, center, radius, mode, 6, angle);
    ctx.fill();
    return canvas;
  }
  // 真实世界昼夜环境光曲线（按当日分钟 0..1439 线性插值；代表未开室内灯时的纯室外自然光环境）
  const DAYLIGHT_CURVES = {
    indoor: [
      [0,    [8, 15, 42, 0.80],  [26, 48, 114, 0.16]],
      [300,  [10, 18, 46, 0.78], [30, 52, 118, 0.15]],
      [390,  [24, 34, 62, 0.32], [118, 156, 224, 0.12]],
      [480,  [18, 26, 46, 0.10], [180, 214, 255, 0.07]],
      [570,  [16, 20, 32, 0.02], [255, 248, 232, 0.03]],
      [840,  [18, 18, 28, 0.02], [255, 244, 216, 0.04]],
      [960,  [34, 20, 14, 0.09], [255, 192, 118, 0.13]],
      [1050, [48, 22, 18, 0.22], [255, 146, 70, 0.23]],
      [1105, [20, 22, 54, 0.56], [88, 74, 138, 0.17]],
      [1160, [10, 18, 48, 0.74], [32, 58, 128, 0.17]],
      [1320, [8, 15, 42, 0.80],  [26, 48, 114, 0.16]],
      [1440, [8, 15, 42, 0.80],  [26, 48, 114, 0.16]],
    ],
    outdoor: [
      [0,    [8, 16, 44, 0.72],  [30, 58, 128, 0.16]],
      [330,  [10, 18, 46, 0.68], [34, 62, 132, 0.15]],
      [390,  [22, 34, 66, 0.24], [130, 172, 236, 0.11]],
      [460,  [18, 24, 40, 0.04], [220, 238, 255, 0.05]],
      [660,  [16, 18, 24, 0.00], [255, 250, 234, 0.03]],
      [880,  [18, 18, 24, 0.00], [255, 246, 222, 0.04]],
      [960,  [32, 20, 14, 0.05], [255, 208, 134, 0.11]],
      [1050, [52, 20, 18, 0.16], [255, 136, 62, 0.24]],
      [1105, [18, 20, 52, 0.48], [96, 72, 144, 0.17]],
      [1140, [10, 18, 48, 0.68], [32, 60, 132, 0.16]],
      [1440, [8, 16, 44, 0.72],  [30, 58, 128, 0.16]],
    ],
    dim: [
      [0,    [6, 12, 34, 0.86],  [22, 40, 94, 0.15]],
      [360,  [12, 18, 40, 0.74], [38, 60, 114, 0.12]],
      [540,  [18, 22, 34, 0.36], [160, 182, 215, 0.06]],
      [870,  [22, 20, 30, 0.35], [235, 212, 175, 0.06]],
      [1040, [42, 20, 18, 0.50], [242, 128, 62, 0.18]],
      [1140, [10, 16, 42, 0.82], [32, 52, 112, 0.16]],
      [1440, [6, 12, 34, 0.86],  [22, 40, 94, 0.15]],
    ],
    night: [
      [0,    [10, 12, 36, 0.64], [58, 42, 118, 0.14]],
      [720,  [14, 16, 42, 0.58], [68, 48, 128, 0.12]],
      [1440, [10, 12, 36, 0.64], [58, 42, 118, 0.14]],
    ],
  };
  const lightingRules = () => typeof $dataSystem === 'undefined' ? undefined : $dataSystem?.rpgStudioWorldTime?.rules?.lighting;
  // 把自定义日出、黄昏、入夜映射到同一条光照曲线，窗光、灯和投影共用。
  function solarMinute(minute, rules = lightingRules()) {
    const m = ((Number(minute) || 0) % 1440 + 1440) % 1440;
    if (!rules) return m;
    const { dawn = 360, dusk = 1020, night = 1100 } = rules;
    if (!(0 < dawn && dawn < dusk && dusk < night && night < 1440)) return m;
    if (m < dawn) return m * 360 / dawn;
    if (m < dusk) return 360 + (m - dawn) * 660 / (dusk - dawn);
    if (m < night) return 1020 + (m - dusk) * 80 / (night - dusk);
    return 1100 + (m - night) * 340 / (1440 - night);
  }
  function lightPhaseOf(minute, rules = lightingRules()) {
    const m = ((Number(minute) || 0) % 1440 + 1440) % 1440;
    if (rules?.blackout) {
      const { from, to } = rules;
      if (from < to ? m >= from && m < to : from > to && (m >= from || m < to)) return 'curfew';
    }
    const sun = solarMinute(m, rules);
    if (sun < 360 || sun >= 1100) return 'night';
    return sun < 1020 ? 'day' : 'dusk';
  }
  function currentWorldDay() {
    if ($gameSystem?._rpgStudioClock && typeof $gameSystem._rpgStudioClock.minutes === 'number') {
      return Math.floor($gameSystem._rpgStudioClock.minutes / 1440) + 1;
    }
    const clock = $dataSystem?.rpgStudioWorldTime?.clock;
    if (clock?.dayVariable && $gameVariables) {
      return Math.max(1, Number($gameVariables.value(clock.dayVariable)) || 1);
    }
    return 1;
  }
  function playSwitchClick(on) {
    try {
      const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
      if (!AC) return;
      const ctx = (typeof WebAudio !== 'undefined' && WebAudio._context) || (playSwitchClick._ctx ||= new AC());
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(on ? 1480 : 960, now);
      osc.frequency.exponentialRampToValueAtTime(on ? 420 : 260, now + 0.045);
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.06);
    } catch { }
  }
  function roomLightDefault(mapId, phase, day, rules) {
    if (phase === 'curfew') return false;
    const group = phase === 'day' ? 'day' : 'evening';
    const rec = typeof $gameSystem !== 'undefined' && $gameSystem?._rpgStudioRoomLights?.[mapId];
    if (rec && (!rules?.nightOnly || (rec.day === day && rec.group === group))) return Boolean(rec.on);
    // 无总开关设置时，每盏灯保留自己的默认值。
    return rules?.nightOnly && phase !== 'night' ? false : null;
  }
  function indoorActive(light, room, states) {
    return room !== false && (states[lightKey(light)] ?? room ?? light.enabled);
  }
  function resolveRoomLightsOn(mapId, lights, minute, day, rules = lightingRules()) {
    const room = roomLightDefault(mapId, lightPhaseOf(minute, rules), day, rules);
    const map = typeof $gameMap === 'undefined' ? null : $gameMap;
    const states = map?._rsLightStates?.[mapId] || {};
    const hidden = map?._rsHiddenLayers?.[mapId] || 0;
    return (lights || []).some(l => l.role === 'indoor' && !(l.layer && (hidden & (1 << (l.layer - 1)))) && indoorActive(l, room, states));
  }
  function computeLightingStatus(daylight, lights, minute, mapId, day, rules = lightingRules()) {
    const phase = lightPhaseOf(minute, rules);
    const hasIndoor = (lights || []).some(l => l.role === 'indoor');
    const hasWindow = (lights || []).some(l => l.mode === 'window');
    const roomLightsOn = resolveRoomLightsOn(mapId, lights, minute, day, rules);
    const curfew = phase === 'curfew';
    let source = 'outdoor';
    let label = '室外日光';
    let icon = '☀';
    const emergency = curfew && lights?.find(l => l.target === 'player' && l.role === 'emergency' && l.enabled);
    if (daylight === 'night') {
      const nightLabel = (typeof $dataSystem !== 'undefined') ? $dataSystem?.rpgStudioMapEffects?.lightLabels?.night : '';
      source = 'moonlight'; label = (typeof nightLabel === 'string' && nightLabel.trim()) ? nightLabel.trim() : '夜晚'; icon = '☾';
    } else if (daylight === 'outdoor') {
      const hasNightLamp = (lights || []).some(l => l.target === 'tile' && l.schedule === 'night');
      if (curfew) {
        source = emergency ? 'flashlight' : 'moonlight'; label = emergency ? '应急照明' : '室外月光'; icon = emergency ? '🔦' : '🌙';
      } else if (phase === 'night') {
        source = hasNightLamp ? 'indoor' : 'moonlight';
        label = hasNightLamp ? '街灯夜色' : '户外月色';
        icon = hasNightLamp ? '🏮' : '🌙';
      } else if (phase === 'dusk') {
        source = 'outdoor'; label = '晚霞暮色'; icon = '🌇';
      } else {
        source = 'outdoor'; label = '户外晴空'; icon = '☀';
      }
    } else if (curfew) {
      source = emergency ? 'flashlight' : 'moonlight'; label = rules?.label || (emergency ? '断电 · 应急照明' : '室内断电'); icon = emergency ? '🔦' : '🌙';
    } else if (roomLightsOn) {
      source = 'indoor';
      label = phase === 'dusk' ? '室内亮灯（黄昏）' : phase === 'day' ? '室内开灯' : '室内照明已开';
      icon = '💡';
    } else if (phase === 'night') {
      source = 'moonlight';
      label = hasIndoor ? '未开灯 · 窗外月光' : '室外月光';
      icon = '🌙';
    } else if (phase === 'dusk') {
      source = 'outdoor'; label = hasWindow ? '夕阳透窗' : '黄昏暮色'; icon = '🌇';
    } else {
      source = 'outdoor'; label = hasWindow ? '室外日光' : '室内自然光'; icon = '☀';
    }
    return { phase, source, roomLightsOn, curfew, hasIndoor, hasWindow, label, icon };
  }
  function daylightProfile(mode, minute) {
    const curve = DAYLIGHT_CURVES[mode];
    if (!curve) return null;
    const m = solarMinute(minute);
    let prev = curve[0], next = curve[curve.length - 1];
    for (let i = 0; i < curve.length - 1; i++) {
      if (m >= curve[i][0] && m <= curve[i + 1][0]) { prev = curve[i]; next = curve[i + 1]; break; }
    }
    const span = Math.max(1, next[0] - prev[0]);
    const t = Math.max(0, Math.min(1, (m - prev[0]) / span));
    const lerp4 = (a, b) => [
      Math.round(a[0] + (b[0] - a[0]) * t),
      Math.round(a[1] + (b[1] - a[1]) * t),
      Math.round(a[2] + (b[2] - a[2]) * t),
      Number((a[3] + (b[3] - a[3]) * t).toFixed(3)),
    ];
    return { shade: lerp4(prev[1], next[1]), tint: lerp4(prev[2], next[2]) };
  }
  function ramp(m, a, b) {
    if (b === a) return m >= b ? 1 : 0;
    return Math.max(0, Math.min(1, (m - a) / (b - a)));
  }
  function lightTimeFactor(schedule, minute) {
    if (!schedule || schedule === 'always') return 1;
    const m = solarMinute(minute);
    if (schedule === 'day') {
      if (m < 360 || m >= 1120) return 0;
      if (m < 450) return ramp(m, 360, 450);
      if (m > 1030) return 1 - ramp(m, 1030, 1120);
      return 1;
    }
    if (schedule === 'dusk') {
      if (m < 920 || m >= 1160) return 0;
      if (m < 1020) return ramp(m, 920, 1020);
      if (m > 1090) return 1 - ramp(m, 1090, 1160);
      return 1;
    }
    if (schedule === 'night') {
      if (m >= 1110 || m < 340) return 1;
      if (m >= 1035 && m < 1110) return ramp(m, 1035, 1110);
      if (m >= 340 && m < 430) return 1 - ramp(m, 340, 430);
      return 0;
    }
    return 1;
  }
  // 窗格透光实时动力学：按世界时刻自动计算太阳/月亮的色温、斜射偏转、伸展长度与透光强度
  function windowSunState(minute) {
    const m = solarMinute(minute);
    // 夜间月光（18:20 ~ 05:30）：清冷幽蓝的室外月光
    if (m >= 1100 || m < 330) {
      return { color: '#a8d2ff', intensity: 0.74, stretch: 1.08, skew: -0.14, isMoon: true };
    }
    // 晨光破晓（05:30 ~ 08:30）
    if (m < 510) {
      const t = (m - 330) / 180;
      return { color: t < 0.45 ? '#b8d8ff' : '#ffe8c2', intensity: 0.48 + t * 0.34, stretch: 1.28 - t * 0.25, skew: -0.34 + t * 0.18, isMoon: false };
    }
    // 白天日光（08:30 ~ 15:00）：太阳角度缓缓从左偏滑向右偏
    if (m < 900) {
      const t = (m - 510) / 390;
      return { color: '#fff3cf', intensity: 0.84, stretch: 0.96 + Math.abs(t - 0.5) * 0.22, skew: -0.18 + t * 0.36, isMoon: false };
    }
    // 下午转黄昏夕阳（15:00 ~ 18:10）：透光拉长并暖染橘金夕阳！
    if (m < 1090) {
      const t = (m - 900) / 190;
      const r = 255, g = Math.round(238 - t * 92), b = Math.round(196 - t * 124);
      const hex = '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('');
      return { color: hex, intensity: 0.86 + t * 0.14, stretch: 1.08 + t * 0.32, skew: 0.18 + t * 0.24, isMoon: false };
    }
    // 暮色过渡入月（18:10 ~ 19:00）
    const t = (m - 1090) / 50;
    const r = Math.round(255 - t * 97), g = Math.round(146 + t * 50), b = Math.round(72 + t * 183);
    const hex = '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('');
    return { color: hex, intensity: 0.92 - t * 0.46, stretch: 1.38 - t * 0.33, skew: 0.42 - t * 0.56, isMoon: t > 0.6 };
  }

  function drawWindowPanes(ctx, len, halfW, skew, colorCss, peakAlpha, isMask) {
    // 绘制柔和的 3 列 × 2 排窗棂透射光斑（起点温和淡入，兼顾窗棂骨架与自然散射）
    const farHalfW = halfW * 1.12;
    const farShift = len * skew;
    ctx.save();
    // 柔边滤镜（Canvas2D 标准 filter；不支持时自动退化为多层渐变）
    if (typeof ctx.filter === 'string') ctx.filter = isMask ? 'blur(5px)' : 'blur(4px)';
    const grad = ctx.createLinearGradient(0, 0, len, farShift);
    if (isMask) {
      grad.addColorStop(0, `rgba(0,0,0,${(peakAlpha * 0.25).toFixed(3)})`);
      grad.addColorStop(0.08, `rgba(0,0,0,${peakAlpha})`);
      grad.addColorStop(0.68, `rgba(0,0,0,${(peakAlpha * 0.72).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
    } else {
      grad.addColorStop(0, `rgba(${colorCss},${(peakAlpha * 0.10).toFixed(3)})`);
      grad.addColorStop(0.09, `rgba(${colorCss},${(peakAlpha * 0.40).toFixed(3)})`);
      grad.addColorStop(0.58, `rgba(${colorCss},${(peakAlpha * 0.27).toFixed(3)})`);
      grad.addColorStop(0.86, `rgba(${colorCss},${(peakAlpha * 0.08).toFixed(3)})`);
      grad.addColorStop(1, `rgba(${colorCss},0)`);
    }
    ctx.fillStyle = grad;

    // 1. 柔和外散射光柱（底晕）
    ctx.globalAlpha = isMask ? 0.48 : 0.30;
    ctx.beginPath();
    ctx.moveTo(0, -halfW * 0.90);
    ctx.lineTo(len * 1.03, farShift - farHalfW * 1.02);
    ctx.lineTo(len * 1.03, farShift + farHalfW * 1.02);
    ctx.lineTo(0, halfW * 0.90);
    ctx.closePath();
    ctx.fill();

    // 2. 清晰 3×2 窗格透光投影块（真实留出窗棂阴影十字分隔！）
    ctx.globalAlpha = 1;
    const cols = 3, rows = 2;
    const gapU = 0.055, gapV = 0.065;
    const quad = (u0, u1, v0, v1) => {
      const pt = (u, v) => {
        const hw = halfW + (farHalfW - halfW) * u;
        return [len * u, farShift * u + (v * 2 - 1) * hw];
      };
      const [x0, y0] = pt(u0, v0), [x1, y1] = pt(u1, v0), [x2, y2] = pt(u1, v1), [x3, y3] = pt(u0, v1);
      ctx.beginPath();
      ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3);
      ctx.closePath();
      ctx.fill();
    };
    for (let r = 0; r < rows; r++) {
      const u0 = 0.04 + (r / rows) * 0.84 + (r > 0 ? gapU * 0.5 : 0);
      const u1 = 0.04 + ((r + 1) / rows) * 0.84 - (r < rows - 1 ? gapU * 0.5 : 0);
      for (let c = 0; c < cols; c++) {
        const v0 = (c / cols) + (c > 0 ? gapV * 0.5 : 0.02);
        const v1 = ((c + 1) / cols) - (c < cols - 1 ? gapV * 0.5 : 0.02);
        quad(u0, u1, v0, v1);
      }
    }
    ctx.restore();
  }

  function currentWorldMinute() {
    if ($gameSystem?._rpgStudioClock && typeof $gameSystem._rpgStudioClock.minutes === 'number') {
      return (($gameSystem._rpgStudioClock.minutes % 1440) + 1440) % 1440;
    }
    const clock = $dataSystem?.rpgStudioWorldTime?.clock;
    if (clock?.minuteVariable && $gameVariables) {
      return (($gameVariables.value(clock.minuteVariable) % 1440) + 1440) % 1440;
    }
    return 720;
  }
  const tileRuleId = id => id >= 2048 && id < 8192 ? 2048 + Math.floor((id - 2048) / 48) * 48 : id;
  const tileRule = (rules, id) => id > 0 ? rules?.[tileRuleId(id)] : undefined;
  function makeLightBlockers(map, rules, hidden) {
    if (!rules || !Object.values(rules).some(rule => rule?.blockLight)) return null;
    const { width, height, data, scrollType } = map;
    const area = width * height, cells = new Uint8Array(area);
    const layerOffsets = [0, 1, 2, 3].filter(z => !(hidden & (1 << z))).map(z => z * area);
    const blockingTiles = new Set(Object.keys(rules).filter(id => rules[id]?.blockLight).map(Number));
    let found = false;
    for (const offset of layerOffsets) for (let i = 0; i < area; i++) {
      if (blockingTiles.has(tileRuleId(data[offset + i]))) { cells[i] = 1; found = true; }
    }
    if (!found) return null;
    return (x, y) => {
      if (scrollType & 2) x = ((x % width) + width) % width;
      if (scrollType & 1) y = ((y % height) + height) % height;
      return x >= 0 && x < width && y >= 0 && y < height && cells[y * width + x] === 1;
    };
  }
  function lightReachesTile(blocks, sourceX, sourceY, targetX, targetY) {
    let x = Math.floor(sourceX), y = Math.floor(sourceY);
    const dx = targetX + .5 - sourceX, dy = targetY + .5 - sourceY;
    const stepX = Math.sign(dx), stepY = Math.sign(dy);
    const spanX = dx ? Math.abs(1 / dx) : Infinity, spanY = dy ? Math.abs(1 / dy) : Infinity;
    let nextX = dx ? (stepX > 0 ? x + 1 - sourceX : sourceX - x) * spanX : Infinity;
    let nextY = dy ? (stepY > 0 ? y + 1 - sourceY : sourceY - y) * spanY : Infinity;
    while (x !== targetX || y !== targetY) {
      if (Math.abs(nextX - nextY) < 1e-9) {
        if (blocks(x + stepX, y) || blocks(x, y + stepY)) return false;
        x += stepX; y += stepY; nextX += spanX; nextY += spanY;
      } else if (nextX < nextY) {
        x += stepX; nextX += spanX;
      } else {
        y += stepY; nextY += spanY;
      }
      // 可以照亮墙所在的格子，光束到达那里之后停止。
      if (x === targetX && y === targetY) return true;
      if (blocks(x, y)) return false;
    }
    return true;
  }
  function clipBlockedLight(ctx, blocks, x, y, radius, tileW, tileH, w, h) {
    const viewX = $gameMap.displayX(), viewY = $gameMap.displayY();
    const sourceX = viewX + x / tileW, sourceY = viewY + y / tileH;
    const left = Math.floor(viewX + Math.max(0, x - radius) / tileW);
    const right = Math.ceil(viewX + Math.min(w, x + radius) / tileW);
    const top = Math.floor(viewY + Math.max(0, y - radius) / tileH);
    const bottom = Math.ceil(viewY + Math.min(h, y + radius) / tileH);
    ctx.beginPath();
    for (let ty = top; ty < bottom; ty++) for (let tx = left; tx < right; tx++) {
      if (lightReachesTile(blocks, sourceX, sourceY, tx, ty)) ctx.rect((tx - viewX) * tileW, (ty - viewY) * tileH, tileW, tileH);
    }
    ctx.clip();
  }
  function swimmingGraphic(player) {
    if (!$gameMap || !player || player.isInVehicle() || player.isJumping()) return null;
    const tileset = $gameMap.tileset();
    const rules = tileset?.rpgStudioTileRules;
    if (!rules) return null;
    const hidden = $gameMap._rsHiddenLayers?.[$gameMap.mapId()] || 0;
    for (let z = (readWalkLayer($dataMap) || LAYER_COUNT) - 1; z >= 0; z--) {
      if (hidden & (1 << z)) continue;
      const id = $gameMap.tileId(player.x, player.y, z);
      const graphic = tileRule(rules, id)?.swim;
      if (graphic?.name) return graphic;
      if (id && !(tileset.flags?.[id] & 0x10)) break;
    }
    return null;
  }
  function updateLighting(spriteset) {
    if (spriteset._studioLightMap !== $dataMap) {
      spriteset._studioLightMap = $dataMap;
      spriteset._studioLights = readLights($dataMap);
      spriteset._studioDaylight = readDaylight($dataMap);
      spriteset._studioStamps = new Map();
      spriteset._studioGlowStamps = new Map();
      spriteset._studioLightFrame = '';
    }
    const lights = spriteset._studioLights || [];
    const daylight = spriteset._studioDaylight || 'off';
    if (!lights.length && daylight === 'off') {
      if (spriteset._studioShade) spriteset._studioShade.visible = false;
      if (spriteset._studioGlow) spriteset._studioGlow.visible = false;
      return;
    }
    const w = Graphics.width, h = Graphics.height;
    const tileW = $gameMap.tileWidth(), tileH = $gameMap.tileHeight();
    const screenX = $gamePlayer.screenX(), screenY = $gamePlayer.screenY() - tileH / 2;
    const facing = $gamePlayer.direction();
    const mapId = $gameMap.mapId();
    const hidden = $gameMap._rsHiddenLayers?.[mapId] || 0;
    const rules = $gameMap.tileset()?.rpgStudioTileRules;
    const cached = spriteset._studioLightBlockers;
    const reset = !cached || cached.map !== $dataMap || cached.rules !== rules || cached.hidden !== hidden;
    if (reset) spriteset._studioLightBlockers = { map: $dataMap, rules, hidden, blocks: makeLightBlockers($dataMap, rules, hidden) };
    const blocks = spriteset._studioLightBlockers.blocks;
    const states = $gameMap._rsLightStates?.[mapId] || {};
    const ranges = $gameMap._rsLightRanges?.[mapId] || {};
    const needClock = daylight !== 'off' || lights.some(l => l.schedule || l.mode === 'window' || l.role === 'indoor' || l.role === 'emergency');
    const minute = needClock ? currentWorldMinute() : -1;
    const day = needClock ? currentWorldDay() : 1;
    const effMinute = minute < 0 ? 720 : minute;
    const profile = daylight !== 'off' ? daylightProfile(daylight, effMinute) : null;
    const sunState = windowSunState(effMinute);
    const status = computeLightingStatus(daylight, lights, effMinute, mapId, day);
    const room = roomLightDefault(mapId, status.phase, day, lightingRules());
    const needEmergency = status.curfew || (!status.roomLightsOn && (status.phase === 'night' || daylight === 'dim'));
    const anyOn = status.roomLightsOn || lights.some(light => (states[lightKey(light)] ?? light.enabled) && !(light.layer && (hidden & (1 << (light.layer - 1)))));
    if (!profile && !anyOn && !lights.some(light => light.enabled || light.role === 'emergency')) {
      if (spriteset._studioShade) spriteset._studioShade.visible = false;
      if (spriteset._studioGlow) spriteset._studioGlow.visible = false;
      spriteset._studioLightFrame = '';
      return;
    }
    // 仅当主角光源 / 固定地形光源实际亮起时，才将对应坐标纳入重绘条件（户外大地图白天狂奔滚屏 = 0 次光照重绘！）
    let playerLightActive = false, tileLightActive = false;
    for (const light of lights) {
      const id = lightKey(light);
      if (light.layer && (hidden & (1 << (light.layer - 1)))) continue;
      let active = false;
      if (light.role === 'indoor') active = indoorActive(light, room, states);
      else if (light.role === 'emergency') active = (states[id] ?? light.enabled) && needEmergency;
      else active = Boolean(states[id] ?? light.enabled) && lightTimeFactor(light.schedule, effMinute) > 0.01;
      if (!active) continue;
      if (light.target === 'player') playerLightActive = true;
      else tileLightActive = true;
    }
    const pxKey = playerLightActive ? `${Math.round(screenX)},${Math.round(screenY)},${facing}` : '-';
    const camKey = tileLightActive ? `${Math.round($gameMap.displayX() * tileW)},${Math.round($gameMap.displayY() * tileH)}` : '-';
    const frame = [w, h, camKey, pxKey, hidden, daylight, minute, day, status.roomLightsOn ? 1 : 0, status.phase, JSON.stringify(states), JSON.stringify(ranges)].join('/');
    if (!reset && spriteset._studioLightFrame === frame) return;

    // 软光照与窗格采用 0.5x 半分辨率渲染 + 2x 硬件双线性平滑放大（GPU 上传和像素填充直降 75%，且边缘更柔和！）
    const S = 0.5;
    const bw = Math.max(1, Math.ceil(w * S)), bh = Math.max(1, Math.ceil(h * S));
    if (!spriteset._studioShade) {
      spriteset._studioShade = new Sprite();
      spriteset._baseSprite.addChild(spriteset._studioShade);
    }
    const shade = spriteset._studioShade;
    if (!shade.bitmap || shade.bitmap.width !== bw || shade.bitmap.height !== bh) {
      const old = shade.bitmap;
      shade.bitmap = new Bitmap(bw, bh);
      old?.destroy?.();
    }
    shade.scale.set(w / bw, h / bh);
    const { bitmap } = shade, ctx = bitmap.context;
    ctx.clearRect(0, 0, bw, bh);
    let shadeColor = null;
    let tintColor = profile ? profile.tint.slice() : null;
    if (profile) {
      let [sr, sg, sb, sa] = profile.shade;
      // 核心光学移交：开启室内照明主灯后，漫反射驱散深蓝夜色，整间房间切换为室内人工光主导（保留轻微夜色纵深对比）
      if (status.roomLightsOn && daylight !== 'night') {
        const cap = daylight === 'dim' ? 0.38 : 0.28;
        if (sa > cap) {
          sa = cap;
          sr = 20; sg = 18; sb = 26;
        }
        if (status.phase === 'night') {
          tintColor = daylight === 'dim' ? [255, 224, 168, 0.08] : [255, 232, 192, 0.09];
        } else if (status.phase === 'dusk') {
          tintColor = [255, 204, 146, 0.14];
        }
      }
      shadeColor = `rgba(${sr},${sg},${sb},${sa})`;
    } else {
      shadeColor = lights.some(light => light.mode === 'flashlight') ? 'rgba(0,0,0,.985)' : 'rgba(0,0,0,.97)';
    }
    ctx.fillStyle = shadeColor;
    ctx.fillRect(0, 0, bw, bh);
    ctx.save();
    ctx.scale(S, S);
    ctx.globalCompositeOperation = 'destination-out';
    const stamps = spriteset._studioStamps, usedStamps = new Set();
    const winCache = spriteset._studioWinStamps || (spriteset._studioWinStamps = new Map());
    const usedWins = new Set();
    const getWinStamp = (len, halfW, skew, colorCss, isMask) => {
      const qLen = Math.round(len * S), qHalfW = Math.round(halfW * S), qSkew = Math.round(skew * 25) / 25;
      const wKey = `${isMask ? 'm' : 'g'}/${qLen}/${qHalfW}/${qSkew}/${colorCss}`;
      usedWins.add(wKey);
      let entry = winCache.get(wKey);
      if (!entry) {
        const pad = 12;
        const farHalfW = qHalfW * 1.12;
        const farShift = qLen * qSkew;
        const minY = Math.floor(Math.min(-qHalfW, farShift - farHalfW * 1.06)) - pad;
        const maxY = Math.ceil(Math.max(qHalfW, farShift + farHalfW * 1.06)) + pad;
        const cw = Math.max(4, Math.ceil(qLen * 1.06) + pad * 2);
        const ch = Math.max(4, maxY - minY);
        const c = document.createElement('canvas');
        c.width = cw; c.height = ch;
        const wctx = c.getContext('2d');
        wctx.translate(pad, -minY);
        drawWindowPanes(wctx, qLen, qHalfW, qSkew, colorCss, 1, isMask);
        entry = { canvas: c, ox: pad / S, oy: -minY / S, w: cw / S, h: ch / S };
        winCache.set(wKey, entry);
      }
      return entry;
    };
    const activeGlows = [];
    for (const light of lights) {
      const id = lightKey(light);
      if (light.layer && (hidden & (1 << (light.layer - 1)))) continue;
      let effectiveMode = light.mode;
      let effectiveRadius = ranges[id]?.radius ?? light.radius;
      let effectiveAngle = ranges[id]?.angle ?? light.angle ?? LIGHT_DEFAULT_ANGLE;
      let factor = 1;
      if (light.role === 'indoor') {
        if (!indoorActive(light, room, states)) continue;
        factor = status.phase === 'day' ? 0.45 : status.phase === 'dusk' ? 0.85 : 1;
      } else if (light.role === 'emergency') {
        if (!(states[id] ?? light.enabled) || !needEmergency) continue;
        if (light.target === 'player' && status.curfew && lightingRules()?.flashlight) {
          effectiveMode = 'flashlight';
          const preset = lightingRules().flashlight;
          if (!ranges[id] && validLightRange(preset.radius, preset.angle)) {
            effectiveRadius = preset.radius;
            effectiveAngle = preset.angle;
          }
        }
        factor = status.curfew ? 1 : 0.82;
      } else {
        if (!(states[id] ?? light.enabled)) continue;
        factor = lightTimeFactor(light.schedule, effMinute);
        if (factor <= 0.01) continue;
      }
      const follow = light.target === 'player';
      const x = follow ? screenX : ($gameMap.adjustX(light.x) + .5) * tileW;
      const y = follow ? screenY : ($gameMap.adjustY(light.y) + .5) * tileH;
      const baseRadius = effectiveRadius * tileW;
      const angle = effectiveAngle;
      if (effectiveMode === 'window') {
        const len = baseRadius * sunState.stretch;
        const halfW = baseRadius * Math.max(0.20, Math.min(1.2, angle / 90));
        const margin = Math.max(len, halfW) * 1.5;
        if (x + margin < 0 || y + margin < 0 || x - margin > w || y - margin > h) continue;
        const suppress = status.roomLightsOn ? (sunState.isMoon ? 0.16 : status.phase === 'dusk' ? 0.72 : 0.92) : 1;
        const alpha = (light.brightness / 100) * factor * sunState.intensity * suppress;
        if (alpha <= 0.02) continue;
        const wStamp = getWinStamp(len, halfW, sunState.skew, '0,0,0', true);
        ctx.save();
        if (blocks) clipBlockedLight(ctx, blocks, x, y, margin, tileW, tileH, w, h);
        ctx.globalAlpha = Math.min(1, alpha);
        ctx.translate(x, y);
        ctx.rotate(LIGHT_ANGLES[follow ? facing : light.direction] || 0);
        ctx.drawImage(wStamp.canvas, -wStamp.ox, -wStamp.oy, wStamp.w, wStamp.h);
        ctx.restore();
        const winColor = light.color || sunState.color;
        activeGlows.push({ light, follow, x, y, len, halfW, skew: sunState.skew, winColor, alpha, isWindow: true });
        continue;
      }
      const radius = baseRadius;
      const beamAngle = effectiveMode === 'flashlight' ? angle : 360;
      const margin = radius * 1.16 + 4;
      if (x + margin < 0 || y + margin < 0 || x - margin > w || y - margin > h) continue;
      const stampRadius = Math.min(radius, 128);
      const key = effectiveMode + '/' + stampRadius + '/' + beamAngle;
      if (!stamps.has(key)) stamps.set(key, lightStamp(stampRadius, effectiveMode, beamAngle));
      usedStamps.add(key);
      const stamp = stamps.get(key);
      const alpha = (light.brightness / 100) * factor;
      ctx.save();
      if (blocks) clipBlockedLight(ctx, blocks, x, y, margin, tileW, tileH, w, h);
      ctx.globalAlpha = alpha;
      ctx.translate(x, y);
      if (effectiveMode === 'flashlight') ctx.rotate(LIGHT_ANGLES[follow ? facing : light.direction] || 0);
      ctx.scale(radius / stampRadius, radius / stampRadius);
      ctx.drawImage(stamp, -stamp.width / 2, -stamp.height / 2);
      ctx.restore();
      const glowColor = light.color || (effectiveMode === 'flashlight' && status.curfew ? '#fff6dd' : '');
      if (glowColor) activeGlows.push({ light: { ...light, mode: effectiveMode, color: glowColor }, follow, x, y, radius, stampRadius, angle: beamAngle, alpha });
    }
    ctx.restore();
    for (const key of stamps.keys()) if (!usedStamps.has(key)) stamps.delete(key);
    if (bitmap._baseTexture) bitmap._baseTexture.update(); else bitmap._setDirty();
    shade.visible = true;

    // 第二层：真实环境色温、窗格透光与彩色灯具光晕（同样 0.5x 半分辨率 + 窗格缓存零 blur 合成）
    const needGlow = (tintColor && tintColor[3] > 0.005) || activeGlows.length > 0;
    if (needGlow) {
      if (!spriteset._studioGlow) {
        spriteset._studioGlow = new Sprite();
        spriteset._baseSprite.addChild(spriteset._studioGlow);
      }
      const glow = spriteset._studioGlow;
      if (!glow.bitmap || glow.bitmap.width !== bw || glow.bitmap.height !== bh) {
        const old = glow.bitmap;
        glow.bitmap = new Bitmap(bw, bh);
        old?.destroy?.();
      }
      glow.scale.set(w / bw, h / bh);
      const gctx = glow.bitmap.context;
      gctx.clearRect(0, 0, bw, bh);
      if (tintColor && tintColor[3] > 0.005) {
        const [tr, tg, tb, ta] = tintColor;
        gctx.fillStyle = `rgba(${tr},${tg},${tb},${ta})`;
        gctx.fillRect(0, 0, bw, bh);
      }
      const gStamps = spriteset._studioGlowStamps, usedGlows = new Set();
      gctx.save();
      gctx.scale(S, S);
      gctx.globalCompositeOperation = 'lighter';
      for (const g of activeGlows) {
        if (g.isWindow) {
          const [r, gr, b] = parseHexColor(g.winColor);
          const wStamp = getWinStamp(g.len, g.halfW, g.skew, `${r},${gr},${b}`, false);
          gctx.save();
          if (blocks) clipBlockedLight(gctx, blocks, g.x, g.y, Math.max(g.len, g.halfW) * 1.5, tileW, tileH, w, h);
          gctx.globalAlpha = Math.min(1, g.alpha);
          gctx.translate(g.x, g.y);
          gctx.rotate(LIGHT_ANGLES[g.follow ? facing : g.light.direction] || 0);
          gctx.drawImage(wStamp.canvas, -wStamp.ox, -wStamp.oy, wStamp.w, wStamp.h);
          gctx.restore();
          continue;
        }
        const gKey = g.light.mode + '/' + g.stampRadius + '/' + g.angle + '/' + g.light.color;
        if (!gStamps.has(gKey)) gStamps.set(gKey, glowStamp(g.stampRadius, g.light.mode, g.angle, g.light.color));
        usedGlows.add(gKey);
        const gst = gStamps.get(gKey);
        gctx.save();
        if (blocks) clipBlockedLight(gctx, blocks, g.x, g.y, g.radius * 1.16 + 4, tileW, tileH, w, h);
        gctx.globalAlpha = g.alpha;
        gctx.translate(g.x, g.y);
        if (g.light.mode === 'flashlight') gctx.rotate(LIGHT_ANGLES[g.follow ? facing : g.light.direction] || 0);
        gctx.scale(g.radius / g.stampRadius, g.radius / g.stampRadius);
        gctx.drawImage(gst, -gst.width / 2, -gst.height / 2);
        gctx.restore();
      }
      gctx.restore();
      for (const key of gStamps.keys()) if (!usedGlows.has(key)) gStamps.delete(key);
      if (glow.bitmap._baseTexture) glow.bitmap._baseTexture.update(); else glow.bitmap._setDirty();
      glow.visible = true;
    } else if (spriteset._studioGlow) {
      spriteset._studioGlow.visible = false;
    }
    for (const key of winCache.keys()) if (!usedWins.has(key)) winCache.delete(key);
    spriteset._studioLightFrame = frame;
  }

  // ---------- 双层真实人物阴影（脚底接触影 + 随室外日光/夕阳/室内顶灯/手电实时演变的轮廓斜影） ----------
  function shouldCastCharacterShadow(sp) {
    if (!sp || !sp.visible || !sp._character) return false;
    const ch = sp._character;
    if (ch.isTransparent?.() || (ch.opacity?.() ?? 255) <= 10) return false;
    if ((ch.tileId?.() ?? 0) > 0) return false;
    const name = String(ch.characterName?.() || '');
    if (!name) return false;
    if (typeof Game_Event === 'function' && ch instanceof Game_Event) {
      const note = String(ch.event?.()?.note || '');
      if (/<NoShadow>/i.test(note)) return false;
      // MZ 约定 `!` 前缀多为门/开关/道具/特效（如 `!$fx_switch`、`!$fx_seal`、`!$fx_rift`、`!$fx_fan`），除非显式 <ForceShadow>
      if (name.startsWith('!') && !/<ForceShadow>/i.test(note)) return false;
    }
    return true;
  }

  function characterShadowParams(ch, gx, gy, lights, daylight, status, sunState, minute, tileW, tileH, facing, screenX, screenY) {
    const windows = lights.filter(l => l.mode === 'window' && l.target === 'tile');
    const indoorLamps = lights.filter(l => l.role === 'indoor' && l.target === 'tile');
    const streetLamps = lights.filter(l => l.target === 'tile' && l.mode !== 'window' && l.schedule === 'night');

    // 断电期间只在实际手电光束范围内投影。
    if (status.curfew) {
      const lamp = lights.find(l => l.target === 'player' && l.role === 'emergency');
      const preset = lightingRules()?.flashlight;
      const range = $gameMap._rsLightRanges?.[$gameMap.mapId()]?.player || preset || lamp;
      if (lamp && (preset || lamp.mode === 'flashlight') && ch !== $gamePlayer) {
        const dx = gx - screenX, dy = gy - screenY;
        const dist = Math.hypot(dx, dy);
        if (dist > 10 && dist < tileW * range.radius) {
          const beamAng = LIGHT_ANGLES[facing] || 0;
          const charAng = Math.atan2(dy, dx);
          let diff = charAng - beamAng;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          if (Math.abs(diff) < (range.angle || LIGHT_DEFAULT_ANGLE) * Math.PI / 360) {
            const k = Math.max(0.45, 1 - dist / (tileW * range.radius));
            const len = 46 + 28 * k;
            const nx = dx / dist, ny = dy / dist;
            return { vx: nx * len, vy: ny * len * 0.78, castAlpha: 0.48 * k + 0.18, contactAlpha: 0.48, color: '6,10,24' };
          }
        }
      }
      // 未被手电直射的人物（含主角）：借微弱窗外冷月投出清晰淡月影
      if (windows.length) {
        const ang = LIGHT_ANGLES[windows[0].direction] || 0;
        const dx = Math.cos(ang) - Math.sin(ang) * sunState.skew;
        const dy = Math.sin(ang) + Math.cos(ang) * sunState.skew;
        const norm = Math.hypot(dx, dy) || 1;
        return { vx: (dx / norm) * 34, vy: (dy / norm) * 28, castAlpha: 0.34, contactAlpha: 0.42, color: '8,14,34' };
      }
      return { vx: 16, vy: 18, castAlpha: 0.28, contactAlpha: 0.42, color: '8,14,34' };
    }

    // 2. 夜间/黄昏打开室内主灯：光源切换为头顶室内灯具，人影随与最近灯具的相对位置实时动态偏转！
    if (status.roomLightsOn && indoorLamps.length) {
      let wx = 0, wy = 0, wSum = 0;
      for (const lamp of indoorLamps) {
        const lx = ($gameMap.adjustX(lamp.x) + 0.5) * tileW;
        const ly = ($gameMap.adjustY(lamp.y) + 0.5) * tileH;
        const dx = gx - lx, dy = gy - ly;
        const dist2 = dx * dx + dy * dy + tileW * tileW * 1.8;
        const weight = 1 / dist2;
        wx += dx * weight;
        wy += dy * weight;
        wSum += weight;
      }
      const avgDx = wSum > 0 ? wx / wSum : 0;
      const avgDy = wSum > 0 ? wy / wSum : 0;
      const vx = Math.max(-28, Math.min(28, avgDx * 0.22));
      const vy = Math.max(-20, Math.min(24, avgDy * 0.18 + 12));
      return { vx, vy, castAlpha: 0.36, contactAlpha: 0.48, color: '24,18,14' };
    }

    // 3. 白天 / 黄昏 / 夜间未开灯：室外窗格透光主导，人影与太阳/夕阳/月光窗格 100% 同向平行！
    if (windows.length) {
      let best = windows[0], bestDist = Infinity;
      for (const win of windows) {
        const lx = ($gameMap.adjustX(win.x) + 0.5) * tileW;
        const ly = ($gameMap.adjustY(win.y) + 0.5) * tileH;
        const d = Math.hypot(gx - lx, gy - ly);
        if (d < bestDist) { bestDist = d; best = win; }
      }
      const ang = LIGHT_ANGLES[best.direction] || 0;
      const dx = Math.cos(ang) - Math.sin(ang) * sunState.skew;
      const dy = Math.sin(ang) + Math.cos(ang) * sunState.skew;
      const norm = Math.hypot(dx, dy) || 1;
      const nx = dx / norm, ny = dy / norm;
      if (status.phase === 'night') {
        const len = 38;
        return { vx: nx * len, vy: ny * len * 0.86, castAlpha: 0.40, contactAlpha: 0.44, color: '8,14,34' };
      }
      if (status.phase === 'dusk') {
        const len = 42 * Math.max(1.18, sunState.stretch);
        return { vx: nx * len, vy: ny * len * 0.86, castAlpha: 0.44, contactAlpha: 0.50, color: '42,18,12' };
      }
      // 白天自然日光（柔和立体、轮廓清晰）
      const len = 30 * Math.max(0.95, sunState.stretch);
      return { vx: nx * len, vy: ny * len * 0.86, castAlpha: 0.34, contactAlpha: 0.48, color: '26,20,14' };
    }

    // 4. 户外自然天光（广场 / 街道 / 庭院）：白天随太阳东升西落动态投影，夜间靠近路灯/灯具按灯光偏转！
    if (daylight === 'outdoor') {
      if (status.phase === 'night') {
        // 夜间靠近路灯/灯具时按灯具方向投出暖影
        let bestLamp = null, bestDist = tileW * 5.2;
        for (const lamp of streetLamps) {
          const lx = ($gameMap.adjustX(lamp.x) + 0.5) * tileW;
          const ly = ($gameMap.adjustY(lamp.y) + 0.5) * tileH;
          const d = Math.hypot(gx - lx, gy - ly);
          if (d < bestDist) { bestDist = d; bestLamp = { lx, ly, d }; }
        }
        if (bestLamp) {
          const dx = gx - bestLamp.lx, dy = gy - bestLamp.ly;
          const vx = Math.max(-34, Math.min(34, dx * 0.24));
          const vy = Math.max(-24, Math.min(26, dy * 0.20 + 8));
          return { vx, vy, castAlpha: 0.36, contactAlpha: 0.44, color: '16,18,34' };
        }
        return { vx: -18, vy: -24, castAlpha: 0.30, contactAlpha: 0.38, color: '8,14,34' };
      }
      // 白天/黄昏太阳东升西落轨迹（上午偏西、正午偏北短影、下午偏东、黄昏修长暖棕斜阳影！）
      const m = solarMinute(minute);
      const dayT = Math.max(0, Math.min(1, (m - 390) / (1080 - 390))); // 06:30 -> 18:00
      const sunDx = (dayT - 0.45) * 2.2; // 上午负（影向西），下午/黄昏正（影向东）
      const sunDy = -0.78;
      const norm = Math.hypot(sunDx, sunDy) || 1;
      if (status.phase === 'dusk') {
        const len = 46 * Math.max(1.15, sunState.stretch);
        return { vx: (sunDx / norm) * len, vy: (sunDy / norm) * len * 0.82, castAlpha: 0.42, contactAlpha: 0.48, color: '42,18,12' };
      }
      const len = 24 + Math.abs(dayT - 0.5) * 26;
      return { vx: (sunDx / norm) * len, vy: (sunDy / norm) * len * 0.82, castAlpha: 0.32, contactAlpha: 0.46, color: '24,20,16' };
    }

    // 5. 无窗的暗夜地图：柔和斜上月影 + 扎实脚底接触影
    return { vx: 24, vy: -22, castAlpha: 0.36, contactAlpha: 0.46, color: '14,10,30' };
  }

  // 纯 GPU 硬件加速人物阴影（零 Canvas2D 重绘、零纹理上传、零 blur，稳锁 60fps！）
  let sharedContactShadowBitmap = null;
  function getContactShadowBitmap() {
    if (sharedContactShadowBitmap) return sharedContactShadowBitmap;
    const bmp = new Bitmap(64, 32);
    const ctx = bmp.context;
    ctx.save();
    ctx.translate(32, 16);
    ctx.scale(1, 0.48);
    const g = ctx.createRadialGradient(0, 0, 3, 0, 0, 30);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.58, 'rgba(255,255,255,0.58)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    if (bmp._baseTexture) bmp._baseTexture.update(); else bmp._setDirty();
    sharedContactShadowBitmap = bmp;
    return bmp;
  }

  function rgbCsvToTint(csv) {
    const parts = String(csv || '20,16,12').split(',').map(Number);
    const r = Math.max(0, Math.min(255, parts[0] || 0));
    const g = Math.max(0, Math.min(255, parts[1] || 0));
    const b = Math.max(0, Math.min(255, parts[2] || 0));
    return (r << 16) | (g << 8) | b;
  }

  function updateCharacterShadows(spriteset) {
    const tilemap = spriteset._tilemap;
    const charSprites = spriteset._characterSprites;
    if (!tilemap || !Array.isArray(charSprites)) return;
    const w = Graphics.width, h = Graphics.height;
    const tileW = $gameMap.tileWidth(), tileH = $gameMap.tileHeight();
    const id = $gameMap.mapId(), hidden = $gameMap._rsHiddenLayers?.[id] || 0;
    const states = $gameMap._rsLightStates?.[id] || {};
    const daylight = spriteset._studioDaylight || readDaylight($dataMap);
    const minute = currentWorldMinute();
    const day = currentWorldDay();
    const room = roomLightDefault(id, lightPhaseOf(minute), day, lightingRules());
    const lights = (spriteset._studioLights || readLights($dataMap)).filter(l =>
      !(l.layer && (hidden & (1 << (l.layer - 1)))) &&
      (l.role === 'indoor' ? indoorActive(l, room, states) : (states[lightKey(l)] ?? l.enabled)));
    const status = computeLightingStatus(daylight, lights, minute, $gameMap.mapId(), day);
    const sunState = windowSunState(minute);
    const screenX = $gamePlayer.screenX(), screenY = $gamePlayer.screenY() - tileH / 2;
    const facing = $gamePlayer.direction();

    if (!spriteset._studioShadowLayer) {
      const container = typeof PIXI !== 'undefined' && PIXI.Container ? new PIXI.Container() : new Sprite();
      container.z = 1.5; // 位于地板(z=0)上方、全部人物精灵(z=3)下方，纯 GPU 硬件渲染！
      tilemap.addChild(container);
      spriteset._studioShadowLayer = container;
    }
    const container = spriteset._studioShadowLayer;
    const contactBmp = getContactShadowBitmap();

    for (const sp of charSprites) {
      let pair = sp._rsShadowPair;
      const visible = shouldCastCharacterShadow(sp);
      if (!visible) {
        if (pair) { pair.contact.visible = false; pair.cast.visible = false; }
        continue;
      }
      const ch = sp._character;
      const bmp = sp.bitmap;
      if (!bmp || !bmp.isReady()) {
        if (pair) { pair.contact.visible = false; pair.cast.visible = false; }
        continue;
      }
      const pw = typeof sp.patternWidth === 'function' ? sp.patternWidth() : 0;
      const ph = typeof sp.patternHeight === 'function' ? sp.patternHeight() : 0;
      if (pw <= 0 || ph <= 0) {
        if (pair) { pair.contact.visible = false; pair.cast.visible = false; }
        continue;
      }
      const jh = typeof ch.jumpHeight === 'function' ? ch.jumpHeight() : 0;
      const gx = ch.screenX();
      const gy = ch.screenY() + jh + 1;
      if (gx < -80 || gy < -80 || gx > w + 80 || gy > h + 80) {
        if (pair) { pair.contact.visible = false; pair.cast.visible = false; }
        continue;
      }
      if (!pair) {
        const contact = new Sprite(contactBmp);
        contact.anchor.set(0.5, 0.5);
        const cast = new Sprite();
        cast.anchor.set(0.5, 1);
        container.addChild(contact);
        container.addChild(cast);
        pair = sp._rsShadowPair = { contact, cast, bmp: null, sx: -1, sy: -1, pw: -1, ph: -1 };
      }

      const opFactor = Math.max(0, Math.min(1, (ch.opacity?.() ?? 255) / 255));
      const jumpScale = 1 / (1 + jh / 46);
      const p = characterShadowParams(ch, gx, gy, lights, daylight, status, sunState, minute, tileW, tileH, facing, screenX, screenY);
      const tintHex = rgbCsvToTint(p.color);

      // 1. 脚底接触影（复用共用 64×32 纹理，零开销 GPU 缩放）
      const contact = pair.contact;
      const rx = Math.max(10, Math.min(18, pw * 0.28)) * jumpScale;
      contact.visible = true;
      contact.x = gx;
      contact.y = gy - 1;
      contact.scale.set(rx / 28, rx / 28);
      contact.tint = tintHex;
      contact.alpha = p.contactAlpha * opFactor * jumpScale;

      // 2. 动作轮廓动态斜影（共享原角色纹理，纯 GPU skew/scale/tint，0 Canvas 重绘！）
      const cast = pair.cast;
      if (p.castAlpha > 0.03 && Math.hypot(p.vx, p.vy) > 4) {
        const sx = (typeof sp.characterBlockX === 'function' ? sp.characterBlockX() + sp.characterPatternX() : 0) * pw;
        const sy = (typeof sp.characterBlockY === 'function' ? sp.characterBlockY() + sp.characterPatternY() : 0) * ph;
        if (pair.bmp !== bmp) {
          cast.bitmap = bmp;
          pair.bmp = bmp;
          pair.sx = -1;
        }
        if (pair.sx !== sx || pair.sy !== sy || pair.pw !== pw || pair.ph !== ph) {
          cast.setFrame(sx, sy, pw, ph);
          pair.sx = sx; pair.sy = sy; pair.pw = pw; pair.ph = ph;
        }
        const vySafe = Math.abs(p.vy) < 14 ? (p.vy < 0 ? -14 : (Math.abs(p.vy) < 2 ? -14 : 14)) : p.vy;
        const len = Math.hypot(p.vx, vySafe);
        cast.visible = true;
        cast.x = gx;
        cast.y = gy - 2;
        cast.scale.set(1, len / ph);
        cast.skew.set(Math.atan2(-p.vx, -vySafe), 0);
        // Pixi tint 为乘法着色：用极暗纯色保留剪影轮廓并融合地板色调
        cast.tint = status.phase === 'dusk' ? 0x160804 : status.phase === 'night' || status.curfew ? 0x040816 : 0x0c0806;
        cast.alpha = p.castAlpha * 0.85 * opFactor * jumpScale;
      } else {
        cast.visible = false;
      }
    }
  }

  // ---------- 第 4 层原生图块前景遮挡 & 玩家靠近自动平滑半透明（纯 GPU 硬件渲染，0 卡顿！） ----------
  let sharedTileSampleCtx = null;
  function getTileSampleCtx() {
    if (sharedTileSampleCtx) return sharedTileSampleCtx;
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = 48; c.height = 48;
    sharedTileSampleCtx = c.getContext('2d', { willReadFrequently: true });
    return sharedTileSampleCtx;
  }

  // 定位 RPG Maker MZ 图块 ID 在 tilemap._bitmaps 中的源坐标（覆盖 A5 与 B/C/D/E 四层）
  function tileSourceRect(tileId) {
    if (!tileId || tileId <= 0) return null;
    if (tileId < 1024) {
      const setNumber = 5 + Math.floor(tileId / 256);
      const local = tileId % 256;
      const sx = ((Math.floor(local / 128) % 2) * 8 + (local % 8)) * 48;
      const sy = (Math.floor((local % 128) / 8) % 16) * 48;
      return { setNumber, sx, sy };
    }
    if (tileId >= 1536 && tileId < 1664) {
      const local = tileId - 1536;
      return { setNumber: 4, sx: (local % 8) * 48, sy: Math.floor(local / 8) * 48 };
    }
    return { setNumber: -1, sx: 0, sy: 0 };
  }

  // 检查某第 4 层图块在角色胸腹核心区 (x=8..40, y=6..36) 是否真正构成实体遮挡（过滤仅占最底边数像素的墙檐描边）
  function tileHasBodyOcclusion(tilemap, cache, tileId) {
    if (!tileId || tileId <= 0) return false;
    if (cache.has(tileId)) return cache.get(tileId);
    const loc = tileSourceRect(tileId);
    if (!loc) { cache.set(tileId, false); return false; }
    if (loc.setNumber < 0) { cache.set(tileId, true); return true; }
    const bmp = tilemap._bitmaps?.[loc.setNumber];
    if (!bmp || !bmp.isReady?.()) return null;
    const img = bmp._canvas || bmp._image || bmp.canvas || bmp.image;
    const ctx = getTileSampleCtx();
    if (!img || !ctx) { cache.set(tileId, true); return true; }
    try {
      ctx.clearRect(0, 0, 48, 48);
      ctx.drawImage(img, loc.sx, loc.sy, 48, 48, 0, 0, 48, 48);
      // 采样角色胸腹覆盖区域 (x=8..40, y=6..36 -> 32x30 = 960 px)
      const data = ctx.getImageData(8, 6, 32, 30).data;
      let solid = 0;
      for (let i = 3; i < data.length; i += 16) {
        if (data[i] >= 90) solid++;
      }
      const occludes = solid >= 24; // 采样点中至少约 10% 覆盖实体遮挡才判定挡住人物
      cache.set(tileId, occludes);
      return occludes;
    } catch {
      cache.set(tileId, true);
      return true;
    }
  }

  function updateUpperLayerFade(spriteset) {
    const tilemap = spriteset._tilemap;
    if (!tilemap) return;
    const upper = tilemap._upperLayer || tilemap.upperLayer;
    if (!upper) return;
    const walkLayer = readWalkLayer($dataMap);
    if (!walkLayer || walkLayer >= LAYER_COUNT) {
      if (upper.alpha !== 1) upper.alpha = 1;
      return;
    }
    if (spriteset._studioUpperMap !== $dataMap) {
      spriteset._studioUpperMap = $dataMap;
      spriteset._studioUpperOccCache = new Map();
      upper.alpha = 1;
    }
    const cache = spriteset._studioUpperOccCache;
    const px = $gamePlayer._realX;
    const py = $gamePlayer._realY;
    // 检测主角站立中心及其微幅移动过渡点是否落入第 4 层（z >= walkLayer）实质遮挡图块后方
    const sampleCoords = [
      [Math.round(px), Math.round(py)],
      [Math.floor(px + 0.5), Math.floor(py + 0.5)],
      [Math.round(px), Math.floor(py + 0.35)],
    ];
    let behind = false;
    const w = $dataMap.width, h = $dataMap.height;
    for (const [tx, ty] of sampleCoords) {
      if (tx < 0 || ty < 0 || tx >= w || ty >= h) continue;
      for (let z = walkLayer; z < LAYER_COUNT; z++) {
        const tid = $gameMap.tileId(tx, ty, z);
        if (tid > 0 && tileHasBodyOcclusion(tilemap, cache, tid) === true) {
          behind = true;
          break;
        }
      }
      if (behind) break;
    }
    const fadeAlpha = Number($dataMap?.rpgStudioUpperFadeAlpha) || 0.34;
    const target = behind ? fadeAlpha : 1;
    const diff = target - upper.alpha;
    if (Math.abs(diff) < 0.008) upper.alpha = target;
    else upper.alpha += diff * 0.2;
  }

  function clearForegroundWalls(spriteset) {
    if (!Array.isArray(spriteset._studioFgSprites)) return;
    for (const item of spriteset._studioFgSprites) {
      if (item.sprite?.parent) item.sprite.parent.removeChild(item.sprite);
      item.sprite?.destroy?.();
    }
    spriteset._studioFgSprites = [];
  }

  function updateForegroundWalls(spriteset) {
    updateUpperLayerFade(spriteset);
    const tilemap = spriteset._tilemap;
    if (!tilemap) return;
    if (spriteset._studioFgMap !== $dataMap) {
      clearForegroundWalls(spriteset);
      spriteset._studioFgMap = $dataMap;
      const defs = readForeground($dataMap);
      spriteset._studioFgSprites = defs.map(def => {
        const sp = new Sprite(ImageManager.loadParallax(def.image));
        sp.z = def.z; // 默认 z=5，高于第 3 层人物(z=3)，低于全屏昼夜光照与 UI
        sp.alpha = 1;
        tilemap.addChild(sp);
        return { def, sprite: sp };
      });
    }
    const items = spriteset._studioFgSprites;
    if (!items || !items.length) return;
    const tileW = $gameMap.tileWidth(), tileH = $gameMap.tileHeight();
    const ox = -Math.round($gameMap.displayX() * tileW);
    const oy = -Math.round($gameMap.displayY() * tileH);
    const px = $gamePlayer._realX;
    const py = $gamePlayer._realY;
    for (const { def, sprite } of items) {
      sprite.x = ox;
      sprite.y = oy;
      // 当玩家步入前景墙壁后方触发区域时平滑半透明，离开后平滑恢复实体遮挡
      const behind = px >= def.x - 0.35 && px <= def.x + def.width - 0.65 &&
        py >= def.y - 0.45 && py <= def.y + def.height - 0.25;
      const target = behind ? def.fadeAlpha : 1;
      const diff = target - sprite.alpha;
      if (Math.abs(diff) < 0.008) sprite.alpha = target;
      else sprite.alpha += diff * 0.2;
    }
  }

  const TABLE_EDGE_OFFSET = 8192;
  function splitTiles(tilemap, x, y, walkLayer) {
    const layers = [[], []];
    const floor = tilemap._readMapData(x, y, 0), table = tilemap._readMapData(x, y, 1);
    if (floor) layers[0].push(floor);
    if (table) layers[walkLayer === 1 ? 1 : 0].push(table);
    const shadow = tilemap._readMapData(x, y, 4);
    if (shadow) layers[0].push(-shadow);
    const above = tilemap._readMapData(x, y - 1, 1);
    if (tilemap._isTableTile(above) && !tilemap._isTableTile(table) && !Tilemap.isShadowingTile(floor)) {
      layers[walkLayer === 1 ? 1 : 0].push(TABLE_EDGE_OFFSET + above);
    }
    for (let z = 2; z < LAYER_COUNT; z++) {
      const tile = tilemap._readMapData(x, y, z);
      if (tile) layers[z >= walkLayer ? 1 : 0].push(tile);
    }
    return layers;
  }
  function walkRenderer(proto, method, draw) {
    const original = proto[method];
    if (typeof original !== 'function') return;
    proto[method] = function(startX, startY, x, y) {
      const walkLayer = this._mapData === $dataMap?.data ? readWalkLayer($dataMap) : 0;
      if (!walkLayer) return original.apply(this, arguments);
      const mapX = startX + x, mapY = startY + y;
      draw(this, splitTiles(this, mapX, mapY, walkLayer), x, y, mapX, mapY);
    };
  }
  function paintTile(tilemap, target, tile, x, y, prefix) {
    if (tile < 0) tilemap[prefix + 'Shadow'](target, -tile, x, y);
    else if (tile >= TABLE_EDGE_OFFSET) tilemap[prefix + 'TableEdge'](target, tile - TABLE_EDGE_OFFSET, x, y);
    else tilemap[prefix + 'Tile'](target, tile, x, y);
  }
  function installUpperLayerAlpha() {
    if (typeof Tilemap !== 'function' || !Tilemap.Renderer || !Tilemap.Layer) return;
    if (Tilemap.Renderer.prototype._rsAlphaPatched) return;
    Tilemap.Renderer.prototype._rsAlphaPatched = true;
    const origCreateShader = Tilemap.Renderer.prototype._createShader;
    Tilemap.Renderer.prototype._createShader = function() {
      try {
        if (typeof PIXI !== 'undefined' && PIXI.Shader && PIXI.Program) {
          const vertexSrc =
            'attribute float aTextureId;' +
            'attribute vec4 aFrame;' +
            'attribute vec2 aSource;' +
            'attribute vec2 aDest;' +
            'uniform mat3 uProjectionMatrix;' +
            'varying vec4 vFrame;' +
            'varying vec2 vTextureCoord;' +
            'varying float vTextureId;' +
            'void main(void) {' +
            '  vec3 position = uProjectionMatrix * vec3(aDest, 1.0);' +
            '  gl_Position = vec4(position, 1.0);' +
            '  vFrame = aFrame;' +
            '  vTextureCoord = aSource;' +
            '  vTextureId = aTextureId;' +
            '}';
          const fragmentSrc =
            'varying vec4 vFrame;' +
            'varying vec2 vTextureCoord;' +
            'varying float vTextureId;' +
            'uniform sampler2D uSampler0;' +
            'uniform sampler2D uSampler1;' +
            'uniform sampler2D uSampler2;' +
            'uniform float uAlpha;' +
            'void main(void) {' +
            '  vec2 textureCoord = clamp(vTextureCoord, vFrame.xy, vFrame.zw);' +
            '  int textureId = int(vTextureId);' +
            '  vec4 color;' +
            '  if (textureId < 0) {' +
            '    color = vec4(0.0, 0.0, 0.0, 0.5);' +
            '  } else if (textureId == 0) {' +
            '    color = texture2D(uSampler0, textureCoord / 2048.0);' +
            '  } else if (textureId == 1) {' +
            '    color = texture2D(uSampler1, textureCoord / 2048.0);' +
            '  } else if (textureId == 2) {' +
            '    color = texture2D(uSampler2, textureCoord / 2048.0);' +
            '  }' +
            '  gl_FragColor = color * uAlpha;' +
            '}';
          const next = new PIXI.Shader(PIXI.Program.from(vertexSrc, fragmentSrc), {
            uSampler0: 0,
            uSampler1: 1,
            uSampler2: 2,
            uProjectionMatrix: new PIXI.Matrix(),
            uAlpha: 1.0,
          });
          if (next && next.uniformGroup && next.uniforms) return next;
        }
      } catch { }
      return origCreateShader.call(this);
    };
    // 按 24×24 子格覆盖轮次（pass）将同一 Tilemap.Layer 内的交错图块稳定分层重排并分批绘制：
    // 严格保持同一像素处原有先后顺序，同时避免单次 gl.drawElements 内交错叠加地板与半透明家具
    // 在部分硬件 GPU（如 Intel UHD / Gen12 D3D11 ANGLE）触发 ROP 混合缓存冒险产生 1~2px 纯黑横线。
    const origUpdateVB = Tilemap.Layer.prototype._updateVertexBuffer;
    if (typeof origUpdateVB === 'function') {
      Tilemap.Layer.prototype._updateVertexBuffer = function() {
        const raw = this._elements;
        if (raw && raw.length > 1) {
          const occ = new Map();
          const buckets = [];
          for (let i = 0; i < raw.length; i++) {
            const el = raw[i];
            const dx = el[3], dy = el[4], w = el[5], h = el[6];
            const qx0 = Math.floor(dx / 24);
            const qy0 = Math.floor(dy / 24);
            const qx1 = Math.floor((dx + Math.max(1, w) - 1) / 24);
            const qy1 = Math.floor((dy + Math.max(1, h) - 1) / 24);
            let pass = 0;
            for (let qy = qy0; qy <= qy1; qy++) {
              for (let qx = qx0; qx <= qx1; qx++) {
                const k = (qy << 16) ^ (qx & 0xffff);
                const cur = occ.get(k) || 0;
                if (cur > pass) pass = cur;
              }
            }
            const nextPass = pass + 1;
            for (let qy = qy0; qy <= qy1; qy++) {
              for (let qx = qx0; qx <= qx1; qx++) {
                occ.set((qy << 16) ^ (qx & 0xffff), nextPass);
              }
            }
            let bucket = buckets[pass];
            if (!bucket) bucket = buckets[pass] = [];
            bucket.push(el);
          }
          const ordered = [];
          const batches = [];
          for (let p = 0; p < buckets.length; p++) {
            const list = buckets[p];
            if (!list || !list.length) continue;
            batches.push([ordered.length * 6, list.length * 6]);
            for (let j = 0; j < list.length; j++) ordered.push(list[j]);
          }
          this._elements = ordered;
          this._rsPassBatches = batches;
        } else {
          this._rsPassBatches = null;
        }
        return origUpdateVB.call(this);
      };
    }
    const origRender = Tilemap.Layer.prototype.render;
    Tilemap.Layer.prototype.render = function(renderer) {
      if (this.visible === false || this.renderable === false) return;
      const tilemapRenderer = renderer?.plugins?.rpgtilemap;
      if (tilemapRenderer) {
        let shader = tilemapRenderer.getShader?.();
        if (shader && shader.uniformGroup && shader.uniforms.uAlpha === undefined) {
          tilemapRenderer.contextChange?.();
          shader = tilemapRenderer.getShader?.();
        }
        if (shader && shader.uniformGroup && shader.uniforms.uAlpha !== undefined) {
          shader.uniforms.uAlpha = typeof this.worldAlpha === 'number' ? this.worldAlpha : 1.0;
        }
      }
      // 若已分批且标准 MZ Tilemap.Layer 管线字段完整，则按 pass 依次 draw，彻底规避同批次重叠黑线
      if (tilemapRenderer && this._vao && typeof this._updateIndexBuffer === 'function' &&
          typeof this._updateVertexBuffer === 'function' && renderer?.geometry && renderer?.state) {
        const gl = renderer.gl;
        const shader = tilemapRenderer.getShader();
        const matrix = shader.uniforms.uProjectionMatrix;
        renderer.batch.setObjectRenderer(tilemapRenderer);
        renderer.projection.projectionMatrix.copyTo(matrix);
        matrix.append(this.worldTransform);
        renderer.shader.bind(shader);
        if (this._needsTexturesUpdate) {
          tilemapRenderer.updateTextures(renderer, this._images);
          this._needsTexturesUpdate = false;
        }
        tilemapRenderer.bindTextures(renderer);
        renderer.geometry.bind(this._vao, shader);
        this._updateIndexBuffer();
        if (this._needsVertexUpdate) {
          this._updateVertexBuffer();
          this._needsVertexUpdate = false;
        }
        renderer.geometry.updateBuffers();
        const numElements = this._elements.length;
        if (numElements > 0) {
          renderer.state.set(this._state);
          const batches = this._rsPassBatches;
          if (batches && batches.length > 1) {
            for (let i = 0; i < batches.length; i++) {
              renderer.geometry.draw(gl.TRIANGLES, batches[i][1], batches[i][0]);
            }
          } else {
            renderer.geometry.draw(gl.TRIANGLES, numElements * 6, 0);
          }
        }
        return;
      }
      return origRender.call(this, renderer);
    };
  }
  function installWalkRenderer() {
    if (typeof Tilemap !== 'function') return;
    installUpperLayerAlpha();
    // 使用各版本原有的上下两张绘制面。角色精灵和事件优先级继续由引擎排序。
    if (Tilemap.prototype._addSpot) {
      walkRenderer(Tilemap.prototype, '_addSpot', (t, groups, x, y) => {
        const targets = [t._lowerLayer, t._upperLayer];
        for (const [i, tiles] of groups.entries()) {
          for (const tile of tiles) paintTile(t, targets[i], tile, x * t._tileWidth, y * t._tileHeight, '_add');
        }
      });
      return;
    }
    // MV 的 Canvas 模式使用环形位图和格子缓存。
    walkRenderer(Tilemap.prototype, '_paintTiles', (t, groups, _x, _y, mx, my) => {
      const dx = ((mx * t._tileWidth % t._layerWidth) + t._layerWidth) % t._layerWidth;
      const dy = ((my * t._tileHeight % t._layerHeight) + t._layerHeight) % t._layerHeight;
      const lx = dx / t._tileWidth, ly = dy / t._tileHeight;
      const targets = [t._lowerBitmap, t._upperBitmap];
      for (const [i, tiles] of groups.entries()) {
        const last = t._readLastTiles(i, lx, ly);
        const animated = t._frameUpdated && tiles.some(tile => Tilemap.isTileA1(tile));
        if (!animated && tiles.length === last.length && tiles.every((tile, j) => tile === last[j])) continue;
        targets[i].clearRect(dx, dy, t._tileWidth, t._tileHeight);
        for (const tile of tiles) paintTile(t, targets[i], tile, dx, dy, '_draw');
        t._writeLastTiles(i, lx, ly, tiles);
      }
    });
    if (typeof ShaderTilemap === 'function') {
      walkRenderer(ShaderTilemap.prototype, '_paintTiles', (t, groups, x, y) => {
        const targets = [t.lowerLayer.children[0], t.upperLayer.children[0]];
        for (const [i, tiles] of groups.entries()) {
          for (const tile of tiles) paintTile(t, targets[i], tile, x * t._tileWidth, y * t._tileHeight, '_draw');
        }
      });
    }
  }

  // 游戏运行时按当前地图数据查询，避免把通行和高低层复制进存档。
  function install() {
    installWalkRenderer();
    const characterName = Game_Player.prototype.characterName, characterIndex = Game_Player.prototype.characterIndex;
    Game_Player.prototype.characterName = function() { return swimmingGraphic(this)?.name ?? characterName.call(this); };
    Game_Player.prototype.characterIndex = function() { return swimmingGraphic(this)?.index ?? characterIndex.call(this); };
    Game_Map.prototype.rpgStudioLightStatus = function() {
      const lights = readLights($dataMap);
      const daylight = readDaylight($dataMap);
      return computeLightingStatus(daylight, lights, currentWorldMinute(), this.mapId(), currentWorldDay());
    };
    Game_Map.prototype.rpgStudioRoomLightsOn = function() {
      return this.rpgStudioLightStatus().roomLightsOn;
    };
    Game_Map.prototype.rpgStudioSetRoomLights = function(enabled, silent = false) {
      const lights = readLights($dataMap);
      if (!lights.some(l => l.role === 'indoor')) return { ok: false, reason: 'no_indoor_lights' };
      const minute = currentWorldMinute();
      const phase = lightPhaseOf(minute);
      if (enabled && phase === 'curfew') return { ok: false, reason: 'curfew' };
      const day = currentWorldDay();
      const group = phase === 'day' ? 'day' : 'evening';
      $gameSystem._rpgStudioRoomLights ||= {};
      $gameSystem._rpgStudioRoomLights[this.mapId()] = { on: Boolean(enabled), day, group };
      if (!silent) playSwitchClick(Boolean(enabled));
      return { ok: true, on: Boolean(enabled), phase };
    };
    Game_Map.prototype.rpgStudioToggleRoomLights = function(silent = false) {
      return this.rpgStudioSetRoomLights(!this.rpgStudioRoomLightsOn(), silent);
    };
    Game_Map.prototype.rpgStudioResetRoomLights = function() {
      if ($gameSystem) $gameSystem._rpgStudioRoomLights = {};
    };
    Game_Map.prototype.rpgStudioSetLight = function(key, enabled) {
      if (key === 'room') return this.rpgStudioSetRoomLights(enabled, false).ok;
      const light = readLights($dataMap).find(l => lightKey(l) === key);
      if (!light || (enabled && light.role === 'indoor' && lightPhaseOf(currentWorldMinute()) === 'curfew')) return false;
      this._rsLightStates ||= {};
      this._rsLightStates[this.mapId()] ||= {};
      this._rsLightStates[this.mapId()][key] = enabled;
      return true;
    };
    Game_Map.prototype.rpgStudioSetLightRange = function(key, radius, angle) {
      if (!validLightRange(radius, angle) || !readLights($dataMap).some(light => lightKey(light) === key)) return false;
      this._rsLightRanges ||= {};
      this._rsLightRanges[this.mapId()] ||= {};
      this._rsLightRanges[this.mapId()][key] = { radius, angle };
      return true;
    };
    const triggerButtonAction = Game_Player.prototype.triggerButtonAction;
    Game_Player.prototype.triggerButtonAction = function() {
      if (triggerButtonAction.call(this)) return true;
      if (!Input.isTriggered('ok')) return false;
      const x = $gameMap.roundXWithDirection(this.x, this.direction());
      const y = $gameMap.roundYWithDirection(this.y, this.direction());
      const hidden = $gameMap._rsHiddenLayers?.[$gameMap.mapId()] || 0;
      const light = readLights($dataMap).find(light => light.target === 'tile' && light.interact &&
        !(light.layer && (hidden & (1 << (light.layer - 1)))) && ((light.x === x && light.y === y) || this.pos(light.x, light.y)));
      if (!light) return false;
      const key = lightKey(light);
      const states = $gameMap._rsLightStates?.[$gameMap.mapId()] || {};
      const enabled = light.role === 'indoor' ? indoorActive(light,
        roomLightDefault($gameMap.mapId(), lightPhaseOf(currentWorldMinute()), currentWorldDay(), lightingRules()), states)
        : states[key] ?? light.enabled;
      return $gameMap.rpgStudioSetLight(key, !enabled);
    };
    const checkPassage = Game_Map.prototype.checkPassage;
    Game_Map.prototype.checkPassage = function(x, y, bit) {
      // 方向旗标用于步行通行。船只、飞艇仍使用原生图块旗标。
      if (bit === 0x01 || bit === 0x02 || bit === 0x04 || bit === 0x08) {
        const passage = passageAt($dataMap, x, y);
        if (passage !== PASSAGE.DEFAULT) return passage === PASSAGE.OPEN;
        if (readWalkLayer($dataMap)) {
          const tiles = this.tileEventsXy(x, y).map(event => event.tileId());
          const flag = walkTileFlag($dataMap, this.tilesetFlags(), x, y, tiles);
          return flag !== undefined && !(flag & bit);
        }
      }
      return checkPassage.call(this, x, y, bit);
    };
    if (typeof Spriteset_Map !== 'undefined') {
      const destroy = Spriteset_Map.prototype.destroy;
      Spriteset_Map.prototype.destroy = function(options) {
        const bitmap = this._studioShade?.bitmap;
        const glowBitmap = this._studioGlow?.bitmap;
        this._studioWinStamps?.clear?.();
        clearForegroundWalls(this);
        destroy.call(this, options);
        bitmap?.destroy?.();
        glowBitmap?.destroy?.();
      };
      const update = Spriteset_Map.prototype.update;
      Spriteset_Map.prototype.update = function() {
        update.call(this);
        updateLighting(this);
        updateCharacterShadows(this);
        updateForegroundWalls(this);
      };
    }
    const terrainByMap = new WeakMap();
    function mapEdgePassable(x, y, d) {
      if (!$dataMap) return true;
      if (!terrainByMap.has($dataMap)) terrainByMap.set($dataMap, readTerrain($dataMap.note, $dataMap.width, $dataMap.height));
      const data = terrainByMap.get($dataMap);
      if (!data.length) return true;
      const x2 = $gameMap.roundXWithDirection(x, d), y2 = $gameMap.roundYWithDirection(y, d);
      return edgePassable(data[y * $dataMap.width + x] || 0, data[y2 * $dataMap.width + x2] || 0, d);
    }
    const isMapPassable = Game_CharacterBase.prototype.isMapPassable;
    Game_CharacterBase.prototype.isMapPassable = function(x, y, d) {
      return isMapPassable.call(this, x, y, d) && mapEdgePassable(x, y, d);
    };

    // 引擎会在撞到事件时尝试触发它，隔着断崖时也要检查高度。
    function touchesAcrossCliff(actor, x, y) {
      if (actor.pos(x, y)) return false;
      for (const d of [actor.direction(), 2, 4, 6, 8]) {
        if (x === $gameMap.roundXWithDirection(actor.x, d) && y === $gameMap.roundYWithDirection(actor.y, d)) {
          return !mapEdgePassable(actor.x, actor.y, d);
        }
      }
      return false;
    }
    const startMapEvent = Game_Player.prototype.startMapEvent;
    Game_Player.prototype.startMapEvent = function(x, y, triggers, normal) {
      if (normal && !this.isInVehicle() && !this.isThrough() && !this.isDebugThrough()) {
        if (touchesAcrossCliff(this, x, y)) return;
        const d = this.direction();
        const x1 = $gameMap.roundXWithDirection(this.x, d), y1 = $gameMap.roundYWithDirection(this.y, d);
        if ($gameMap.isCounter(x1, y1) && x === $gameMap.roundXWithDirection(x1, d) && y === $gameMap.roundYWithDirection(y1, d) &&
            (!mapEdgePassable(this.x, this.y, d) || !mapEdgePassable(x1, y1, d))) return;
      }
      startMapEvent.call(this, x, y, triggers, normal);
    };
    const checkEventTriggerTouch = Game_Event.prototype.checkEventTriggerTouch;
    Game_Event.prototype.checkEventTriggerTouch = function(x, y) {
      if (this.isThrough() || !touchesAcrossCliff(this, x, y)) checkEventTriggerTouch.call(this, x, y);
    };

    const performTransfer = Game_Player.prototype.performTransfer;
    Game_Player.prototype.performTransfer = function() {
      const mapId = $gameMap.mapId();
      performTransfer.call(this);
      // 同图传送、读档重载、从菜单返回时，保持剧情刚设定的天气。
      if ($gameMap.mapId() === mapId) return;
      const weather = readWeather($dataMap.note);
      if (weather.type !== 'inherit') $gameScreen.changeWeather(weather.type, weather.power, weather.frames);
    };
  }

  const api = { MAX_LEVEL, WEATHER_TYPES, LIGHT_MODES, DAYLIGHT_MODES, LIGHT_SCHEDULES, LIGHT_ROLES, LIGHT_MAX_RADIUS, LIGHT_DEFAULT_ANGLE, LAYER_COUNT, LAYER_NAME_LIMIT, PASSAGE, level, direction, cell, validCell, edgePassable,
    readTerrain, writeTerrain, readPassage, writePassage, validPassage, passageAt, readWeather, writeWeather,
    normalizeLayerNames, readLayerNames, layerLabel, validWalkLayer, readWalkLayer, walkTileFlag,
    lightKey, lightShape, validLightRange, validLight, normalizeLight, readLights, readForeground,
    validDaylight, readDaylight, validLightColor, validLightSchedule, validLightRole, daylightProfile, lightTimeFactor, lightPhaseOf, resolveRoomLightsOn, computeLightingStatus,
    tileRuleId, tileRule, makeLightBlockers, lightReachesTile, mapNote, writeMapNote };
  if (typeof Game_Map === 'function') install();
  else if (typeof module === 'object' && module.exports) module.exports = api;
  else window.RpgStudioMapEffects = api;
})();
