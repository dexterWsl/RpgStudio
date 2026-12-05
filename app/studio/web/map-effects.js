/*:
 * @target MZ
 * @plugindesc rpgStudio 地图通行、高低差、天气和照明（MV / MZ）
 * @help 请在 rpgStudio 的「通行」「高低差」和「天气与照明」中编辑地图效果。
 */
'use strict';
(() => {
  const MAX_LEVEL = 8;
  const DIRECTIONS = [0, 2, 4, 6, 8]; // 台阶箭头从低处指向高处
  const CODES = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghi';
  const PASSAGE = { DEFAULT: 0, OPEN: 1, BLOCKED: 2 };
  const PASSAGE_CODES = '012';
  const WEATHER_TYPES = ['inherit', 'none', 'rain', 'storm', 'snow'];
  const LIGHT_MODES = ['circle', 'flashlight'];
  const LIGHT_ANGLES = { 2: Math.PI / 2, 4: Math.PI, 6: 0, 8: -Math.PI / 2 };
  const LIGHT_MAX_RADIUS = 256;
  const LIGHT_DEFAULT_ANGLE = 60;
  const LAYER_COUNT = 4;
  const LAYER_NAME_LIMIT = 24;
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
    return light.target === 'player' || (light.target === 'tile' &&
      Number.isInteger(light.x) && light.x >= 0 && light.x < width &&
      Number.isInteger(light.y) && light.y >= 0 && light.y < height &&
      [2, 4, 6, 8].includes(light.direction) &&
      (light.layer == null || (Number.isInteger(light.layer) && light.layer >= 0 && light.layer <= 4)) &&
      (light.interact == null || typeof light.interact === 'boolean'));
  }
  function normalizeLight({ target, x, y, mode, radius, angle, direction, brightness, enabled, layer, interact }) {
    const light = { target, mode, radius, brightness: brightness ?? 100, enabled: enabled ?? true };
    if (angle != null && angle !== LIGHT_DEFAULT_ANGLE) light.angle = angle;
    return target === 'player' ? light : { ...light, x, y, direction, layer: layer ?? 0, interact: interact ?? true };
  }
  function readLights(map) {
    if (!map) return [];
    if (Array.isArray(map.rpgStudioLights)) return map.rpgStudioLights
      .filter(light => validLight(light, map.width, map.height)).map(normalizeLight);
    const light = { target: 'player', mode: map.rpgStudioLightMode === 'flashlight' ? 'flashlight' : 'circle', radius: map.rpgStudioLightRadius };
    return validLight(light, map.width, map.height) ? [normalizeLight(light)] : [];
  }
  function lightShape(ctx, x, y, radius, mode, direction, aperture = LIGHT_DEFAULT_ANGLE) {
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
    for (let z = 3; z >= 0; z--) {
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
      spriteset._studioStamps = new Map();
      spriteset._studioLightFrame = '';
    }
    const lights = spriteset._studioLights || [];
    if (!lights.length) {
      if (spriteset._studioShade) spriteset._studioShade.visible = false;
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
    const anyOn = lights.some(light => (states[lightKey(light)] ?? light.enabled) && !(light.layer && (hidden & (1 << (light.layer - 1)))));
    if (!anyOn && !lights.some(light => light.enabled)) {
      if (spriteset._studioShade) spriteset._studioShade.visible = false;
      spriteset._studioLightFrame = '';
      return;
    }
    const frame = [w, h, $gameMap.displayX(), $gameMap.displayY(), screenX, screenY, facing, hidden, JSON.stringify(states), JSON.stringify(ranges)].join('/');
    if (!reset && spriteset._studioLightFrame === frame) return;
    if (!spriteset._studioShade) {
      spriteset._studioShade = new Sprite();
      spriteset._baseSprite.addChild(spriteset._studioShade);
    }
    const shade = spriteset._studioShade;
    if (!shade.bitmap || shade.bitmap.width !== w || shade.bitmap.height !== h) {
      const old = shade.bitmap;
      shade.bitmap = new Bitmap(w, h);
      old?.destroy?.();
    }
    const { bitmap } = shade, ctx = bitmap.context;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = lights.some(light => light.mode === 'flashlight') ? 'rgba(0,0,0,.985)' : 'rgba(0,0,0,.97)';
    ctx.fillRect(0, 0, w, h);
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    const stamps = spriteset._studioStamps, usedStamps = new Set();
    for (const light of lights) {
      const id = lightKey(light);
      if (!(states[id] ?? light.enabled) || (light.layer && (hidden & (1 << (light.layer - 1))))) continue;
      const follow = light.target === 'player';
      const x = follow ? screenX : ($gameMap.adjustX(light.x) + .5) * tileW;
      const y = follow ? screenY : ($gameMap.adjustY(light.y) + .5) * tileH;
      const radius = (ranges[id]?.radius ?? light.radius) * tileW;
      const angle = light.mode === 'flashlight' ? (ranges[id]?.angle ?? light.angle ?? LIGHT_DEFAULT_ANGLE) : 360;
      const margin = radius * 1.16 + 4;
      if (x + margin < 0 || y + margin < 0 || x - margin > w || y - margin > h) continue;
      // 光束是软渐变，复用小尺寸纹理，避免大半径光源各占一张大画布。
      const stampRadius = Math.min(radius, 144);
      const key = light.mode + '/' + stampRadius + '/' + angle;
      if (!stamps.has(key)) stamps.set(key, lightStamp(stampRadius, light.mode, angle));
      usedStamps.add(key);
      const stamp = stamps.get(key);
      ctx.save();
      if (blocks) clipBlockedLight(ctx, blocks, x, y, margin, tileW, tileH, w, h);
      ctx.globalAlpha = light.brightness / 100;
      ctx.translate(x, y);
      if (light.mode === 'flashlight') ctx.rotate(LIGHT_ANGLES[follow ? facing : light.direction] || 0);
      ctx.scale(radius / stampRadius, radius / stampRadius);
      ctx.drawImage(stamp, -stamp.width / 2, -stamp.height / 2);
      ctx.restore();
    }
    ctx.restore();
    for (const key of stamps.keys()) if (!usedStamps.has(key)) stamps.delete(key);
    if (bitmap._baseTexture) bitmap._baseTexture.update(); else bitmap._setDirty();
    shade.visible = true;
    spriteset._studioLightFrame = frame;
  }

  // 游戏运行时按当前地图数据查询，避免把通行和高低层复制进存档。
  function install() {
    const characterName = Game_Player.prototype.characterName, characterIndex = Game_Player.prototype.characterIndex;
    Game_Player.prototype.characterName = function() { return swimmingGraphic(this)?.name ?? characterName.call(this); };
    Game_Player.prototype.characterIndex = function() { return swimmingGraphic(this)?.index ?? characterIndex.call(this); };
    Game_Map.prototype.rpgStudioSetLight = function(key, enabled) {
      if (!readLights($dataMap).some(light => lightKey(light) === key)) return false;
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
      const enabled = $gameMap._rsLightStates?.[$gameMap.mapId()]?.[key] ?? light.enabled;
      return $gameMap.rpgStudioSetLight(key, !enabled);
    };
    const checkPassage = Game_Map.prototype.checkPassage;
    Game_Map.prototype.checkPassage = function(x, y, bit) {
      // 方向旗标用于步行通行。船只、飞艇仍使用原生图块旗标。
      if (bit === 0x01 || bit === 0x02 || bit === 0x04 || bit === 0x08) {
        const passage = passageAt($dataMap, x, y);
        if (passage !== PASSAGE.DEFAULT) return passage === PASSAGE.OPEN;
      }
      return checkPassage.call(this, x, y, bit);
    };
    if (typeof Spriteset_Map !== 'undefined') {
      const destroy = Spriteset_Map.prototype.destroy;
      Spriteset_Map.prototype.destroy = function(options) {
        const bitmap = this._studioShade?.bitmap;
        destroy.call(this, options);
        bitmap?.destroy?.();
      };
      const update = Spriteset_Map.prototype.update;
      Spriteset_Map.prototype.update = function() {
        update.call(this);
        updateLighting(this);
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

  const api = { MAX_LEVEL, WEATHER_TYPES, LIGHT_MODES, LIGHT_MAX_RADIUS, LIGHT_DEFAULT_ANGLE, LAYER_COUNT, LAYER_NAME_LIMIT, PASSAGE, level, direction, cell, validCell, edgePassable,
    readTerrain, writeTerrain, readPassage, writePassage, validPassage, passageAt, readWeather, writeWeather,
    normalizeLayerNames, readLayerNames, layerLabel,
    lightKey, lightShape, validLightRange, validLight, normalizeLight, readLights,
    tileRuleId, tileRule, makeLightBlockers, lightReachesTile, mapNote, writeMapNote };
  if (typeof Game_Map === 'function') install();
  else if (typeof module === 'object' && module.exports) module.exports = api;
  else window.RpgStudioMapEffects = api;
})();
