/*:
 * @target MZ
 * @plugindesc rpgStudio 通用游戏配置与鼠标光标系统（自动同步，请勿手工改动结构）
 * @author rpgStudio
 */
(() => {
  'use strict';

  const KEY = 'rpgStudioGameConfig';

  // 精致 RPG 矢量预设光标（编辑器预览与游戏内实机共用同一套定义，零额外图片也能开箱即用）
  const PRESET_SVGS = {
    'preset:talk': {
      hotX: 5, hotY: 27,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32"><path d="M5 6h22a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H13l-7 5v-5H5a3 3 0 0 1-3-3V9a3 3 0 0 1 3-3z" fill="#fffdf6" stroke="#2c241b" stroke-width="2.2" stroke-linejoin="round"/><circle cx="10.5" cy="15" r="2" fill="#e06b50"/><circle cx="16" cy="15" r="2" fill="#e06b50"/><circle cx="21.5" cy="15" r="2" fill="#e06b50"/></svg>',
    },
    'preset:inspect': {
      hotX: 12, hotY: 12,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32"><circle cx="13" cy="13" r="8.5" fill="#d9f3ff" fill-opacity="0.88" stroke="#223042" stroke-width="2.4"/><path d="M9.5 10a4.5 4.5 0 0 1 5-1.5" stroke="#ffffff" stroke-width="2" stroke-linecap="round" fill="none"/><path d="M19.5 19.5L28 28" stroke="#7c4a22" stroke-width="4.2" stroke-linecap="round"/><path d="M19.5 19.5L28 28" stroke="#e2a858" stroke-width="2" stroke-linecap="round"/></svg>',
    },
    'preset:pickup': {
      hotX: 14, hotY: 6,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32"><path d="M12 5a2 2 0 0 1 4 0v7h1V7a2 2 0 0 1 4 0v5h1V9a2 2 0 0 1 4 0v9.5c0 5.2-3.8 9.5-9 9.5h-2.5c-4 0-6.5-2.6-8.2-6l-2.8-5.4a2 2 0 0 1 3.4-2.1L12 18V5z" fill="#ffe4b5" stroke="#3a2819" stroke-width="2.1" stroke-linejoin="round"/></svg>',
    },
    'preset:door': {
      hotX: 16, hotY: 16,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32"><rect x="6" y="4" width="16" height="24" rx="2" fill="#d49b63" stroke="#3a2414" stroke-width="2.2"/><circle cx="18.5" cy="16" r="1.7" fill="#fff2b2"/><path d="M19 16h10m-4-4l4 4-4 4" fill="none" stroke="#243a2c" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><path d="M19 16h10m-4-4l4 4-4 4" fill="none" stroke="#6ee7b7" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    },
    'preset:battle': {
      hotX: 5, hotY: 5,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32"><path d="M5 5l15 15m-2 2l5 5m-8-2l7-7" stroke="#2a1d1f" stroke-width="4.4" stroke-linecap="round"/><path d="M5 5l14 14" stroke="#f8fafc" stroke-width="2.4" stroke-linecap="round"/><path d="M27 5L12 20m2 2l-5 5m8-2l-7-7" stroke="#2a1d1f" stroke-width="4.4" stroke-linecap="round"/><path d="M27 5L13 19" stroke="#fca5a5" stroke-width="2.4" stroke-linecap="round"/></svg>',
    },
    'preset:locked': {
      hotX: 16, hotY: 16,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32"><path d="M11 14v-3.5a5 5 0 0 1 10 0V14" fill="none" stroke="#33261d" stroke-width="4.2"/><path d="M11 14v-3.5a5 5 0 0 1 10 0V14" fill="none" stroke="#cbd5e1" stroke-width="2"/><rect x="7" y="13.5" width="18" height="14" rx="3" fill="#e15b64" stroke="#3b161b" stroke-width="2.2"/><circle cx="16" cy="20" r="2" fill="#fff7d6"/><path d="M16 21.5v3" stroke="#fff7d6" stroke-width="2" stroke-linecap="round"/></svg>',
    },
  };

  function svgDataUrl(svg) {
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }

  function presetCssCursor(id) {
    if (!id || id === 'default') return 'default';
    if (id === 'pointer' || id === 'crosshair' || id === 'none') return id;
    const p = PRESET_SVGS[id];
    if (!p) return 'default';
    return `url("${svgDataUrl(p.svg)}") ${p.hotX} ${p.hotY}, auto`;
  }

  // 供工作台编辑器前端直接复用，保证编辑器内预览与游戏实机 100% 一致
  if (typeof window !== 'undefined') {
    window.RpgStudioCursorShared = {
      PRESET_SVGS,
      svgDataUrl,
      presetCssCursor,
    };
  }

  // 非 RPG Maker 运行环境（例如工作台编辑器页面）到此为止
  if (typeof SceneManager === 'undefined' || typeof DataManager === 'undefined') return;

  const NOTE_CURSOR_RE = /<RpgStudioCursor:\s*([^\r\n>]{1,80})\s*>/i;
  const NOTE_USE_CURSOR_RE = /<RpgStudioUseCursor:\s*([^\r\n>]{1,80})\s*>/i;
  const PAGE_CURSOR_MARK = '<RpgStudioCursor>';

  function getConfig() {
    const raw = (typeof $dataSystem !== 'undefined' && $dataSystem && $dataSystem[KEY]) || null;
    if (!raw || typeof raw !== 'object') return null;
    return raw;
  }

  function readNoteTag(note, re) {
    if (!note) return '';
    const m = String(note).match(re);
    return m ? m[1].trim() : '';
  }

  function readPageCursor(page) {
    if (!page || !Array.isArray(page.list)) return '';
    for (let i = 0; i < Math.min(page.list.length, 6); i++) {
      const c = page.list[i];
      if (c && c.code === 108) {
        const line = String((c.parameters && c.parameters[0]) || '');
        if (line.startsWith(PAGE_CURSOR_MARK)) return line.slice(PAGE_CURSOR_MARK.length).trim();
      }
    }
    return '';
  }

  // =========================================================================
  // 1. 存档槽位数量（save.maxSavefiles）
  // =========================================================================
  const _DM_maxSavefiles = DataManager.maxSavefiles;
  DataManager.maxSavefiles = function () {
    const cfg = getConfig();
    const n = cfg && cfg.save && Number(cfg.save.maxSavefiles);
    if (Number.isFinite(n) && n >= 4 && n <= 99) return Math.round(n);
    return _DM_maxSavefiles.call(this);
  };

  // =========================================================================
  // 2. 全局默认音量与首次默认奔跑（仅当用户尚未保存个人偏好时生效）
  // =========================================================================
  let _defaultsApplied = false;
  function applyInitialUserDefaults() {
    if (_defaultsApplied) return;
    const cfg = getConfig();
    if (!cfg) return;
    _defaultsApplied = true;
    try {
      // 检查是否已有玩家自己改过的本地设置，不覆盖玩家的个人偏好
      const hasConfig = typeof StorageManager !== 'undefined' && StorageManager.exists
        ? (typeof StorageManager.exists === 'function' ? false : false)
        : false;
      const key = typeof StorageManager !== 'undefined' && StorageManager.webStorageKey
        ? StorageManager.webStorageKey('config')
        : null;
      const alreadySaved = key ? (localStorage.getItem(key) !== null) : hasConfig;
      if (alreadySaved) return;
      const a = cfg.audio || {};
      if (typeof AudioManager !== 'undefined') {
        if (Number.isFinite(Number(a.bgmVolume))) AudioManager.bgmVolume = Number(a.bgmVolume);
        if (Number.isFinite(Number(a.bgsVolume))) AudioManager.bgsVolume = Number(a.bgsVolume);
        if (Number.isFinite(Number(a.meVolume))) AudioManager.meVolume = Number(a.meVolume);
        if (Number.isFinite(Number(a.seVolume))) AudioManager.seVolume = Number(a.seVolume);
      }
      if (cfg.controls && cfg.controls.alwaysDashDefault && typeof ConfigManager !== 'undefined') {
        ConfigManager.alwaysDash = true;
      }
    } catch { /* ignore */ }
  }

  const _SB_start = Scene_Boot.prototype.start;
  Scene_Boot.prototype.start = function () {
    applyInitialUserDefaults();
    applyDisplayCanvasStyle();
    applyWasdBindings();
    _SB_start.call(this);
  };

  // =========================================================================
  // 3. 画面渲染质感（pixelated）与 WASD 键位（controls.wasdMove）
  // =========================================================================
  function applyDisplayCanvasStyle() {
    const cfg = getConfig();
    if (!cfg || !cfg.display || !cfg.display.pixelated) return;
    const apply = () => {
      const cv = document.getElementById('gameCanvas') || document.querySelector('canvas');
      if (cv) {
        cv.style.imageRendering = 'pixelated';
      }
    };
    apply();
    setTimeout(apply, 400);
  }

  let _wasdBound = false;
  function applyWasdBindings() {
    if (_wasdBound) return;
    const cfg = getConfig();
    if (!cfg || !cfg.controls || !cfg.controls.wasdMove) return;
    _wasdBound = true;
    if (typeof Input !== 'undefined' && Input.keyMapper) {
      // RPG Maker 原生将 W(87) 绑成了 pagedown；用户显式开启 WASD 移动时覆盖 W/A/S/D/E，并将 R(82) 补作 pagedown 兜底
      Input.keyMapper[87] = 'up';    // W
      Input.keyMapper[65] = 'left';  // A
      Input.keyMapper[83] = 'down';  // S
      Input.keyMapper[68] = 'right'; // D
      Input.keyMapper[69] = 'ok';    // E
      if (!Input.keyMapper[82]) Input.keyMapper[82] = 'pagedown'; // R
    }
  }

  // 当页面有文本输入框聚焦时（例如名字输入或 AI 聊天），不触发 WASD/游戏按键
  if (typeof Input !== 'undefined' && Input._onKeyDown) {
    const _Input_onKeyDown = Input._onKeyDown;
    Input._onKeyDown = function (event) {
      const tag = event && event.target && event.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || (event && event.target && event.target.isContentEditable)) return;
      _Input_onKeyDown.call(this, event);
    };
  }

  // 主角初始移速（controls.playerSpeed）
  const _GP_initMembers = Game_Player.prototype.initMembers;
  Game_Player.prototype.initMembers = function () {
    _GP_initMembers.call(this);
    const cfg = getConfig();
    const spd = cfg && cfg.controls && Number(cfg.controls.playerSpeed);
    if (Number.isFinite(spd) && spd >= 1 && spd <= 6 && spd !== 4) {
      this._moveSpeed = spd;
    }
  };

  // 允许/关闭鼠标点击地图寻路（controls.clickToMove）
  if (Scene_Map.prototype.processMapTouch) {
    const _SM_processMapTouch = Scene_Map.prototype.processMapTouch;
    Scene_Map.prototype.processMapTouch = function () {
      const cfg = getConfig();
      if (cfg && cfg.controls && cfg.controls.clickToMove === false) return;
      _SM_processMapTouch.call(this);
    };
  }

  // =========================================================================
  // 4. 点击地板落点样式（cursor.destinationStyle: default / ring / none）
  // =========================================================================
  if (typeof Sprite_Destination !== 'undefined') {
    const _SD_createBitmap = Sprite_Destination.prototype.createBitmap;
    Sprite_Destination.prototype.createBitmap = function () {
      const cfg = getConfig();
      const style = cfg && cfg.cursor && cfg.cursor.destinationStyle;
      if (style === 'none') {
        this.bitmap = new Bitmap(1, 1);
        this.anchor.set(0.5);
        return;
      }
      if (style === 'ring') {
        const size = $gameMap ? $gameMap.tileWidth() : 48;
        this.bitmap = new Bitmap(size, size);
        const ctx = this.bitmap.context;
        const r = size * 0.36;
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 245, 200, 0.92)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(size / 2, size / 2, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = 'rgba(255, 240, 180, 0.18)';
        ctx.fill();
        ctx.restore();
        this.bitmap._baseTexture && this.bitmap._baseTexture.update();
        this.anchor.set(0.5);
        this.blendMode = 1;
        return;
      }
      _SD_createBitmap.call(this);
    };
    const _SD_update = Sprite_Destination.prototype.update;
    Sprite_Destination.prototype.update = function () {
      const cfg = getConfig();
      if (cfg && cfg.cursor && cfg.cursor.destinationStyle === 'none') {
        this.visible = false;
        return;
      }
      _SD_update.call(this);
    };
  }

  // =========================================================================
  // 5. 人物脚底柔和阴影（display.characterShadow，防与已有阴影重复叠黑）
  // =========================================================================
  let _sharedShadowBitmap = null;
  function getShadowBitmap() {
    if (_sharedShadowBitmap) return _sharedShadowBitmap;
    const bmp = new Bitmap(44, 18);
    const ctx = bmp.context;
    const grad = ctx.createRadialGradient(22, 9, 2, 22, 9, 20);
    grad.addColorStop(0, 'rgba(15, 18, 28, 0.38)');
    grad.addColorStop(0.65, 'rgba(15, 18, 28, 0.18)');
    grad.addColorStop(1, 'rgba(15, 18, 28, 0)');
    ctx.fillStyle = grad;
    ctx.save();
    ctx.scale(1, 0.48);
    ctx.beginPath();
    ctx.arc(22, 18.5, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    bmp._baseTexture && bmp._baseTexture.update();
    _sharedShadowBitmap = bmp;
    return bmp;
  }

  if (typeof Sprite_Character !== 'undefined') {
    const _SC_updateOther = Sprite_Character.prototype.updateOther;
    Sprite_Character.prototype.updateOther = function () {
      _SC_updateOther.call(this);
      const cfg = getConfig();
      const want = !!(cfg && cfg.display && cfg.display.characterShadow);
      if (!want) {
        if (this._rsGcShadow) this._rsGcShadow.visible = false;
        return;
      }
      // 如果已有其它阴影插件（如校园阴影）绘制了阴影，不重复叠加
      if (this._rsCampusShadow || this._shadowSprite) {
        if (this._rsGcShadow) this._rsGcShadow.visible = false;
        return;
      }
      const ch = this._character;
      const show = !!(ch && ch.characterName && ch.characterName() && !ch.isTransparent() && this.opacity > 20 && !/^!/.test(ch.characterName()));
      if (show && !this._rsGcShadow) {
        const sp = new Sprite(getShadowBitmap());
        sp.anchor.set(0.5, 0.5);
        sp.y = -3;
        sp.z = -1;
        this.addChildAt(sp, 0);
        this._rsGcShadow = sp;
      }
      if (this._rsGcShadow) {
        this._rsGcShadow.visible = show;
        if (show) this._rsGcShadow.opacity = Math.round(this.opacity * 0.9);
      }
    };
  }

  // =========================================================================
  // 6. 对话框外观覆盖、中文自动折行、打字速度与文字滴答音效（display / audio）
  // =========================================================================
  if (typeof Window_Message !== 'undefined') {
    const _WM_startMessage = Window_Message.prototype.startMessage;
    Window_Message.prototype.startMessage = function () {
      const cfg = getConfig();
      if (cfg && cfg.display && typeof $gameMessage !== 'undefined') {
        if (cfg.display.messageBackground >= 0) $gameMessage.setBackground(cfg.display.messageBackground);
        if (cfg.display.messagePosition >= 0) $gameMessage.setPositionType(cfg.display.messagePosition);
      }
      this._rsGcCharCount = 0;
      this._rsGcTick = 0;
      _WM_startMessage.call(this);
      if (cfg && cfg.display && cfg.display.autoWordWrap && this._textState && this._textState.text) {
        this._textState.text = wrapDialogText(this, this._textState.text);
      }
    };

    function wrapDialogText(win, text) {
      const maxW = Math.max(180, (win.innerWidth || win.contentsWidth()) - (win.newLineX ? win.newLineX(win._textState) : 0) - 24);
      const rawLines = String(text).split('\n');
      const out = [];
      for (const line of rawLines) {
        let cur = '';
        let curW = 0;
        for (let i = 0; i < line.length; ) {
          // 保留 RPG Maker 转义符不拆断
          if (line[i] === '\x1b') {
            const m = line.slice(i).match(/^\x1b([A-Za-z]+(?:\[\d+\])?|[\$\.\|\!\>\<\^\\\{\}])/);
            const tok = m ? m[0] : line[i];
            cur += tok;
            i += tok.length;
            continue;
          }
          const ch = line[i];
          const cw = win.textWidth(ch);
          if (curW + cw > maxW && cur.length > 0) {
            out.push(cur);
            cur = ch;
            curW = cw;
          } else {
            cur += ch;
            curW += cw;
          }
          i++;
        }
        out.push(cur);
      }
      return out.join('\n');
    }

    const _WM_updateMessage = Window_Message.prototype.updateMessage;
    Window_Message.prototype.updateMessage = function () {
      const cfg = getConfig();
      const speed = (cfg && cfg.display && Number(cfg.display.textSpeed)) || 0;
      if (speed === 4 && this._textState) {
        this._showFast = true;
      } else if (speed === 1 && this._textState && !this._showFast && !this.isTriggered()) {
        this._rsGcTick = (this._rsGcTick || 0) + 1;
        if (this._rsGcTick % 2 === 1) return true;
      }
      const res = _WM_updateMessage.call(this);
      if (speed === 3 && res && this._textState && !this.isWaiting() && !this._pauseSkip) {
        _WM_updateMessage.call(this);
      }
      return res;
    };

    const _WM_processChar = Window_Message.prototype.processCharacter;
    Window_Message.prototype.processCharacter = function (textState) {
      const beforeIdx = textState ? textState.index : 0;
      const ch = textState && textState.text ? textState.text[beforeIdx] : '';
      _WM_processChar.call(this, textState);
      const cfg = getConfig();
      const se = cfg && cfg.audio && cfg.audio.textBlipSe;
      if (!se || !ch || ch === '\n' || ch === '\r' || ch === '\x1b' || /\s/.test(ch)) return;
      if (this._showFast) return;
      const interval = Math.max(1, Number(cfg.audio.textBlipInterval) || 3);
      this._rsGcCharCount = (this._rsGcCharCount || 0) + 1;
      if (this._rsGcCharCount % interval === 1 || interval === 1) {
        const basePitch = Number(cfg.audio.textBlipPitch) || 105;
        const jitter = Math.floor(Math.random() * 7) - 3;
        AudioManager.playSe({
          name: se,
          volume: Number(cfg.audio.textBlipVolume) || 45,
          pitch: Math.max(50, Math.min(150, basePitch + jitter)),
          pan: 0,
        });
      }
    };
  }

  // =========================================================================
  // 7. 完整鼠标形状（光标）运行时引擎
  //    优先级：脚本覆盖 > 物品/UI 命中 > 屏幕图片素材绑定 > 地图事件四级继承 > 全局默认
  // =========================================================================
  const customCssCache = new Map(); // id -> { state: 'loading'|'ready'|'err', css: string }
  let activeCursorValue = '';
  let activeCss = '';
  let manualOverride = '';
  let pointerClientX = -1;
  let pointerClientY = -1;
  let pointerCanvasX = -1;
  let pointerCanvasY = -1;
  let hoverDirty = true;
  let lastGlowSprite = null;
  let hoverLabelEl = null;

  function ensureHoverLabelEl() {
    if (hoverLabelEl) return hoverLabelEl;
    const el = document.createElement('div');
    el.id = 'rsGameHoverLabel';
    Object.assign(el.style, {
      position: 'fixed',
      pointerEvents: 'none',
      zIndex: '99999',
      padding: '3px 9px',
      borderRadius: '6px',
      background: 'rgba(18, 22, 32, 0.86)',
      color: '#f8fafc',
      fontSize: '13px',
      fontWeight: '600',
      letterSpacing: '0.3px',
      border: '1px solid rgba(255, 255, 255, 0.22)',
      boxShadow: '0 4px 12px rgba(0, 0, 0, 0.35)',
      whiteSpace: 'nowrap',
      display: 'none',
      transform: 'translate(16px, 18px)',
    });
    document.body.appendChild(el);
    hoverLabelEl = el;
    return el;
  }

  function resolveCssForCursor(cursorVal, cfg) {
    if (!cursorVal || cursorVal === 'default') return 'default';
    if (cursorVal === 'pointer' || cursorVal === 'crosshair' || cursorVal === 'none') return cursorVal;
    if (PRESET_SVGS[cursorVal]) return presetCssCursor(cursorVal);
    if (cursorVal.startsWith('custom:')) {
      const cid = cursorVal.slice(7);
      const list = (cfg && cfg.cursor && cfg.cursor.customs) || [];
      const spec = list.find(c => c && c.id === cid);
      if (!spec || !spec.image) return 'default';
      const cacheKey = `${spec.id}|${spec.image}|${spec.size}|${spec.hotX}|${spec.hotY}`;
      const hit = customCssCache.get(cacheKey);
      if (hit && hit.state === 'ready') return hit.css;
      if (!hit) {
        customCssCache.set(cacheKey, { state: 'loading', css: 'default' });
        const bmp = ImageManager.loadSystem(spec.image);
        bmp.addLoadListener(() => {
          try {
            const size = Math.max(16, Math.min(64, Number(spec.size) || 32));
            const cv = document.createElement('canvas');
            cv.width = size;
            cv.height = size;
            const ctx = cv.getContext('2d');
            ctx.clearRect(0, 0, size, size);
            const sw = bmp.width || size, sh = bmp.height || size;
            const scale = Math.min(size / sw, size / sh);
            const dw = Math.max(1, Math.round(sw * scale));
            const dh = Math.max(1, Math.round(sh * scale));
            ctx.drawImage(bmp._canvas || bmp._image, 0, 0, sw, sh, 0, 0, dw, dh);
            const url = cv.toDataURL('image/png');
            const hx = Math.max(0, Math.min(size - 1, Number(spec.hotX) || 0));
            const hy = Math.max(0, Math.min(size - 1, Number(spec.hotY) || 0));
            const css = `url("${url}") ${hx} ${hy}, auto`;
            customCssCache.set(cacheKey, { state: 'ready', css });
            hoverDirty = true;
          } catch {
            customCssCache.set(cacheKey, { state: 'err', css: 'default' });
          }
        });
      }
      return 'default';
    }
    return 'default';
  }

  function applyCssCursor(cursorVal, cfg) {
    const css = resolveCssForCursor(cursorVal, cfg);
    activeCursorValue = cursorVal || 'default';
    if (css === activeCss) return;
    activeCss = css;
    const cv = document.getElementById('gameCanvas') || document.querySelector('canvas');
    if (cv) cv.style.cursor = css;
    document.body.style.cursor = css;
  }

  function resolveItemHoverCursor(item, cfg) {
    if (!item) return '';
    const custom = readNoteTag(item.note, NOTE_CURSOR_RE);
    if (custom) return custom;
    return (cfg && cfg.cursor && cfg.cursor.hoverUi) || 'pointer';
  }

  function resolveEventCursor(ev, cfg) {
    if (!ev || typeof ev.page !== 'function') return '';
    const page = ev.page();
    if (!page) return '';
    // 1. 最高优先级：事件页无损注释 <RpgStudioCursor>
    const pageCur = readPageCursor(page);
    if (pageCur) return pageCur;
    // 2. 事件备注 <RpgStudioCursor:xxx>
    const dataEv = ev.event ? ev.event() : null;
    const noteCur = dataEv ? readNoteTag(dataEv.note, NOTE_CURSOR_RE) : '';
    if (noteCur) return noteCur;
    // 3. 关联角色备注或行走图素材绑定
    const bindings = (cfg && cfg.cursor && cfg.cursor.assetBindings) || {};
    const charName = ev.characterName ? ev.characterName() : (page.image && page.image.characterName) || '';
    if (charName && bindings['characters/' + charName]) return bindings['characters/' + charName];
    if (dataEv && dataEv.note && typeof $dataActors !== 'undefined' && Array.isArray($dataActors)) {
      const m = dataEv.note.match(/<RpgStudioSchedule:(\d+)>/);
      if (m) {
        const actor = $dataActors[Number(m[1])];
        const actorCur = actor ? readNoteTag(actor.note, NOTE_CURSOR_RE) : '';
        if (actorCur) return actorCur;
      }
    }
    // 4. 自动语义识别（仅对有实际可执行指令的交互事件生效）
    const list = Array.isArray(page.list) ? page.list : [];
    const hasAction = list.some(c => c && c.code !== 0 && c.code !== 108 && c.code !== 408);
    if (!hasAction && !(dataEv && /<CampusNpc:|<MapEnemy/i.test(dataEv.note || ''))) return '';
    const cCfg = (cfg && cfg.cursor) || {};
    const evName = (dataEv && dataEv.name) || '';
    const evNote = (dataEv && dataEv.note) || '';
    if (list.some(c => c && c.code === 301) || /<MapEnemy|<CampusEnemy/i.test(evNote)) {
      return cCfg.hoverBattle || 'preset:battle';
    }
    if (list.some(c => c && c.code === 201)) {
      return cCfg.hoverDoor || 'preset:door';
    }
    const hasLoot = list.some(c => c && (c.code === 126 || c.code === 127 || c.code === 128));
    const hasDialog = list.some(c => c && c.code === 101);
    if ((hasLoot && !hasDialog) || /宝箱|拾取|道具|礼物|掉落/.test(evName)) {
      return cCfg.hoverPickup || 'preset:pickup';
    }
    if (/<CampusNpc:/i.test(evNote) || hasDialog || (charName && !/^!/.test(charName))) {
      return cCfg.hoverTalk || 'preset:talk';
    }
    if (page.trigger <= 2) {
      return cCfg.hoverInspect || 'preset:inspect';
    }
    return '';
  }

  // 检测屏幕上的 UI 窗口和按钮（优先于地图）
  function hitTestUi(scene, x, y, cfg) {
    if (!scene) return null;
    // 检查右上角菜单等 Sprite_Button
    const children = scene.children || [];
    for (let i = children.length - 1; i >= 0; i--) {
      const ch = children[i];
      if (ch && ch.visible && typeof Sprite_Button !== 'undefined' && ch instanceof Sprite_Button) {
        if (typeof ch.isBeingTouched === 'function') {
          const b = ch.getBounds ? ch.getBounds() : null;
          if (b && x >= b.x && x <= b.x + b.width && y >= b.y && y <= b.y + b.height) {
            return { cursor: (cfg.cursor && cfg.cursor.hoverUi) || 'pointer' };
          }
        }
      }
    }
    const wl = scene._windowLayer;
    if (!wl || !wl.children) return null;
    for (let i = wl.children.length - 1; i >= 0; i--) {
      const win = wl.children[i];
      if (!win || !win.visible || !win.openness || win.openness < 128) continue;
      if (typeof Window_Selectable !== 'undefined' && win instanceof Window_Selectable && win.active) {
        const lx = x - win.x, ly = y - win.y;
        if (lx >= 0 && ly >= 0 && lx < win.width && ly < win.height) {
          let idx = -1;
          if (typeof win.hitTest === 'function') {
            const px = lx - (win.padding || 0), py = ly - (win.padding || 0);
            idx = win.hitTest(px, py);
          }
          if (idx >= 0) {
            let item = null;
            if (typeof win.itemAt === 'function') item = win.itemAt(idx);
            else if (Array.isArray(win._data)) item = win._data[idx];
            if (item && typeof item === 'object' && 'note' in item) {
              return { cursor: resolveItemHoverCursor(item, cfg) };
            }
            return { cursor: (cfg.cursor && cfg.cursor.hoverUi) || 'pointer' };
          }
        }
      }
      // 物品使用目标选择（若刚选中的物品配置了 <RpgStudioUseCursor:xxx>）
      if (typeof Window_MenuActor !== 'undefined' && win instanceof Window_MenuActor && win.active) {
        const item = scene._itemWindow && typeof scene._itemWindow.item === 'function' ? scene._itemWindow.item() : null;
        const useCur = item ? readNoteTag(item.note, NOTE_USE_CURSOR_RE) : '';
        if (useCur) return { cursor: useCur };
      }
    }
    return null;
  }

  // 检测 #显示图片 绑定的素材鼠标形状（支持探索画面点击图片素材！）
  function hitTestPictures(scene, x, y, cfg) {
    const bindings = (cfg && cfg.cursor && cfg.cursor.assetBindings) || {};
    const picKeys = Object.keys(bindings).filter(k => k.startsWith('pictures/'));
    if (!picKeys.length) return null;
    const container = scene && scene._spriteset && scene._spriteset._pictureContainer;
    if (!container || !container.children) return null;
    for (let i = container.children.length - 1; i >= 0; i--) {
      const sp = container.children[i];
      if (!sp || !sp.visible || sp.opacity <= 10 || !sp.bitmap || !sp.bitmap.isReady()) continue;
      const pic = typeof sp.picture === 'function' ? sp.picture() : null;
      const name = pic && pic.name ? pic.name() : sp._pictureName;
      if (!name) continue;
      const cur = bindings['pictures/' + name];
      if (!cur) continue;
      const b = sp.getBounds ? sp.getBounds() : null;
      if (!b || x < b.x || x > b.x + b.width || y < b.y || y > b.y + b.height) continue;
      return { cursor: cur };
    }
    return null;
  }

  // 检测地图上的可交互事件
  function hitTestMapEvent(scene, x, y, cfg) {
    if (!scene || !(scene instanceof Scene_Map) || !$gameMap || !$gameMap.events) return null;
    if ($gameMap.isEventRunning && $gameMap.isEventRunning()) return null;
    if ($gameMessage && $gameMessage.isBusy && $gameMessage.isBusy()) return null;
    const sprites = (scene._spriteset && scene._spriteset._characterSprites) || [];
    const spriteByChar = new Map();
    for (const sp of sprites) {
      if (sp && sp._character) spriteByChar.set(sp._character, sp);
    }
    const tw = $gameMap.tileWidth(), th = $gameMap.tileHeight();
    let best = null;
    for (const ev of $gameMap.events()) {
      if (!ev || ev._erased || ev._wtHidden || !ev.page()) continue;
      const sp = spriteByChar.get(ev);
      const hasCharGraphic = !!(ev.characterName && ev.characterName());
      if (hasCharGraphic && sp && (!sp.visible || sp.opacity <= 10)) continue;
      if (hasCharGraphic && (ev.isTransparent && ev.isTransparent() || (ev.opacity && ev.opacity() <= 10))) continue;
      const cur = resolveEventCursor(ev, cfg);
      if (!cur) continue;
      let hit = false;
      if (sp && sp.visible && sp.opacity > 10 && sp.width > 4 && sp.height > 4) {
        const sx = ev.screenX(), sy = ev.screenY();
        const hw = Math.max(tw * 0.5, sp.width * 0.5);
        const hh = Math.max(th, sp.height);
        if (x >= sx - hw && x <= sx + hw && y >= sy - hh && y <= sy + 4) hit = true;
      } else {
        const sx = ev.screenX(), sy = ev.screenY();
        if (x >= sx - tw * 0.5 && x <= sx + tw * 0.5 && y >= sy - th && y <= sy) hit = true;
      }
      if (hit && (!best || ev.screenY() >= best.ev.screenY())) {
        best = { ev, sp, cursor: cur, name: (ev.event && ev.event() && ev.event().name) || '' };
      }
    }
    return best;
  }

  function clearGlow() {
    if (lastGlowSprite && typeof lastGlowSprite.setBlendColor === 'function') {
      lastGlowSprite.setBlendColor([0, 0, 0, 0]);
    }
    lastGlowSprite = null;
  }

  function hideHoverLabel() {
    if (hoverLabelEl) hoverLabelEl.style.display = 'none';
  }

  function updateCursorHover() {
    const cfg = getConfig();
    if (!cfg || !cfg.cursor) return;
    const cCfg = cfg.cursor;
    const cursorActive = !!(cCfg.enabled || cCfg.defaultCursor !== 'default' || manualOverride);
    if (!cursorActive) {
      clearGlow();
      hideHoverLabel();
      return;
    }
    if (manualOverride) {
      applyCssCursor(manualOverride, cfg);
      clearGlow();
      hideHoverLabel();
      return;
    }
    const scene = SceneManager._scene;
    if (pointerCanvasX < 0 || pointerCanvasY < 0 || !scene) {
      applyCssCursor(cCfg.defaultCursor || 'default', cfg);
      clearGlow();
      hideHoverLabel();
      return;
    }

    // 1. UI / 物品列表优先
    const uiHit = hitTestUi(scene, pointerCanvasX, pointerCanvasY, cfg);
    if (uiHit) {
      clearGlow();
      hideHoverLabel();
      applyCssCursor(uiHit.cursor, cfg);
      return;
    }

    // 2. 屏幕图片素材绑定
    const picHit = hitTestPictures(scene, pointerCanvasX, pointerCanvasY, cfg);
    if (picHit) {
      clearGlow();
      hideHoverLabel();
      applyCssCursor(picHit.cursor, cfg);
      return;
    }

    // 3. 地图事件四级继承
    if (cCfg.enabled) {
      const evHit = hitTestMapEvent(scene, pointerCanvasX, pointerCanvasY, cfg);
      if (evHit) {
        applyCssCursor(evHit.cursor, cfg);
        if (cCfg.hoverGlow && evHit.sp && typeof evHit.sp.setBlendColor === 'function') {
          if (lastGlowSprite !== evHit.sp) {
            clearGlow();
            lastGlowSprite = evHit.sp;
          }
          evHit.sp.setBlendColor([255, 245, 210, 56]);
        } else {
          clearGlow();
        }
        if (cCfg.showHoverLabel && evHit.name && pointerClientX >= 0) {
          const el = ensureHoverLabelEl();
          el.textContent = evHit.name;
          el.style.left = pointerClientX + 'px';
          el.style.top = pointerClientY + 'px';
          el.style.display = 'block';
        } else {
          hideHoverLabel();
        }
        return;
      }
    }

    clearGlow();
    hideHoverLabel();
    applyCssCursor(cCfg.defaultCursor || 'default', cfg);
  }

  function onPointerMove(e) {
    pointerClientX = e.clientX;
    pointerClientY = e.clientY;
    if (typeof Graphics !== 'undefined' && Graphics.pageToCanvasX) {
      pointerCanvasX = Graphics.pageToCanvasX(e.pageX);
      pointerCanvasY = Graphics.pageToCanvasY(e.pageY);
    } else {
      pointerCanvasX = e.clientX;
      pointerCanvasY = e.clientY;
    }
    hoverDirty = true;
  }

  function onPointerLeave() {
    pointerClientX = -1;
    pointerClientY = -1;
    pointerCanvasX = -1;
    pointerCanvasY = -1;
    clearGlow();
    hideHoverLabel();
  }

  document.addEventListener('pointermove', onPointerMove, { passive: true });
  document.addEventListener('mousemove', onPointerMove, { passive: true });
  document.addEventListener('mouseleave', onPointerLeave, { passive: true });

  const _SM_updateScene = SceneManager.updateScene;
  SceneManager.updateScene = function () {
    _SM_updateScene.call(this);
    if (hoverDirty || (SceneManager._scene instanceof Scene_Map && pointerCanvasX >= 0)) {
      hoverDirty = false;
      updateCursorHover();
    }
  };

  window.RpgStudioCursor = {
    setOverride(cursorVal) { manualOverride = String(cursorVal || ''); hoverDirty = true; updateCursorHover(); },
    clearOverride() { manualOverride = ''; hoverDirty = true; updateCursorHover(); },
    getCurrent() { return activeCursorValue || 'default'; },
    getCurrentCss() { return activeCss || 'default'; },
    resolveForEvent(ev) { return resolveEventCursor(ev, getConfig() || {}); },
    resolveForItem(item) { return resolveItemHoverCursor(item, getConfig() || {}); },
    refresh() { hoverDirty = true; updateCursorHover(); },
  };
})();
