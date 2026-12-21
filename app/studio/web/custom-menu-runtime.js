/*:
 * @target MZ
 * @plugindesc rpgStudio 自定义界面
 * @author rpgStudio
 * @help 在 rpgStudio「插件市场 → 自定义界面」中设计地图菜单。
 */
(() => {
  'use strict';
  if (typeof Utils === 'undefined' || Utils.RPGMAKER_NAME !== 'MZ') return;

  const key = 'rpgStudioCustomMenu';
  const nativeTargets = ['item', 'skill', 'equip', 'status', 'formation', 'options', 'save', 'gameEnd', 'original'];
  const variableOps = [(a, b) => a === b, (a, b) => a >= b, (a, b) => a <= b, (a, b) => a > b, (a, b) => a < b, (a, b) => a !== b];
  const symbols = ['=', '>=', '<=', '>', '<', '!='];
  const menuState = () => $gameTemp._rpgStudioCustomMenu;
  const frameFor = page => ({ page, focus: '', lists: Object.create(null), details: Object.create(null) });
  const contains = (rect, x, y) => x >= rect.x && y >= rect.y && x < rect.x + rect.w && y < rect.y + rect.h;
  const clamp = (value, lo, hi) => Math.max(lo, Math.min(hi, value));

  function passes(condition) {
    if (!condition) return true;
    if (condition.kind === 'switch') return $gameSwitches.value(condition.id) === condition.on;
    const compare = variableOps[symbols.indexOf(condition.op)];
    return Boolean(compare && compare($gameVariables.value(condition.id), condition.value));
  }

  function nativeIndex(window, target) { return window.findSymbol(target); }
  function nativeEnabled(window, target) {
    const index = nativeIndex(window, target);
    return index >= 0 && window.isCommandEnabled(index);
  }

  function validPage(page) {
    return !!page?.id && Array.isArray(page.widgets) && page.widgets.every(widget => {
      if (!widget?.id || typeof widget.text !== 'string' || ![widget.x, widget.y, widget.w, widget.h, widget.size].every(Number.isFinite) || widget.w <= 0 || widget.h <= 0) return false;
      if (widget.type === 'button') return widget.action?.kind === 'native' ?
        nativeTargets.includes(widget.action.target) :
        ['back', 'page', 'script'].includes(widget.action?.kind);
      if (widget.type === 'list') return Array.isArray(widget.entries) && widget.entries.every(entry => typeof entry?.text === 'string');
      return ['label', 'image'].includes(widget.type);
    });
  }

  function canOpen(root, profile) {
    if (!validPage(root) || !Number.isFinite(profile.width) || profile.width <= 0 || !Number.isFinite(profile.height) || profile.height <= 0) return false;
    const native = new Window_MenuCommand(new Rectangle(0, 0, 240, 64));
    const viable = root.widgets.some(widget => {
      if (!widget || !passes(widget.visible)) return false;
      if (widget.type === 'list' && widget.entries?.length) return true;
      if (widget.type !== 'button' || !passes(widget.available)) return false;
      const action = widget.action;
      return action?.kind === 'native' && (action.target === 'original' || nativeEnabled(native, action.target)) ||
        action?.kind === 'page' && action.target !== root.id && profile.pages.some(page => page?.id === action.target && validPage(page)) ||
        action?.kind === 'script' && action.list?.length > 1;
    });
    native.destroy();
    return viable;
  }

  const callMenu = Scene_Map.prototype.callMenu;
  Scene_Map.prototype.callMenu = function() {
    const profile = $dataSystem[key];
    const root = profile?.version === 1 && profile.enabled && Array.isArray(profile.pages) && profile.pages.find(page => page?.id === profile.root);
    if (!root || !canOpen(root, profile)) return callMenu.call(this);
    $gameTemp._rpgStudioCustomMenu = { frames: [frameFor(root.id)] };
    SoundManager.playOk();
    SceneManager.push(Scene_StudioCustomMenu);
    Window_MenuCommand.initCommandPosition();
    $gameTemp.clearDestination();
    this._mapNameWindow.hide();
    this._waitCount = 2;
  };

  const setupStartingEvent = Game_Map.prototype.setupStartingEvent;
  Game_Map.prototype.setupStartingEvent = function() {
    const pending = $gameTemp._rpgStudioMenuAction;
    if (pending && pending.map !== this.mapId()) delete $gameTemp._rpgStudioMenuAction;
    if (setupStartingEvent.call(this)) return true;
    if (!pending || pending.map !== this.mapId() || $gamePlayer.isTransferring() || SceneManager.isSceneChanging()) return false;
    delete $gameTemp._rpgStudioMenuAction;
    this._interpreter.setup(pending.list, 0);
    return true;
  };

  function panel(bitmap, r, fill, radius = 0, border = '') {
    const ctx = bitmap.context, { x, y, w, h } = r;
    const a = Math.min(w / 2, h / 2, radius);
    ctx.beginPath();
    ctx.moveTo(x + a, y);
    ctx.arcTo(x + w, y, x + w, y + h, a);
    ctx.arcTo(x + w, y + h, x, y + h, a);
    ctx.arcTo(x, y + h, x, y, a);
    ctx.arcTo(x, y, x + w, y, a);
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (border) { ctx.lineWidth = 2; ctx.strokeStyle = border; ctx.stroke(); }
  }

  function drawText(bitmap, value, r, size, color, align = 'left', multiline = false, offset = 0) {
    if (r.w < 1 || r.h < 1) return 0;
    bitmap.fontSize = Math.max(8, size);
    bitmap.textColor = color;
    const lineHeight = Math.ceil(bitmap.fontSize * 1.25);
    if (!multiline) {
      bitmap.drawText(value, r.x, r.y, r.w, r.h, align);
      return 0;
    }
    const lines = [];
    const max = Math.max(1, Math.floor(r.h / lineHeight));
    for (const paragraph of String(value).split('\n')) {
      let line = '';
      for (const character of paragraph) {
        if (line && bitmap.measureTextWidth(line + character) > r.w) {
          lines.push(line);
          line = '';
        }
        line += character;
      }
      lines.push(line);
    }
    const lastOffset = Math.max(0, lines.length - max), start = Math.min(offset, lastOffset);
    lines.slice(start, start + max).forEach((line, i) => bitmap.drawText(line, r.x, r.y + lineHeight * i, r.w, lineHeight, align));
    return lastOffset;
  }

  class Scene_StudioCustomMenu extends Scene_Menu {
    create() {
      this._profile = $dataSystem[key];
      this._pictures = new Map();
      super.create();
      this._canvas = new Sprite(new Bitmap(Graphics.boxWidth, Graphics.boxHeight));
      this._canvas.x = this._windowLayer.x;
      this._canvas.y = this._windowLayer.y;
      this._canvas.bitmap.fontFace = $gameSystem.mainFontFace();
      this.addChildAt(this._canvas, this.getChildIndex(this._windowLayer));
      this._cancelButton?.setClickHandler(() => this.cancel());
      this.refresh();
    }

    createCommandWindow() {
      super.createCommandWindow();
      this._commandWindow.hide();
      this._commandWindow.deactivate();
    }
    createGoldWindow() { /* 画布提供菜单布局。 */ }
    createStatusWindow() { super.createStatusWindow(); this._statusWindow.hide(); }
    statusWindowRect() { return new Rectangle(0, this.mainAreaTop(), Graphics.boxWidth, this.mainAreaHeight()); }
    get frame() { const frames = menuState().frames; return frames[frames.length - 1]; }
    get page() { return this._profile.pages.find(page => page?.id === this.frame.page); }

    update() {
      super.update();
      if (!this.isActive() || SceneManager.isSceneChanging() || this._statusWindow.active) return;
      if (Input.isTriggered('cancel') || TouchInput.isCancelled()) { this.cancel(); return; }
      const dx = Number(Input.isRepeated('right')) - Number(Input.isRepeated('left'));
      const dy = Number(Input.isRepeated('down')) - Number(Input.isRepeated('up'));
      if (dx || dy) { this.moveFocus(dx, dy); return; }
      const x = TouchInput.x - this._canvas.x, y = TouchInput.y - this._canvas.y;
      const focused = this._choices.find(widget => widget.id === this.frame.focus);
      if (focused?.type === 'list' && (Input.isRepeated('pageup') || Input.isRepeated('pagedown'))) {
        this.scrollDetail(focused, Input.isRepeated('pageup') ? -3 : 3);
        return;
      }
      let row;
      for (let i = this._choices.length - 1; i >= 0; i--) {
        if (contains(this._choices[i], x, y)) { row = this._choices[i]; break; }
      }
      if (row?.type === 'list' && Math.abs(TouchInput.wheelY) >= 20) {
        this.frame.focus = row.id;
        this.scrollList(row, x > row.x + this.listLayout(row).left, Math.sign(TouchInput.wheelY));
      }
      this.updateListDrag(row, x, y);
      if (TouchInput.isClicked() && row && !this._cancelButton?.isBeingTouched()) {
        this.frame.focus = row.id;
        this.paint();
        if (row.type === 'list') this.pickList(row, x, y);
        else this.activate(row);
      } else if (Input.isTriggered('ok')) {
        if (focused?.type === 'button') this.activate(focused);
      }
      if (this._dirty) this.paint();
    }

    refresh() {
      this._listDrag = null;
      this._commandWindow.refresh();
      const sx = Graphics.boxWidth / this._profile.width, sy = Graphics.boxHeight / this._profile.height;
      this._widgets = this.page.widgets.filter(widget => passes(widget.visible)).map(widget => ({
        ...widget, x: widget.x * sx, y: widget.y * sy, w: widget.w * sx, h: widget.h * sy, size: widget.size * Math.min(sx, sy),
      }));
      this._choices = this._widgets.filter(widget => widget.type === 'list' && widget.entries.length || widget.type === 'button' &&
        (widget.action.kind !== 'native' || widget.action.target === 'original' || nativeIndex(this._commandWindow, widget.action.target) >= 0));
      this._widgets = this._widgets.filter(widget => widget.type !== 'button' || this._choices.includes(widget));
      if (!this._choices.some(widget => widget.id === this.frame.focus)) {
        this.frame.focus = (this._choices.find(widget => this.available(widget)) || this._choices[0])?.id || '';
      }
      this.paint();
    }

    available(widget) {
      if (widget.type === 'list') return true;
      const action = widget.action;
      if (!passes(widget.available)) return false;
      if (action.kind === 'native') return action.target === 'original' || nativeEnabled(this._commandWindow, action.target);
      if (action.kind === 'page') return action.target !== this.frame.page && this._profile.pages.some(page => page?.id === action.target && validPage(page));
      return true;
    }

    moveFocus(dx, dy) {
      const from = this._choices.find(widget => widget.id === this.frame.focus);
      if (!from) return;
      if (from.type === 'list' && dy && this.moveList(from, dy)) { this.paint(); return; }
      let next, best = Infinity;
      for (const to of this._choices) {
        const x = to.x + to.w / 2 - from.x - from.w / 2;
        const y = to.y + to.h / 2 - from.y - from.h / 2;
        if ((dx ? x * dx : y * dy) <= 0) continue;
        const score = (dx ? Math.abs(y) : Math.abs(x)) * 2 + Math.hypot(x, y);
        if (score < best) { best = score; next = to; }
      }
      if (next) { this.frame.focus = next.id; SoundManager.playCursor(); this.paint(); }
    }

    activate(widget) {
      if (!this.available(widget)) { SoundManager.playBuzzer(); return; }
      const action = widget.action;
      if (action.kind === 'back') { this.cancel(); return; }
      const state = menuState();
      if (action.kind === 'page') {
        const previous = state.frames.findIndex(frame => frame.page === action.target);
        if (previous === -1) state.frames.push(frameFor(action.target));
        else state.frames.length = previous + 1;
        SoundManager.playOk(); this.refresh(); return;
      }
      if (action.kind === 'script') {
        if (!action.list?.length) { SoundManager.playBuzzer(); return; }
        if (action.mode === 'menu') {
          const safe = action.list.every(command => command.code === 0 || command.code === 121 || command.code === 122 && command.parameters[3] === 0);
          if (!safe) { SoundManager.playBuzzer(); return; }
          const interpreter = new Game_Interpreter();
          interpreter.setup(action.list, 0);
          interpreter.update();
          SoundManager.playOk(); this.refresh(); return;
        }
        if (!$gameTemp._rpgStudioMenuAction) $gameTemp._rpgStudioMenuAction = { map: $gameMap.mapId(), list: action.list };
        SoundManager.playOk(); this.leave(); return;
      }
      SoundManager.playOk();
      if (action.target === 'original') { SceneManager.push(Scene_Menu); return; }
      this._commandWindow.selectSymbol(action.target);
      this._commandWindow.callHandler(action.target);
      if (this._statusWindow.active) this._statusWindow.show();
    }

    onPersonalCancel() {
      super.onPersonalCancel();
      this._commandWindow.deactivate();
      this._statusWindow.hide();
      this.refresh();
    }
    onFormationCancel() {
      super.onFormationCancel();
      if (!this._commandWindow.active) return;
      this._commandWindow.deactivate();
      this._statusWindow.hide();
      this.refresh();
    }
    cancel() {
      if (this._statusWindow.active) { this._statusWindow.processCancel(); return; }
      SoundManager.playCancel();
      if (menuState().frames.length > 1) { menuState().frames.pop(); this.refresh(); }
      else this.leave();
    }
    leave() { delete $gameTemp._rpgStudioCustomMenu; this.popScene(); }

    listLayout(widget) {
      const rowHeight = Math.max(22, Math.round(widget.size * 1.6));
      const count = Math.max(1, Math.floor((widget.h - 12) / rowHeight));
      const left = Math.round(widget.w * 0.42);
      const states = this.frame.lists;
      const index = clamp(states[widget.id] || 0, 0, Math.max(0, widget.entries.length - 1));
      return { rowHeight, count, left, index, first: clamp(index - count + 1, 0, Math.max(0, widget.entries.length - count)) };
    }
    moveList(widget, amount) {
      const { index } = this.listLayout(widget), next = clamp(index + amount, 0, widget.entries.length - 1);
      if (next === index) return false;
      this.frame.lists[widget.id] = next;
      this.frame.details[widget.id] = 0;
      SoundManager.playCursor();
      return true;
    }
    pickList(widget, x, y) {
      const { rowHeight, count, left, first } = this.listLayout(widget);
      if (x > widget.x + left || y < widget.y + 6) return;
      const row = Math.floor((y - widget.y - 6) / rowHeight), index = first + row;
      if (row >= count || index >= widget.entries.length) return;
      this.frame.lists[widget.id] = index;
      this.frame.details[widget.id] = 0;
      SoundManager.playCursor(); this.paint();
    }

    scrollDetail(widget, amount) {
      const details = this.frame.details;
      details[widget.id] = clamp((details[widget.id] || 0) + amount, 0, widget.detailMax || 0);
      this.paint();
    }

    scrollList(widget, detail, amount) {
      if (detail) this.scrollDetail(widget, amount);
      else { this.moveList(widget, amount); this.paint(); }
    }

    updateListDrag(row, x, y) {
      if (TouchInput.isTriggered() && row?.type === 'list') {
        this._listDrag = { row, y, detail: x > row.x + this.listLayout(row).left };
      }
      const drag = this._listDrag;
      if (!drag) return;
      if (!TouchInput.isPressed()) { this._listDrag = null; return; }
      const step = Math.trunc((drag.y - y) / 24);
      if (!step) return;
      drag.y -= step * 24;
      this.frame.focus = drag.row.id;
      this.scrollList(drag.row, drag.detail, step);
    }

    picture(name, rect, cover = false) {
      if (!name) return;
      if (!this._pictures.has(name)) {
        const ext = this._profile.pictureExtensions?.[name];
        const bitmap = Bitmap.load('img/pictures/' + Utils.encodeURI(name) + (['.jpg', '.jpeg', '.webp'].includes(ext) ? ext : '.png'));
        this._pictures.set(name, bitmap);
        bitmap.addLoadListener(() => { this._dirty = true; });
      }
      const image = this._pictures.get(name);
      if (!image.isReady() || !image.width || !image.height) return;
      const scale = (cover ? Math.max : Math.min)(rect.w / image.width, rect.h / image.height);
      const w = image.width * scale, h = image.height * scale;
      const target = this._canvas.bitmap;
      target.context.save();
      target.context.beginPath(); target.context.rect(rect.x, rect.y, rect.w, rect.h); target.context.clip();
      target.blt(image, 0, 0, image.width, image.height, rect.x + (rect.w - w) / 2, rect.y + (rect.h - h) / 2, w, h);
      target.context.restore();
    }

    paint() {
      this._dirty = false;
      const bitmap = this._canvas.bitmap, page = this.page;
      bitmap.fillAll(page.color);
      this.picture(page.background, { x: 0, y: 0, w: bitmap.width, h: bitmap.height }, true);
      for (const widget of this._widgets) {
        const focused = widget.id === this.frame.focus;
        if (widget.type === 'image') this.picture(widget.image, widget);
        if (widget.type === 'label') {
          const amount = widget.variable ? String($gameVariables.value(widget.variable)) : '';
          const text = widget.variable && !widget.text.includes('{值}') ? widget.text + amount : widget.text.replace(/\{值\}/g, () => amount);
          drawText(bitmap, text, widget, widget.size, widget.color, 'left', true);
        }
        if (widget.type === 'button') {
          const enabled = this.available(widget);
          bitmap.paintOpacity = enabled ? 255 : 112;
          panel(bitmap, widget, widget.fill, widget.radius);
          this.picture(widget.image, widget, true);
          drawText(bitmap, widget.text, { ...widget, x: widget.x + 6, w: widget.w - 12 }, widget.size, widget.color, 'center');
          bitmap.paintOpacity = 255;
          if (focused) panel(bitmap, widget, '', widget.radius, '#78caff');
        }
        if (widget.type === 'list') this.paintList(widget, focused);
      }
      bitmap.baseTexture.update();
    }

    paintList(widget, focused) {
      const bitmap = this._canvas.bitmap;
      panel(bitmap, widget, widget.fill, 8, focused ? '#78caff' : '');
      const { rowHeight, count, left, first, index } = this.listLayout(widget);
      widget.entries.slice(first, first + count).forEach((entry, row) => {
        const rect = { x: widget.x + 5, y: widget.y + 6 + row * rowHeight, w: left - 10, h: rowHeight };
        if (first + row === index) panel(bitmap, rect, '#3a5a78', 5);
        drawText(bitmap, passes(entry.condition) ? entry.text : '未发现', { ...rect, x: rect.x + 5, w: rect.w - 10 }, widget.size, widget.color);
      });
      widget.detailMax = 0;
      const entry = widget.entries[index];
      if (!entry || !passes(entry.condition)) return;
      const rect = { x: widget.x + left + 8, y: widget.y + 10, w: widget.w - left - 16, h: widget.h - 20 };
      const titleHeight = Math.ceil(widget.size * 1.6);
      drawText(bitmap, entry.text, { ...rect, h: titleHeight }, widget.size, widget.color);
      rect.y += titleHeight; rect.h -= titleHeight;
      if (entry.image && rect.h > 36) {
        const h = Math.round(rect.h * 0.4);
        this.picture(entry.image, { ...rect, h });
        rect.y += h + 4; rect.h -= h + 4;
      }
      widget.detailMax = drawText(bitmap, entry.detail, rect, Math.max(10, widget.size - 2), widget.color, 'left', true, this.frame.details[widget.id]);
    }

    terminate() {
      super.terminate();
      this._canvas.bitmap.destroy();
      this._pictures.forEach(picture => picture.destroy());
    }
  }
})();
