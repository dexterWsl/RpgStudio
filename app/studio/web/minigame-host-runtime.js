'use strict';
// rpgStudio 小游戏宿主（MZ）。
// 只负责通用生命周期：注册玩法、按名字取工程方案、启动玩法自己的场景、记录结果、提供查询/公开接口。
// 具体玩法（规则内核、场景、动作、参数、画面按钮）由先加载本文件、后加载的玩法插件 registerGame 注册。
(() => {
  const HOST_PLUGIN = 'RpgStudio_Minigame';
  const HOST_STORE = '_rpgStudioMinigames';
  const registry = new Map();
  const listeners = [];
  const isObject = v => !!v && typeof v === 'object' && !Array.isArray(v);
  const textOf = (v, max) => String(v == null ? '' : v).trim().slice(0, max);

  // ---------- 注册与查询 ----------
  function registerGame(def) {
    if (!def || typeof def.id !== 'string' || !/^[a-z0-9_-]+$/.test(def.id)) throw new Error('小游戏注册缺少合法的 id');
    if (!Array.isArray(def.names) || !def.names.length) throw new Error('小游戏「' + def.id + '」注册缺少名称');
    if (!def.key) throw new Error('小游戏「' + def.id + '」注册缺少工程数据字段 key');
    if (typeof def.makeScheme !== 'function' || typeof def.computeQueries !== 'function' || typeof def.scene !== 'function') throw new Error('小游戏「' + def.id + '」注册缺少 makeScheme / computeQueries / scene');
    registry.set(def.id, def);
    return def;
  }
  function gameIdOf(ref) {
    const s = String(ref == null ? '' : ref).trim();
    if (!s) return '';
    if (registry.has(s)) return s;
    for (const def of registry.values()) if (Array.isArray(def.names) && def.names.includes(s)) return def.id;
    return '';
  }
  function findGame(ref) {
    const id = gameIdOf(ref);
    return id ? registry.get(id) : null;
  }
  function configOf(def) {
    const raw = typeof $dataSystem !== 'undefined' ? $dataSystem[def.key] : null;
    if (Array.isArray(raw)) return { enabled: true, schemes: raw };
    return { enabled: !!raw && raw.enabled === true, schemes: raw && Array.isArray(raw.schemes) ? raw.schemes : [] };
  }
  function schemeOf(def, ref) {
    const all = configOf(def).schemes, name = textOf(ref, 80);
    return name ? all.find(s => s && (String(s.name) === name || String(s.id) === name)) || null : all[0] || null;
  }
  function ensureStore() {
    if (!$gameSystem[HOST_STORE] || typeof $gameSystem[HOST_STORE] !== 'object') $gameSystem[HOST_STORE] = { last: {} };
    if (!isObject($gameSystem[HOST_STORE].last)) $gameSystem[HOST_STORE].last = {};
    return $gameSystem[HOST_STORE];
  }
  function games() {
    return [...registry.values()].map(def => ({
      id: def.id, names: def.names.slice(), plugin: def.plugin || '', key: def.key,
      displayName: def.displayName || def.title || def.id, description: def.description || '',
      actions: def.actions || [], slots: def.slots || [], queries: def.queries || [], params: def.params || [],
    }));
  }
  function query(gameRef, queryRef) {
    const def = findGame(gameRef); if (!def) return false;
    const ref = String(queryRef == null ? '' : queryRef);
    const q = (def.queries || []).find(x => x.id === ref || (Array.isArray(x.names) && x.names.includes(ref)));
    if (!q) return false;
    const last = ensureStore().last[def.id];
    if (!last || !last.queries) return q.type === 'bool' ? false : null;
    return q.type === 'bool' ? !!last.queries[q.id] : last.queries[q.id];
  }
  function value(gameRef, queryRef) { return query(gameRef, queryRef); }
  function last(gameRef) {
    const id = gameIdOf(gameRef);
    return id ? ensureStore().last[id] || null : null;
  }
  function on(event, fn) {
    if (event !== 'finish' || typeof fn !== 'function') return () => {};
    listeners.push(fn);
    return () => { const i = listeners.indexOf(fn); if (i >= 0) listeners.splice(i, 1); };
  }

  // ---------- 启动 / 结果 ----------
  function makeLaunch(def, options) {
    const config = configOf(def);
    if (!config.enabled) throw new Error((def.displayName || def.title || def.id) + '还没有启用，请先在插件市场里保存并启用。');
    const opts = options && typeof options === 'object' ? options : {};
    const raw = schemeOf(def, opts.scheme);
    if (!raw) throw new Error('找不到小游戏方案「' + (textOf(opts.scheme, 80) || '默认') + '」。');
    const overrides = opts.overrides && typeof opts.overrides === 'object' ? opts.overrides : {};
    const scheme = def.makeScheme({ ...raw, rules: { ...(raw.rules || {}), ...overrides } });
    return { def, scheme };
  }
  function start(gameRef, options = {}) {
    const def = findGame(gameRef);
    if (!def) throw new Error('没有叫「' + gameRef + '」的小游戏玩法。');
    const { scheme } = makeLaunch(def, options);
    SceneManager.push(def.scene); SceneManager.prepareNextScene({ scheme, game: def, host: api });
    return true;
  }
  function startMinigame(interpreter, args) {
    const payload = args && typeof args === 'object' ? args : {};
    try {
      let def = payload.game ? findGame(payload.game) : (registry.size === 1 ? [...registry.values()][0] : null);
      if (!def) throw new Error(payload.game ? '没有叫「' + payload.game + '」的小游戏玩法。' : '还没有注册任何小游戏玩法。');
      const { scheme } = makeLaunch(def, { scheme: payload.scheme, overrides: payload.overrides });
      SceneManager.push(def.scene); SceneManager.prepareNextScene({ scheme, game: def, host: api });
      if (interpreter && typeof interpreter.wait === 'function') interpreter.wait(1);
    } catch (error) {
      $gameMessage.add('小游戏无法开始：' + error.message);
    }
  }
  function recordResult(def, scheme, state) {
    const queries = def.computeQueries(state, scheme);
    const params = typeof def.paramsOf === 'function' ? def.paramsOf(scheme) : (scheme.rules || {});
    const record = {
      game: def.id, scheme: scheme.name, status: state.status, endReason: state.endReason || '', params, queries, at: Date.now(),
    };
    ensureStore().last[def.id] = record;
    return record;
  }
  // 玩法场景结束时调用：宿主统一记结果、通知监听、关闭场景并让事件解释器继续。
  function finish(gameRef, scheme, state) {
    const def = findGame(gameRef);
    if (!def) return null;
    const record = recordResult(def, scheme, state);
    for (const fn of listeners.slice()) { try { fn({ ...record, queries: { ...record.queries } }); } catch (error) { if (typeof console !== 'undefined') console.warn('[rpgStudio] 小游戏结束监听失败：', error); } }
    if (typeof SceneManager !== 'undefined' && !SceneManager.isSceneChanging()) SceneManager.pop();
    return record;
  }

  const api = {
    PLUGIN_NAME: HOST_PLUGIN, HOST_PLUGIN, registerGame, games, start, finish, query, value, last, on,
    gameIdOf, schemeOf: (gameRef, schemeRef) => { const def = findGame(gameRef); return def ? schemeOf(def, schemeRef) : null; },
  };

  if (typeof window !== 'undefined') {
    const existing = window.RpgStudioMiniGames && typeof window.RpgStudioMiniGames === 'object' ? window.RpgStudioMiniGames : {};
    window.RpgStudioMiniGames = Object.assign(existing, api);
  }

  if (typeof PluginManager !== 'undefined' && PluginManager.registerCommand) {
    PluginManager.registerCommand(HOST_PLUGIN, 'start', function (args) { startMinigame(this, args || {}); });
  }
  const _pluginCommand = Game_Interpreter.prototype.pluginCommand;
  Game_Interpreter.prototype.pluginCommand = function (command, args) {
    _pluginCommand.apply(this, arguments);
    if (command !== HOST_PLUGIN) return;
    const words = args && typeof args.length === 'number' ? Array.prototype.slice.call(args) : [];
    if (words[0] !== 'start') return;
    let parsed = {};
    try { parsed = JSON.parse(words.slice(1).join(' ')); } catch { parsed = { scheme: words.slice(1).join(' ') }; }
    startMinigame(this, parsed);
  };
})();
