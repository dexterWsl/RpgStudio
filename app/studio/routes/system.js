'use strict';
// 游戏设置（System.json 原生通用项 + 扩展通用配置与鼠标光标）：
//   GET  system                 完整的游戏设置视图 + 可选图片 / 声音 / 字体 / 角色 / 光标预设
//   GET  system/cursors         供事件、物品、素材、人物页拉取当前工程可用的鼠标形状列表
//   POST system/update {…}      只改传入的字段（原生字段写 System.json，扩展项写 rpgStudioGameConfig 并按需自动安装运行时插件）
//   POST system/cursor/asset    绑定或清除某个素材（sub/name）的默认鼠标形状
//   POST system/launcher        在游戏文件夹里放双击启动器（开始游戏.cmd，core/launcher.js）
//   POST upload/cursor          上传自定义光标 PNG 到 img/system/ 并返回图片名
//   POST upload/font            上传自定义字体（.ttf/.woff2/.otf）到 fonts/ 并返回文件名
//   POST upload/icon            上传游戏图标 PNG 覆盖 icon/icon.png
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { need, int } = require('../lib/util.js');
const launcher = require('../core/launcher.js');
const { KEY: OPENING } = require('../core/opening.js');
const gameConfig = require('../core/game-config.js');

const MENU = ['物品', '技能', '装备', '状态', '整队', '保存'];
const SOUNDS = [
  '光标', '确定', '取消', '不行',
  '装备', '保存', '读档', '战斗开始',
  '逃跑', '敌人攻击', '敌人受伤', '敌人倒下',
  'Boss 倒下 1', 'Boss 倒下 2', '角色受伤', '角色倒下',
  '回复', '没打中', '躲开', '魔法躲开',
  '魔法反射', '商店', '使用物品', '使用技能',
];
const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const FONT_EXTS = ['.ttf', '.otf', '.woff', '.woff2'];

module.exports = function (ctx) {
  const { project } = ctx;

  function audioList(sub) {
    const dir = path.join(project.gameRoot(), 'audio', sub);
    let names = [];
    try {
      names = fs.readdirSync(dir)
        .filter(f => /\.(ogg|m4a|ogg_|m4a_|rpgmvo|rpgmvm)$/i.test(f))
        .map(f => f.replace(/\.[^.]+$/, ''));
    } catch { }
    return [...new Set(names)].sort();
  }

  function fontList() {
    const dir = path.join(project.gameRoot(), 'fonts');
    let names = [];
    try {
      names = fs.readdirSync(dir)
        .filter(f => FONT_EXTS.includes(path.extname(f).toLowerCase()));
    } catch { }
    return names.sort();
  }

  function audioEntry(raw, fallbackVol = 90) {
    const obj = raw && typeof raw === 'object' ? raw : {};
    return {
      name: String(obj.name || ''),
      volume: Number.isFinite(Number(obj.volume)) ? Number(obj.volume) : fallbackVol,
      pitch: Number.isFinite(Number(obj.pitch)) ? Number(obj.pitch) : 100,
      pan: Number.isFinite(Number(obj.pan)) ? Number(obj.pan) : 0,
    };
  }

  function view() {
    const s = project.sys();
    const adv = s.advanced && typeof s.advanced === 'object' ? s.advanced : {};
    const cfg = gameConfig.readConfig(s);
    const iconFile = path.join(project.gameRoot(), 'icon', 'icon.png');
    return {
      engine: project.engine().name,
      title: s.gameTitle || '',
      locale: s.locale || '',
      currency: s.currencyUnit || '',
      start: { map: Number(s.startMapId) || 0, x: Number(s.startX) || 0, y: Number(s.startY) || 0 },
      opening: !!s[OPENING],
      title1: s.title1Name || '',
      title2: s.title2Name || '',
      titleBgm: (s.titleBgm && s.titleBgm.name) || '',
      drawTitle: s.optDrawTitle !== false,
      battleBgm: (s.battleBgm && s.battleBgm.name) || '',
      victoryMe: (s.victoryMe && s.victoryMe.name) || '',
      defeatMe: (s.defeatMe && s.defeatMe.name) || '',
      gameoverMe: (s.gameoverMe && s.gameoverMe.name) || '',
      menu: MENU.map((label, i) => ({ label, on: (s.menuCommands || [])[i] !== false })),
      sounds: SOUNDS.map((label, i) => ({ label, name: ((s.sounds || [])[i] || {}).name || '' })),
      windowTone: (s.windowTone || [0, 0, 0, 0]).slice(0, 4),
      followers: !!s.optFollowers,
      party: (s.partyMembers || []).map(Number),
      advanced: {
        screenWidth: Number(adv.screenWidth) || 816,
        screenHeight: Number(adv.screenHeight) || 624,
        uiAreaWidth: Number(adv.uiAreaWidth) || Number(adv.screenWidth) || 816,
        uiAreaHeight: Number(adv.uiAreaHeight) || Number(adv.screenHeight) || 624,
        fontSize: Number(adv.fontSize) || 26,
        mainFontFilename: String(adv.mainFontFilename || ''),
        windowOpacity: adv.windowOpacity != null ? Number(adv.windowOpacity) : 192,
      },
      options: {
        touchUI: s.optTouchUI !== false,
        autosave: s.optAutosave !== false,
        sideView: !!s.optSideView,
        battleSystem: Number(s.battleSystem) || 0,
        displayTp: s.optDisplayTp !== false,
        keyItemsNumber: !!s.optKeyItemsNumber,
        slipDeath: !!s.optSlipDeath,
        floorDeath: !!s.optFloorDeath,
      },
      terms: gameConfig.readTerms(s),
      termFields: gameConfig.TERM_FIELDS.map(f => ({ key: f.key, label: f.label, fallback: f.fallback })),
      gameConfig: cfg,
      cursorPresets: gameConfig.CURSOR_PRESETS,
      cursorRoles: gameConfig.CURSOR_ROLES,
      cursorOptions: gameConfig.cursorOptions(s),
      maps: project.mapList().map(m => ({ id: m.id, name: m.name })),
      actors: project.rows('actor'),
      fonts: fontList(),
      hasIcon: fs.existsSync(iconFile),
      images: {
        titles1: project.listImages('titles1'),
        titles2: project.listImages('titles2'),
        system: project.listImages('system'),
      },
      audio: {
        bgm: audioList('bgm'),
        bgs: audioList('bgs'),
        me: audioList('me'),
        se: audioList('se'),
      },
      launcher: launcher.has(project.gameRoot()),
      canWrite: !ctx.opts.readOnly,
    };
  }

  return {
    get: {
      system: () => view(),
      'system/cursors': () => {
        const s = project.sys();
        const cfg = gameConfig.readConfig(s);
        return {
          options: gameConfig.cursorOptions(s),
          presets: gameConfig.CURSOR_PRESETS,
          roles: gameConfig.CURSOR_ROLES,
          assetBindings: cfg.cursor.assetBindings,
          enabled: cfg.cursor.enabled,
          defaultCursor: cfg.cursor.defaultCursor,
        };
      },
      'system/icon': () => {
        const iconFile = path.join(project.gameRoot(), 'icon', 'icon.png');
        need(fs.existsSync(iconFile), '游戏图标不存在');
        return { raw: { type: 'image/png', headers: { 'cache-control': 'no-store' }, body: fs.readFileSync(iconFile) } };
      },
    },
    post: {
      'system/update'(T, b) {
        T.store.edit(['System.json'], docs => {
          const s = docs['System.json'];
          if (b.title != null) {
            const t = String(b.title).trim().slice(0, 60);
            need(t, '游戏名不能为空');
            s.gameTitle = t;
          }
          if (b.currency != null) s.currencyUnit = String(b.currency).trim().slice(0, 12);
          if (b.start) {
            const map = int(b.start.map, '开始地图不对');
            const x = int(b.start.x, '坐标不对');
            const y = int(b.start.y, '坐标不对');
            need(!s[OPENING] || (s.startMapId === map && s.startX === x && s.startY === y), '请在「游戏开场」调整开场和玩家接管位置');
            const m = project.map(map);
            need(m, '地图 ' + map + ' 不存在');
            need(x >= 0 && y >= 0 && x < m.width && y < m.height, `(${x}, ${y}) 在地图外面`);
            s.startMapId = map;
            s.startX = x;
            s.startY = y;
          }
          const img = (sub, n) => {
            n = String(n || '');
            if (n) need(project.findImage(sub, n), '图「' + n + '」不在 img/' + sub + ' 里');
            return n;
          };
          if (b.title1 != null) s.title1Name = img('titles1', b.title1);
          if (b.title2 != null) s.title2Name = img('titles2', b.title2);
          if (b.titleBgm != null) s.titleBgm = { ...audioEntry(s.titleBgm, 90), name: String(b.titleBgm) };
          if (b.battleBgm != null) s.battleBgm = { ...audioEntry(s.battleBgm, 90), name: String(b.battleBgm) };
          if (b.victoryMe != null) s.victoryMe = { ...audioEntry(s.victoryMe, 90), name: String(b.victoryMe) };
          if (b.defeatMe != null) s.defeatMe = { ...audioEntry(s.defeatMe, 90), name: String(b.defeatMe) };
          if (b.gameoverMe != null) s.gameoverMe = { ...audioEntry(s.gameoverMe, 90), name: String(b.gameoverMe) };
          if (b.drawTitle != null) s.optDrawTitle = !!b.drawTitle;
          if (Array.isArray(b.menu)) s.menuCommands = MENU.map((_, i) => b.menu[i] !== false);
          if (Array.isArray(b.sounds)) {
            s.sounds = s.sounds || [];
            b.sounds.slice(0, SOUNDS.length).forEach((n, i) => {
              if (n != null) s.sounds[i] = { ...audioEntry(s.sounds[i], 90), name: String(n) };
            });
          }
          if (Array.isArray(b.windowTone)) {
            s.windowTone = [0, 1, 2].map(i => Math.max(-255, Math.min(255, int(b.windowTone[i] || 0)))).concat([0]);
          }
          if (b.followers != null) s.optFollowers = !!b.followers;
          if (Array.isArray(b.party)) {
            const p = b.party.map(x => int(x, '队伍成员不对'));
            for (const a of p) need(project.has('actor', a), '角色 ' + a + ' 不存在');
            need(p.length >= 1 && p.length <= 8, '队伍要有 1~8 个人');
            s.partyMembers = p;
          }
          // RPG Maker MZ 原生画面/字体/窗口透明度
          if (b.advanced && typeof b.advanced === 'object') {
            s.advanced = s.advanced && typeof s.advanced === 'object' ? s.advanced : {};
            const a = b.advanced;
            if (a.screenWidth != null) {
              const sw = int(a.screenWidth, '画面宽度要填整数');
              need(sw >= 480 && sw <= 3840, '画面宽度需在 480～3840 内');
              s.advanced.screenWidth = sw;
            }
            if (a.screenHeight != null) {
              const sh = int(a.screenHeight, '画面高度要填整数');
              need(sh >= 320 && sh <= 2160, '画面高度需在 320～2160 内');
              s.advanced.screenHeight = sh;
            }
            if (a.uiAreaWidth != null) {
              const uw = int(a.uiAreaWidth, '界面宽度要填整数');
              need(uw >= 480 && uw <= 3840, '界面宽度需在 480～3840 内');
              s.advanced.uiAreaWidth = uw;
            }
            if (a.uiAreaHeight != null) {
              const uh = int(a.uiAreaHeight, '界面高度要填整数');
              need(uh >= 320 && uh <= 2160, '界面高度需在 320～2160 内');
              s.advanced.uiAreaHeight = uh;
            }
            if (a.fontSize != null) {
              const fsVal = int(a.fontSize, '字号要填整数');
              need(fsVal >= 12 && fsVal <= 64, '全局字号需在 12～64 内');
              s.advanced.fontSize = fsVal;
            }
            if (a.mainFontFilename != null) {
              const fn = String(a.mainFontFilename || '').trim();
              if (fn) {
                need(!fn.includes('..') && !/[\\/]/.test(fn), '字体文件名不对');
                need(fs.existsSync(path.join(project.gameRoot(), 'fonts', fn)), '找不到字体文件：' + fn);
              }
              s.advanced.mainFontFilename = fn;
            }
            if (a.windowOpacity != null) {
              const op = int(a.windowOpacity, '窗口透明度要填整数');
              need(op >= 0 && op <= 255, '窗口透明度需在 0～255 内');
              s.advanced.windowOpacity = op;
            }
          }
          // RPG Maker 原生开关规则
          if (b.options && typeof b.options === 'object') {
            const o = b.options;
            if (o.touchUI != null) s.optTouchUI = !!o.touchUI;
            if (o.autosave != null) s.optAutosave = !!o.autosave;
            if (o.sideView != null) s.optSideView = !!o.sideView;
            if (o.battleSystem != null) {
              const bs = int(o.battleSystem, '战斗系统不对');
              need([0, 1, 2].includes(bs), '战斗系统仅支持 0/1/2');
              s.battleSystem = bs;
            }
            if (o.displayTp != null) s.optDisplayTp = !!o.displayTp;
            if (o.keyItemsNumber != null) s.optKeyItemsNumber = !!o.keyItemsNumber;
            if (o.slipDeath != null) s.optSlipDeath = !!o.slipDeath;
            if (o.floorDeath != null) s.optFloorDeath = !!o.floorDeath;
          }
          // 原生术语
          if (b.terms && typeof b.terms === 'object') {
            gameConfig.writeTerms(s, b.terms);
          }
          // 扩展通用配置（鼠标光标 / 操控 / 画面增强 / 音量与打字音 / 存档数）
          if (b.gameConfig && typeof b.gameConfig === 'object') {
            const prev = gameConfig.readConfig(s);
            const next = gameConfig.normalizeConfig(b.gameConfig, prev);
            // 校验自定义光标所引用的系统图是否存在
            for (const c of next.cursor.customs) {
              need(project.findImage('system', c.image), `自定义光标「${c.name}」的图片「${c.image}」不在 img/system 里`);
            }
            s[gameConfig.KEY] = next;
            if (gameConfig.needsPlugin(next)) gameConfig.activate(ctx, s);
          }
        });
        return { view: view() };
      },
      // 绑定 / 清除某个素材（sub/name）的默认悬停鼠标形状
      'system/cursor/asset'(T, b) {
        const sub = String(b.sub || '').trim();
        const name = String(b.name || '').trim();
        need(sub && name && !sub.includes('..') && !name.includes('..') && !/[\\/]/.test(sub), '素材路径不对');
        const key = `${sub}/${name}`;
        let savedCursor = '';
        T.store.edit(['System.json'], docs => {
          const s = docs['System.json'];
          const cfg = gameConfig.readConfig(s);
          const customIds = new Set(cfg.cursor.customs.map(c => c.id));
          const cv = gameConfig.sanitizeCursorValue(b.cursor, customIds, true);
          if (cv) {
            cfg.cursor.assetBindings[key] = cv;
            cfg.cursor.enabled = true;
          } else {
            delete cfg.cursor.assetBindings[key];
          }
          savedCursor = cv;
          s[gameConfig.KEY] = cfg;
          if (gameConfig.needsPlugin(cfg)) gameConfig.activate(ctx, s);
        });
        return { key, cursor: savedCursor };
      },
      'system/launcher'() {
        const root = project.gameRoot();
        const r = launcher.write(root, { title: project.sys().gameTitle, nodePath: launcher.localNode() });
        return { ...r, cmd: path.join(root, launcher.CMD), view: view() };
      },
    },
    upload: {
      // 上传自定义鼠标光标 PNG（写入 img/system/cursor_<name>.png）
      async 'upload/cursor'(req, q) {
        const rawName = String(q('name') || 'cursor').replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_\u4e00-\u9fa5-]/g, '_').slice(0, 32) || 'cursor';
        const tmp = path.join(os.tmpdir(), `rpgstudio-cursor-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.png`);
        try {
          await ctx.saveUpload(req, tmp, 4 * 1024 * 1024);
          const buf = fs.readFileSync(tmp);
          need(buf.length >= 24 && buf.subarray(0, 8).equals(PNG_MAGIC), '请上传 PNG 格式的透明背景光标图片');
          const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20);
          need(w >= 8 && h >= 8 && w <= 512 && h <= 512, `光标图片尺寸需在 8×8 ～ 512×512 之间（当前 ${w}×${h}）`);
          const base = rawName.startsWith('cursor_') ? rawName : 'cursor_' + rawName;
          let finalName = base;
          const root = ctx.uploadRoot() || null;
          let n = 2;
          while (project.assetExists('img', 'system', finalName, root, '.png')) {
            finalName = `${base}_${n++}`;
          }
          project.writeAsset('img', 'system', finalName, buf, '.png', {
            root,
            encrypt: root ? false : !!project.sys().hasEncryptedImages,
            backupDir: ctx.assetBackupDir('images'),
          });
          return { image: finalName, width: w, height: h };
        } finally {
          fs.rmSync(tmp, { force: true });
        }
      },
      // 上传自定义字体文件到 fonts/
      async 'upload/font'(req, q) {
        need(!ctx.uploadRoot(), '云端模式暂不支持直接上传字体文件');
        const orig = path.basename(String(q('name') || 'font.ttf'));
        const ext = path.extname(orig).toLowerCase();
        need(FONT_EXTS.includes(ext), '仅支持 .ttf / .otf / .woff / .woff2 字体文件');
        const safeBase = orig.slice(0, -ext.length).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 40) || 'custom_font';
        const fileName = safeBase + ext;
        const dir = path.join(project.gameRoot(), 'fonts');
        fs.mkdirSync(dir, { recursive: true });
        const dest = path.join(dir, fileName);
        await ctx.saveUpload(req, dest, 32 * 1024 * 1024);
        return { filename: fileName, fonts: fontList() };
      },
      // 上传游戏窗口 / 浏览器图标 PNG（写入 icon/icon.png）
      async 'upload/icon'(req) {
        need(!ctx.uploadRoot(), '云端模式暂不支持直接替换游戏图标');
        const tmp = path.join(os.tmpdir(), `rpgstudio-icon-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.png`);
        try {
          await ctx.saveUpload(req, tmp, 4 * 1024 * 1024);
          const buf = fs.readFileSync(tmp);
          need(buf.length >= 24 && buf.subarray(0, 8).equals(PNG_MAGIC), '请上传 PNG 格式的游戏图标');
          const iconDir = path.join(project.gameRoot(), 'icon');
          fs.mkdirSync(iconDir, { recursive: true });
          const dest = path.join(iconDir, 'icon.png');
          if (fs.existsSync(dest)) {
            const bdir = ctx.assetBackupDir('icon');
            fs.mkdirSync(bdir, { recursive: true });
            fs.copyFileSync(dest, path.join(bdir, 'icon.png'));
          }
          fs.writeFileSync(dest, buf);
          return { hasIcon: true };
        } finally {
          fs.rmSync(tmp, { force: true });
        }
      },
    },
  };
};
