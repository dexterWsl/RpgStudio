'use strict';
// 人物和小人：人物列表 / 人物页、新建改人物、手动关联、给人物新建数值、存行走图 / 头像
//   module.exports = ctx => ({ get, post })：get[路由](T, q, req) 返回 JSON；post[路由](T, body)
//   ctx 由 handler.js 组装：project / tools / where / hint / views（各模块互相用的视图）/ actions（全部 POST 动作）
const { need, int, UserError } = require('../lib/util.js');
const { writeLinks } = require('../core/people.js');
const { parsePassive, changeRule } = require('../core/variable-rules.js');
const directions = require('../core/directions.js');
const peopleMeta = require('../core/people-meta.js');
const spriteFrames = require('../core/sprite-frames.js');
const actorLooks = require('../core/actor-looks.js');
const layered = require('../core/layered-portrait.js');
const { screenOf } = require('../core/portrait-region.js');
const gameConfig = require('../core/game-config.js');
const fs = require('fs');
const path = require('path');
module.exports = function (ctx) {
  const { project, where, hint, tools, opts } = ctx;
  const V = ctx.views;
  const BUST_DIR = '立绘/';
  const validPortraitLabel = label => {
    const s = String(label || '').trim();
    return !!s && s.length <= 24 && !/[\s/\\:*?"<>|]/.test(s);
  };
  const validPortraitWho = who => {
    const s = String(who || '').trim();
    return !!s && s.length <= 40 && !/[\/\\:*?"<>|\x00-\x1f]/.test(s) && !s.includes('..');
  };
  function portraitsOf(T, who) {
    if (!validPortraitWho(who)) return [];
    const prefix = BUST_DIR + who + '_';
    const names = project.listImages('pictures').filter(n => n.startsWith(prefix) && !n.slice(prefix.length).includes('/'));
    const rows = names.map(picture => {
      const label = picture.slice(prefix.length);
      const size = project.imageSize('pictures', picture) || { w: 0, h: 0 };
      const uses = T.xref.of('picture', picture).length;
      return { label, picture, width: size.w, height: size.h, uses };
    });
    return rows.sort((a, b) => (a.label === '默认' ? -1 : b.label === '默认' ? 1 : a.label.localeCompare(b.label, 'zh-CN')));
  }
  function allPortraits(T) {
    const sys = project.sys();
    const layouts = layered.layoutsOf(sys);
    const actors = (project.read('Actors.json') || []).filter(a => a && a.id > 0 && String(a.name || '').trim());
    const picNames = project.listImages('pictures');
    const byWho = new Map();
    for (const pic of picNames) {
      const m = /^立绘\/(.+?)_([^/]+)$/.exec(pic);
      if (!m) continue;
      if (!byWho.has(m[1])) byWho.set(m[1], []);
      byWho.get(m[1]).push({ label: m[2], picture: pic, kind: 'image' });
    }
    const out = [];
    const seenWho = new Set();
    for (const a of actors) {
      const who = String(a.name).trim();
      seenWho.add(who);
      const list = (byWho.get(who) || []).slice();
      const layout = layouts[a.id];
      if (layout) {
        const faces = [layered.faceDefault, ...Object.keys(layout.faces || {})];
        for (const face of faces) {
          if (!list.some(x => x.label === face)) list.push({ label: face, picture: '', kind: 'layered' });
        }
      }
      list.sort((x, y) => (x.label === '默认' ? -1 : y.label === '默认' ? 1 : x.label.localeCompare(y.label, 'zh-CN')));
      out.push({ key: 'a' + a.id, actorId: a.id, name: who, portraits: list });
    }
    for (const [who, list] of byWho) {
      if (seenWho.has(who)) continue;
      list.sort((x, y) => (x.label === '默认' ? -1 : y.label === '默认' ? 1 : x.label.localeCompare(y.label, 'zh-CN')));
      out.push({ key: 's:' + who, actorId: 0, name: who, portraits: list });
    }
    return out;
  }
  function personView(T, key) {
    const p = T.people.get(key);
    need(p, '没有这个人物');
    const a = p.actorId ? (project.read('Actors.json') || [])[p.actorId] : null;
    const pages = [...p.pages.values()].sort((x, y) => (y.says - x.says) || (y.appears - x.appears)).map(e => ({ at: e.at, where: where(e.at), says: e.says, appears: e.appears }));
    const meta = peopleMeta.viewPeopleMeta(peopleMeta.readPeopleMeta(ctx.settings));
    const sys = project.sys();
    return {
      key, actorId: p.actorId || 0, name: p.name, speakerOnly: !!p.speakerOnly,
      actor: a ? { name: a.name || '', nickname: a.nickname || '', profile: a.profile || '', characterName: a.characterName || '', characterIndex: a.characterIndex || 0, faceName: a.faceName || '', faceIndex: a.faceIndex || 0, cursor: gameConfig.readNoteCursor(a.note) } : null,
      cursorOptions: gameConfig.cursorOptions(sys),
      lines: p.lines, pages, related: T.people.related(key, 40), links: p.links || [],
      hint: p.actorId ? hint('actor:' + p.actorId) : '',
      looks: p.actorId ? actorLooks.listOf(sys, p.actorId) : [],
      portraits: portraitsOf(T, p.name),
      hasLayeredPortrait: !!(p.actorId && layered.layoutsOf(sys)[p.actorId]),
      screen: screenOf(sys),
      meta, personMeta: meta.items[key] || { role: '', faction: '', tags: [] }, canWrite: !opts.readOnly,
    };
  }
  // 行走图 / 头像库：每张图被谁用（键 = 图名#第几个）
  function sheetList(T, sub) {
    const kind = sub === 'faces' ? 'face' : 'sprite';
    const uses = {};
    for (const [k, list] of T.xref.index().by) if (k.startsWith(kind + ':')) uses[k.slice(kind.length + 1)] = list.length;
    return project.listImages(sub).map(name => {
      const u = {};
      for (let i = 0; i < 8; i++) if (uses[name + '#' + i]) u[i] = uses[name + '#' + i];
      return { name, big: sub === 'characters' && /^[!]*\$/.test(name), object: /^[!$]*!/.test(name), uses: u };
    });
  }
  const pngSize = buf => (buf.length > 24 ? { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) } : { w: 0, h: 0 });
  function spriteGuide(T) {
    const groups = new Map();
    const frameMap = spriteFrames.all(project.sys());
    for (const sheet of sheetList(T, 'characters')) {
      if (sheet.object) continue;
      const size = project.imageSize('characters', sheet.name);
      if (!size) continue;
      const nFrames = frameMap[sheet.name]?.frames || 3;
      const width = size.w / (sheet.big ? nFrames : nFrames * 4), height = size.h / (sheet.big ? 4 : 8);
      if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) continue;
      const key = width + 'x' + height;
      if (!groups.has(key)) groups.set(key, { width, height, sheets: 0, uses: 0, sample: null });
      const group = groups.get(key);
      const ranked = Object.entries(sheet.uses).sort((a, b) => b[1] - a[1]);
      const [index, uses] = ranked[0] || [0, 0];
      group.sheets++;
      group.uses += ranked.reduce((sum, [, count]) => sum + count, 0);
      if (!group.sample || uses > group.sample.uses) group.sample = { name: sheet.name, index: Number(index), uses, big: sheet.big };
    }
    const sizes = [...groups.values()].sort((a, b) => b.uses - a.uses || b.sheets - a.sheets);
    const system = project.sys();
    const tileSize = Number(system.tileSize) || 48;
    return { sizes: sizes.slice(0, 3), tileSize, recommended: sizes[0] || { width: tileSize, height: tileSize }, canWrite: !opts.readOnly,
      leader: Number(system.partyMembers?.[0]) || 0, actors: project.rows('actor'), sideView: !!system.optSideView, startMap: Number(system.startMapId) || 0 };
  }
  function newActor(id, b) {
    return {
      id, battlerName: '', characterIndex: 0, characterName: '', classId: 1, equips: [0, 0, 0, 0, 0], faceIndex: 0, faceName: '',
      traits: [], initialLevel: 1, maxLevel: 99, name: String(b.name || '').trim().slice(0, 40), nickname: '', note: '', profile: '',
    };
  }
  function applyActor(a, b) {
    if (b.name != null) { const n = String(b.name).trim().slice(0, 40); need(n, '名字不能为空'); a.name = n; }
    if (b.nickname != null) a.nickname = String(b.nickname).slice(0, 40);
    if (b.profile != null) a.profile = String(b.profile).slice(0, 400);
    if (b.characterName != null) {
      const n = String(b.characterName);
      if (n) need(project.findImage('characters', n), '行走图「' + n + '」不存在');
      a.characterName = n;
      a.characterIndex = n && !/^[!]*\$/.test(n) ? int(b.characterIndex || 0) : 0;
      need(a.characterIndex >= 0 && a.characterIndex <= 7, '第几个只能是 0~7');
    }
    if (b.faceName != null) {
      const n = String(b.faceName);
      if (n) need(project.findImage('faces', n), '头像「' + n + '」不存在');
      a.faceName = n;
      a.faceIndex = n ? int(b.faceIndex || 0) : 0;
      need(a.faceIndex >= 0 && a.faceIndex <= 7, '头像第几个只能是 0~7');
    }
    if (b.battlerName != null) {
      const n = String(b.battlerName);
      if (n) need(project.findImage('sv_actors', n), '侧视战斗图「' + n + '」不存在');
      a.battlerName = n;
    }
  }
  Object.assign(V, { personView });
  return {
    get: {
      people: T => ({
        people: T.people.list(),
        meta: peopleMeta.viewPeopleMeta(peopleMeta.readPeopleMeta(ctx.settings)),
        looks: actorLooks.all(project.sys()),
        canWrite: !opts.readOnly,
      }),
      person: (T, q) => personView(T, String(q('key') || '')),
      'actor/looks': () => ({ actors: actorLooks.summaryAll(project) }),
      'actor/portraits': T => ({ people: allPortraits(T) }),
      sheets(T, q) {
        const sub = q('sub') === 'faces' ? 'faces' : 'characters';
        return {
          sub,
          sheets: sheetList(T, sub),
          frames: sub === 'characters' ? spriteFrames.all(project.sys()) : {},
          canWrite: !opts.readOnly,
        };
      },
      'sprite-guide': spriteGuide,
      'sheet-usage'(T, q) {
        const sub = q('sub') === 'faces' ? 'faces' : 'characters';
        const name = String(q('name') || ''), index = int(q('index') || 0);
        const all = T.xref.sheetRefs(sub, name).map(r => ({ ...r, where: where(r.at) }));
        const diagonal = directions.sheets(project.sys());
        return { refs: all.filter(r => Number(r.id.slice(r.id.lastIndexOf('#') + 1)) === index), sheetRefs: all,
          diagonal: sub === 'characters' && Object.hasOwn(diagonal, name) ? diagonal[name] : '',
          frameSpec: sub === 'characters' ? spriteFrames.of(project.sys(), name) : null,
          canDelete: !opts.readOnly && !!V.sheetFiles(sub, name).length };
      },
    },
    post: {
    'sheet/diagonal'(T, b) {
      const name = String(b.name || ''), other = String(b.sheet || '');
      T.store.edit(['System.json'], docs => directions.setSheet(ctx, docs['System.json'], name, other));
      return {};
    },
    // 多帧行走图设置：帧数、站立帧、循环模式、速度倍率
    'sprite/frames'(T, b) {
      const name = String(b.name || '').trim();
      const input = b.reset ? null : { frames: b.frames, idle: b.idle, loop: b.loop, speed: b.speed };
      let allFrames = {};
      T.store.edit(['System.json'], docs => {
        allFrames = spriteFrames.setSheetFrames(ctx, docs['System.json'], name, input);
      });
      return { frames: allFrames, spec: allFrames[name] || null };
    },
    // 人物关联多个小人（造型）增改删
    'actor/look/save'(T, b) {
      const actorId = int(b.actorId ?? b.id, '角色编号不对');
      let out = null;
      T.store.edit(['System.json'], docs => {
        out = actorLooks.saveLook(project, docs['System.json'], actorId, b);
      });
      return { look: out.look, looks: out.looks, person: personView(tools(), 'a' + actorId) };
    },
    'actor/look/delete'(T, b) {
      const actorId = int(b.actorId ?? b.id, '角色编号不对');
      let out = null;
      T.store.edit(['System.json'], docs => {
        out = actorLooks.deleteLook(docs['System.json'], actorId, b.name);
      });
      return { looks: out.looks, person: personView(tools(), 'a' + actorId) };
    },
    // 人物悬停鼠标形状（写入 Actors.json 备注 <RpgStudioCursor:xxx>）
    'actor/cursor'(T, b) {
      const actorId = int(b.actorId ?? b.id, '角色编号不对');
      need(project.has('actor', actorId), '角色不存在');
      const sysCfg = gameConfig.readConfig(project.sys());
      const customIds = new Set(sysCfg.cursor.customs.map(c => c.id));
      const cursor = gameConfig.sanitizeCursorValue(b.cursor, customIds, true);
      const files = cursor ? ['Actors.json', 'System.json'] : ['Actors.json'];
      T.store.edit(files, docs => {
        const actor = (docs['Actors.json'] || [])[actorId];
        need(actor, '角色不存在');
        actor.note = gameConfig.writeNoteCursor(actor.note, cursor);
        if (cursor && docs['System.json']) {
          const next = gameConfig.readConfig(docs['System.json']);
          next.cursor.enabled = true;
          docs['System.json'][gameConfig.KEY] = next;
          gameConfig.activate(ctx, docs['System.json']);
        }
      });
      return { cursor, person: personView(tools(), 'a' + actorId) };
    },
    // 人物整图立绘：直接上传 PNG 或从已有图片库选用，存为 img/pictures/立绘/<人物名>_<名称>.png
    'person/portrait/save'(T, b) {
      const key = String(b.key || '').trim();
      const p = T.people.get(key);
      need(p, '没有这个人物');
      need(validPortraitWho(p.name), '人物名包含不能用于文件名的字符，请先修改名字');
      const label = String(b.label || '').trim();
      need(validPortraitLabel(label), '立绘名称需为 1～24 字，且不能包含空格或斜杠');
      let buf = null;
      if (b.sourcePicture) {
        const src = String(b.sourcePicture).trim();
        need(src && !src.includes('..'), '源图片路径不对');
        const loaded = project.loadImage('pictures', src);
        need(loaded && loaded.buf, '找不到图片「' + src + '」');
        buf = loaded.buf;
      } else {
        buf = Buffer.from(String(b.data || '').replace(/^data:image\/png;base64,/, ''), 'base64');
      }
      need(buf.length > 60 && buf.length < 16e6, '图片太大或者是空的（最多 16MB）');
      need(buf.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) && buf.toString('ascii', 12, 16) === 'IHDR', '只支持 PNG 图片（JPG / WebP 会在上传窗口自动转为 PNG）');
      const { w, h } = pngSize(buf);
      need(w > 0 && h > 0 && w <= 4096 && h <= 4096, '图片宽高须在 1～4096 像素之间');
      const picture = BUST_DIR + p.name + '_' + label;
      let r;
      try {
        r = project.writeAsset('img', 'pictures', picture, buf, '.png', {
          root: ctx.uploadRoot(),
          encrypt: ctx.encryptUploads(),
          overwrite: b.overwrite !== false,
          backupDir: ctx.assetBackupDir('images'),
        });
      } catch (e) { throw new UserError(e.message); }
      if (opts.onWrite) { try { opts.onWrite(['img/pictures/' + picture]); } catch { } }
      return { label, picture, width: w, height: h, encrypted: r.encrypted, portraits: portraitsOf(tools(), p.name) };
    },
    'person/portrait/delete'(T, b) {
      const key = String(b.key || '').trim();
      const p = T.people.get(key);
      need(p, '没有这个人物');
      const label = String(b.label || '').trim();
      need(validPortraitLabel(label), '立绘名称不对');
      const picture = BUST_DIR + p.name + '_' + label;
      const refs = T.xref.of('picture', picture);
      need(!refs.length, `这张立绘正被剧情引用（${refs.length} 处），请先修改对应剧情后再删除`);
      const root = ctx.uploadRoot() || (ctx.workDataDir() ? null : project.gameImgRoot());
      const files = project.imageFilesInRoot('pictures', picture, root);
      need(files.length, '找不到当前工程可删除的立绘图片文件');
      const dir = ctx.assetBackupDir('images');
      fs.mkdirSync(dir, { recursive: true });
      const backup = fs.mkdtempSync(path.join(dir, 'portrait-'));
      for (const file of files) {
        fs.copyFileSync(file, path.join(backup, path.basename(file)));
        fs.unlinkSync(file);
      }
      project.invalidateImages();
      return { ok: true, backup, portraits: portraitsOf(tools(), p.name) };
    },
    'actor/update'(T, b) {
      const id = int(b.id, '角色编号不对');
      T.store.edit(b.enableSideView ? ['Actors.json', 'System.json'] : ['Actors.json'], docs => {
        const a = docs['Actors.json'][id];
        need(a, '角色 ' + id + ' 不存在');
        applyActor(a, b);
        if (b.enableSideView) docs['System.json'].optSideView = true;
      });
      return { person: personView(tools(), 'a' + id) };
    },
    'actor/create'(T, b) {
      need(String(b.name || '').trim(), '给人物起个名字');
      let id = 0;
      T.store.edit(b.makeLeader || b.enableSideView ? ['Actors.json', 'System.json'] : ['Actors.json'], docs => {
        const arr = docs['Actors.json'];
        id = arr.findIndex((a, i) => i > 0 && (!a || (!String(a.name || '').trim() && !a.characterName && !a.faceName)));
        if (id < 0) { id = arr.length; arr.push(null); }
        need(id <= 9999, '角色太多了');
        arr[id] = newActor(id, b);
        applyActor(arr[id], b);
        if (b.makeLeader) {
          const system = docs['System.json'];
          system.partyMembers = [id, ...(system.partyMembers || []).filter(actor => actor !== id)].slice(0, 8);
        }
        if (b.enableSideView) docs['System.json'].optSideView = true;
      });
      try {
        const cur = peopleMeta.readPeopleMeta(ctx.settings);
        const speakerKey = 's:' + String(b.name || '').trim();
        if (cur.items[speakerKey]) {
          peopleMeta.savePeopleMeta(ctx.settings, ctx.saveSettings, m => peopleMeta.migrateSpeakerMeta(m, b.name, id));
        }
      } catch { }
      return { id, person: personView(tools(), 'a' + id) };
    },
    // 人物菜单标签、主要人物收藏与阵营管理
    'person/meta'(T, b) {
      const key = String(b.key || '').trim();
      need(T.people.get(key), '没有这个人物');
      const patch = {};
      for (const k of ['role', 'faction', 'tags', 'addTags', 'removeTags']) {
        if (b[k] !== undefined) patch[k] = b[k];
      }
      const { meta, result } = peopleMeta.savePeopleMeta(ctx.settings, ctx.saveSettings, m => peopleMeta.setPersonMeta(m, key, patch));
      return { key: result.key, item: result.item || { role: '', faction: '', tags: [] }, meta: peopleMeta.viewPeopleMeta(meta) };
    },
    'people/meta/batch'(T, b) {
      const keys = (Array.isArray(b.keys) ? b.keys : []).map(k => String(k || '').trim()).filter(Boolean);
      need(keys.length, '请至少选一个人物');
      for (const key of keys) need(T.people.get(key), '没有这个人物：' + key);
      const patch = {};
      for (const k of ['role', 'faction', 'tags', 'addTags', 'removeTags']) {
        if (b[k] !== undefined) patch[k] = b[k];
      }
      const { meta, result } = peopleMeta.savePeopleMeta(ctx.settings, ctx.saveSettings, m => peopleMeta.batchSetPeopleMeta(m, keys, patch));
      return { updated: result.updated, meta: peopleMeta.viewPeopleMeta(meta) };
    },
    'people/faction/save'(T, b) {
      const { meta, result } = peopleMeta.savePeopleMeta(ctx.settings, ctx.saveSettings, m => peopleMeta.upsertFaction(m, b));
      return { faction: result, meta: peopleMeta.viewPeopleMeta(meta) };
    },
    'people/faction/delete'(T, b) {
      const { meta, result } = peopleMeta.savePeopleMeta(ctx.settings, ctx.saveSettings, m => peopleMeta.deleteFaction(m, b.id));
      return { removed: result, meta: peopleMeta.viewPeopleMeta(meta) };
    },
    'people/faction/reorder'(T, b) {
      const { meta } = peopleMeta.savePeopleMeta(ctx.settings, ctx.saveSettings, m => peopleMeta.reorderFactions(m, b.ids));
      return { meta: peopleMeta.viewPeopleMeta(meta) };
    },
    'doll/save'(T, b) {
      const name = String(b.name || '').trim();
      need(/^[\w\u4e00-\u9fff][\w\u4e00-\u9fff .()\-]{0,56}$/.test(name), '素材名最多 57 字，可用中文、字母、数字、空格、括号、下划线和短横线');
      const assets = [
        { sub: 'characters', name: '$' + name, cols: 3, rows: 4, data: b.walk },
        { sub: 'sv_actors', name, cols: 9, rows: 6, data: b.battle },
        { sub: 'characters', name: '$' + name + '_攻击', cols: 3, rows: 4, data: b.attack },
      ];
      const root = ctx.uploadRoot(), encrypt = ctx.encryptUploads();
      let cell = null;
      for (const a of assets) {
        a.buf = Buffer.from(String(a.data || '').replace(/^data:image\/png;base64,/, ''), 'base64');
        const { w, h } = pngSize(a.buf);
        need(a.buf.length > 60 && a.buf.length < 12e6 && a.buf.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) &&
          a.buf.toString('ascii', 12, 16) === 'IHDR' && w > 0 && h > 0 && w % a.cols === 0 && h % a.rows === 0, '行走图、攻击图或战斗图的 PNG 格式不对');
        const size = (w / a.cols) + 'x' + (h / a.rows);
        need(!cell || cell === size, '三张素材的单帧像素尺寸必须一致');
        cell = size;
        need(!project.findImage(a.sub, a.name) && !project.assetExists('img', a.sub, a.name, root), '已有素材「' + a.name + '」，请另取名字');
      }
      const written = [];
      try {
        for (const a of assets) written.push(project.writeImage(a.sub, a.name, a.buf, { root, encrypt, overwrite: false }).file);
      } catch (e) {
        for (const file of written) {
          try { fs.unlinkSync(file); }
          catch (cleanup) { console.error('[studio] doll/save: ' + cleanup.message); }
        }
        throw new UserError(e.message);
      }
      if (opts.onWrite) { try { opts.onWrite(assets.map(a => 'img/' + a.sub + '/' + a.name)); } catch { } }
      return { walk: assets[0].name, battle: assets[1].name, attack: assets[2].name, encrypted: encrypt };
    },
    // 手动把一个开关 / 变量关联到角色（写在角色备注里：<RpgStudioLinks:var 12,switch 3>）
    'person/link'(T, b) {
      const id = int(b.actor, '只有数据库角色能手动关联');
      const kind = b.kind === 'switch' ? 'switch' : 'var';
      const vid = int(b.id);
      need(project.has(kind, vid), (kind === 'var' ? '变量 ' : '开关 ') + vid + ' 超出范围');
      T.store.edit(['Actors.json'], docs => {
        const a = docs['Actors.json'][id];
        need(a, '角色 ' + id + ' 不存在');
        const links = require('../core/people.js').parseLinks(a.note).filter(l => !(l.kind === kind && l.id === vid));
        if (b.on !== false) links.push({ kind, id: vid });
        a.note = writeLinks(a.note, links);
      });
      return { person: personView(tools(), 'a' + id) };
    },
    // 给人物新建一个数值：名字是「人物名·数值名」，数据库角色会顺便手动关联
    'person/newvar'(T, b) {
      const p = T.people.get(String(b.key || ''));
      need(p, '没有这个人物');
      const kind = b.kind === 'switch' ? 'switch' : 'var';
      const label = String(b.label || '').trim().slice(0, 30);
      need(label, '给数值起个名字');
      const name = (p.name + '·' + label).slice(0, 40);
      const passive = kind === 'var' ? parsePassive(b.passive) : undefined;
      // 新开关 / 变量和手动关联一次写完（分两次写要重建两遍索引，慢）
      const id = V.freeSlot(T, kind);
      need(id >= 1 && id <= 5000, '编号不对');
      T.store.edit(['System.json', ...(p.actorId ? ['Actors.json'] : [])], docs => {
        const system = docs['System.json'];
        const arr = system[kind === 'var' ? 'variables' : 'switches'];
        while (arr.length <= id) arr.push('');
        arr[id] = name;
        if (p.actorId) {
          const a = docs['Actors.json'][p.actorId];
          need(a, '角色 ' + p.actorId + ' 不存在');
          const links = require('../core/people.js').parseLinks(a.note).filter(l => !(l.kind === kind && l.id === id));
          links.push({ kind, id });
          a.note = writeLinks(a.note, links);
        }
        if (passive !== undefined) changeRule(ctx, system, 'passive', id, passive);
      });
      // 改条件弹窗里只要编号和名字；人物页才要整个人物视图
      return { id, kind, name, person: b.view === false ? undefined : personView(tools(), p.key) };
    },
    // 存一张图（行走图 / 头像）：base64 的 PNG；行走图支持多帧配置（frames / idle / loop / speed）
    'image/save'(T, b) {
      const sub = b.sub === 'faces' ? 'faces' : 'characters';
      const buf = Buffer.from(String(b.data || '').replace(/^data:image\/png;base64,/, ''), 'base64');
      need(buf.length > 60 && buf.length < 12e6, '图片太大或者是空的（最多 12MB）');
      const { w, h } = pngSize(buf);
      const name = String(b.name || '').trim();
      const hasFrameCfg = sub === 'characters' && (b.frames != null || b.idle != null || b.loop != null || b.speed != null);
      const frameSpec = hasFrameCfg ? spriteFrames.parseInput({ frames: b.frames, idle: b.idle, loop: b.loop, speed: b.speed }) : null;
      if (sub === 'characters') {
        if (frameSpec) {
          spriteFrames.checkImageSize(name, w, h, frameSpec.frames);
        } else {
          const existingSpec = spriteFrames.of(project.sys(), name);
          const nFrames = existingSpec ? existingSpec.frames : 3;
          if (/^[!]*\$/.test(name)) {
            if (w % nFrames !== 0 || h % 4 !== 0) {
              need(w % 3 === 0 && h % 4 === 0, `单人行走图要能切成 ${nFrames} 列 × 4 行（现在 ${w}×${h}）`);
            }
          } else {
            need(w % (nFrames * 4) === 0 && h % 8 === 0, `8 人行走图要能切成 ${nFrames * 4} 列 × 8 行（现在 ${w}×${h}）。只有一个人的图，名字前面加 $`);
          }
        }
      } else need(w % 4 === 0 && h % 2 === 0, `头像图要能切成 4 列 × 2 行（现在 ${w}×${h}）`);
      let r;
      try { r = project.writeImage(sub, name, buf, { root: ctx.uploadRoot(), encrypt: ctx.encryptUploads(), overwrite: !!b.overwrite, backupDir: ctx.assetBackupDir() }); }
      catch (e) { throw new UserError(e.message); }
      if (sub === 'characters' && frameSpec) {
        T.store.edit(['System.json'], docs => {
          spriteFrames.setSheetFrames(ctx, docs['System.json'], name, frameSpec);
        });
      }
      if (opts.onWrite) { try { opts.onWrite(['img/' + sub + '/' + name]); } catch { } }
      return { name, sub, width: w, height: h, encrypted: r.encrypted, spriteFrames: sub === 'characters' ? spriteFrames.all(project.sys()) : undefined };
    },
    },
  };
};
