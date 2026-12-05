'use strict';
// 图块集：新建 / 改名字、每页用哪张图、每一格的通行（○ 能走 / × 不能走 / ☆ 盖在人物上面）和其它标记
//   GET  tileset?id=            一个图块集的全部设置 + 能选的图（img/tilesets）
//   POST tileset/save { id, name, mode, names, flags, note }   id 不给 = 新建；flags 可以是完整数组，也可以是 { 编号: 值 } 只改几格
//   通行的值照 RPG Maker：低 4 位 = 下左右上不能走，0x10 = ☆，0x20 梯子、0x40 草丛、0x80 柜台、0x100 伤害地形
const { need, int, UserError } = require('../lib/util.js');
const Maps = require('../core/maps.js');
const Effects = require('../core/map-effects.js');
const TM = require('../web/tilemap.js');
const { templates } = require('../core/map-templates.js');

const SLOTS = ['A1', 'A2', 'A3', 'A4', 'A5', 'B', 'C', 'D', 'E'];

module.exports = function (ctx) {
  const { project, views } = ctx;
  const tileIds = id => TM.isAuto(id) ? Array.from({ length: 48 }, (_, i) => id + i) : [id];
  function selectedTiles(ts, values) {
    need(ts, '找不到这张地图的图块集');
    need(Array.isArray(values) && values.length, '请选择要设置的图块');
    const palette = new Set(TM.paletteTabs(ts.tilesetNames || []).flatMap(tab => tab.cells));
    const ids = [...new Set(values.map(value => Effects.tileRuleId(int(value, '图块编号不对'))))];
    need(ids.every(id => id > 0 && palette.has(id)), '选中的图块不属于这张地图的图块集');
    return ids;
  }
  function tileRulesView(ts, ids) {
    const cells = ids.map(id => ({
      id, flags: tileIds(id).map(tile => ts.flags?.[tile] || 0), rule: ts.rpgStudioTileRules?.[id] || {},
    }));
    return { tileset: ts.id, cells, templates,
      hash: Maps.hashData([ts.tilesetNames, cells]) };
  }
  function settingsOf(body) {
    const mask = int(body.mask ?? 0, '图块旗标不对'), bits = int(body.bits ?? 0, '图块旗标不对');
    need(mask >= 0 && mask <= 0x7fff && bits >= 0 && bits <= 0x7fff && !(bits & ~mask), '图块旗标不对');
    const changes = body.rule ?? {};
    need(changes && typeof changes === 'object' && !Array.isArray(changes) &&
      Object.keys(changes).every(key => ['blockLight', 'swim', 'interaction'].includes(key)), '图块规则不对');
    const rule = { ...changes };
    if ('blockLight' in rule) need(typeof rule.blockLight === 'boolean', '挡光设置不对');
    if ('interaction' in rule) need(rule.interaction === '' || Object.hasOwn(templates, rule.interaction), '交互模板不对');
    if (rule.swim != null) {
      const image = views.checkImage({ characterName: rule.swim.name, characterIndex: rule.swim.index }, null);
      need(image.characterName, '请选择泳姿行走图');
      rule.swim = { name: image.characterName, index: image.characterIndex };
    }
    return { mask, bits, rule };
  }
  function view(id) {
    const ts = (project.read('Tilesets.json') || [])[id];
    need(ts, '图块集 ' + id + ' 不存在');
    const names = SLOTS.map((_, i) => String((ts.tilesetNames || [])[i] || ''));
    return {
      id, name: ts.name || '', mode: ts.mode || 0, note: ts.note || '', names, slots: SLOTS,
      missing: names.filter(n => n && !project.findImage('tilesets', n)),
      flags: Array.from({ length: 8192 }, (_, i) => Number((ts.flags || [])[i]) || 0),
      images: project.listImages('tilesets'),
      usedBy: project.mapList().filter(m => { try { return (project.map(m.id) || {}).tilesetId === id; } catch { return false; } }).map(m => ({ id: m.id, name: m.name })),
    };
  }
  return {
    get: {
      tileset: (T, q) => view(int(q('id'), '图块集编号不对')),
      'map/tile-rules'(T, q) {
        const map = project.map(int(q('map'), '地图编号不对'));
        need(map, '找不到这张地图');
        const ts = (project.read('Tilesets.json') || [])[map.tilesetId];
        return tileRulesView(ts, selectedTiles(ts, String(q('ids') || '').split(',')));
      },
    },
    post: {
      'map/tile-rules'(T, b) {
        const map = project.map(int(b.map, '地图编号不对'));
        need(map && map.tilesetId === b.tileset, '地图使用的图块集已更改，请重新选择');
        const { mask, bits, rule } = settingsOf(b);
        const { result } = T.store.edit(['Tilesets.json'], docs => {
          const ts = docs['Tilesets.json'][map.tilesetId];
          const ids = selectedTiles(ts, b.ids);
          need(tileRulesView(ts, ids).hash === b.hash, '所选图块已被修改，请重新打开设置');
          const rules = { ...ts.rpgStudioTileRules };
          if (mask) {
            const flags = ts.flags ||= [];
            while (flags.length < TM.ID.MAX) flags.push(0);
            for (const id of ids) for (const tile of tileIds(id)) flags[tile] = ((flags[tile] || 0) & ~mask) | bits;
          }
          for (const id of ids) {
            const next = { ...rules[id], ...rule };
            for (const key of Object.keys(rule)) if (!next[key]) delete next[key];
            if (Object.keys(next).length) rules[id] = next;
            else delete rules[id];
          }
          if (Object.values(rules).some(value => value.blockLight || value.swim) && !ctx.workDataDir()) {
            Effects.ensure(project.gameRoot(), ctx.backupsDir());
          }
          if (Object.keys(rules).length) ts.rpgStudioTileRules = rules;
          else delete ts.rpgStudioTileRules;
          return { flags: ts.flags || [], rules };
        });
        return result;
      },
      'map/vehicle'(T, b) {
        const type = String(b.type || ''), map = int(b.map), x = int(b.x), y = int(b.y);
        need(['boat', 'ship', 'airship'].includes(type), '请选择载具');
        const m = project.map(map);
        need(m && x >= 0 && y >= 0 && x < m.width && y < m.height, '载具位置在地图外');
        T.store.edit(['System.json'], docs => {
          const sys = docs['System.json'];
          const vehicle = sys[type] ||= {};
          if (b.image) {
            const picture = views.checkImage(b.image, null);
            vehicle.characterName = picture.characterName;
            vehicle.characterIndex = picture.characterIndex;
          }
          need(vehicle.characterName, '请为载具选一张行走图');
          Object.assign(vehicle, { startMapId: map, startX: x, startY: y });
        });
        return { type };
      },
      'tileset/save'(T, b) {
        let id = b.id == null || b.id === '' || Number(b.id) === 0 ? 0 : int(b.id, '图块集编号不对');
        const names = b.names != null ? SLOTS.map((_, i) => String((b.names || [])[i] || '').trim()) : null;
        if (names) for (const n of names) if (n) need(project.findImage('tilesets', n), '图「' + n + '」不在 img/tilesets 里');
        T.store.edit(['Tilesets.json'], docs => {
          const arr = docs['Tilesets.json'];
          if (!id) {
            id = arr.findIndex((t, i) => i > 0 && !t);
            if (id < 0) { id = arr.length; arr.push(null); }
            need(id <= 999, '图块集最多 999 个');
            arr[id] = { id, flags: new Array(8192).fill(0), mode: 1, name: '', note: '', tilesetNames: SLOTS.map(() => '') };
            arr[id].flags[0] = 0x10;
          }
          const ts = arr[id];
          need(ts, '图块集 ' + id + ' 不存在');
          if (b.name != null) ts.name = String(b.name).trim().slice(0, 40);
          if (b.note != null) ts.note = String(b.note).slice(0, 2000);
          if (b.mode != null) { const m = int(b.mode); need([0, 1, 2].includes(m), '类型只能是 0 世界 / 1 区域 / 2 VX 兼容'); ts.mode = m; }
          if (names) ts.tilesetNames = names;
          if (b.flags != null) {
            const f = Array.isArray(ts.flags) ? ts.flags.slice() : new Array(8192).fill(0);
            while (f.length < 8192) f.push(0);
            const put = (k, v) => {
              const i = int(k, '图块编号不对'), n = int(v, '通行设置要是整数');
              need(i >= 0 && i < 8192, '图块编号要在 0~8191');
              need(n >= 0 && n <= 0xffff, '通行设置的值不对');
              f[i] = n;
            };
            if (Array.isArray(b.flags)) b.flags.forEach((v, i) => put(i, v));
            else if (typeof b.flags === 'object') for (const [k, v] of Object.entries(b.flags)) put(k, v);
            else throw new UserError('通行设置的格式不对');
            // 编号 0 = B 页左上角的「空」格子，所有没画东西的图层都是它：必须是 ☆（不影响通行），跟 RPG Maker 编辑器一样不让改
            //   不然它的「×」会盖到每一个空格子上，整张地图都走不了
            f[0] = 0x10;
            ts.flags = f;
          }
        });
        return { id, view: view(id) };
      },
    },
  };
};
