'use strict';
// 演出插件 RpgStudio_Stage：编辑器自动装进游戏的那个插件（js/plugins/RpgStudio_Stage.js）
//
//   插件指令（编辑框里的写法 → 插件指令，见 core/script.js）
//     #飘字 [谁：]文字            float     字从人物头上（或画面中间）飘起来再淡掉，不挡剧情
//     #动作 谁 步骤…              act       按名字找到人，走几步、转身、跳、冒气泡
//     #扮演 谁 [行走图 编号]       as        场景里：主角的小人换成这个人（场景播完自动换回）
//     #传送 [谁] 地图 x y …        transfer  带「谁」或「到了以后的步骤」的传送（不带的还是普通的「场所移动」）
//   不用写指令、装上就生效的
//     场景独立：场景（公共事件第一条是注释 <RpgStudioScene>）里传送过、扮演过别人，
//               场景播完主角回到进场景前的地方、换回原来的样子（跟着的队友、透明、速度也恢复）
//     选项条件：选项文字里的 <<[条件]>> / (([条件]))（WD_ConditionalChoice 的写法，见 core/choicecond.js）；
//               游戏里装了 WD_ConditionalChoice 就交给它，没装由这个插件来演
//
//   ensure(root)：游戏里没有这个插件就装上（写文件、在 js/plugins.js 里登记）；版本旧了就换新的
//   wants(list)：这一串指令要不要这个插件（用了它的插件指令，或者选项里有条件）
const fs = require('fs');
const path = require('path');
const { MARK } = require('./scenes.js');
const marks = require('./marks.js');
const { VOICE_PREFIX, validName, voiceBefore } = require('./audio-cues.js');

const PLUGIN = 'RpgStudio_Stage';
const VERSION = 25;
const DESCRIPTION = 'rpgStudio 演出：配音、场景音乐、光源、动作、弹窗和选项条件';
const ENTRY = { name: PLUGIN, status: true, description: DESCRIPTION, parameters: {} };
const PLUGIN_FILE = `js/plugins/${PLUGIN}.js`;
const KEY = 'rpgStudioStage';
const used = system => system?.[KEY] === true;

// 插件指令和参数（MZ 的插件指令每个参数一行续行「谁 = 林屿」，跟 RPG Maker MZ 编辑器写出来的一样）
const COMMANDS = {
  bgm: { text: '场景音乐', args: [['name', '曲名'], ['ending', '结束并恢复']] },
  light: { text: '切换光源', args: [['target', '光源'], ['on', '开启']] },
  lightRange: { text: '调整光源范围', args: [['target', '光源'], ['radius', '照射距离'], ['angle', '光束张角']] },
  tileLayer: { text: '地图图层显隐', args: [['layer', '图层'], ['show', '显示']] },
  float: { text: '飘字', args: [['who', '谁'], ['text', '文字']] },
  speech: { text: '文字气泡', args: [['who', '谁'], ['text', '文字']] },
  act: { text: '动作', args: [['who', '谁'], ['steps', '步骤'], ['wait', '等做完']] },
  as: { text: '扮演', args: [['who', '谁'], ['sheet', '行走图'], ['index', '编号']] },
  look: { text: '切换小人', args: [['actor', '角色'], ['look', '造型'], ['sheet', '行走图'], ['index', '编号'], ['face', '头像'], ['faceIndex', '头像编号']] },
  transfer: { text: '传送', args: [['who', '谁'], ['map', '地图'], ['x', 'X'], ['y', 'Y'], ['dir', '朝向'], ['steps', '到了以后']] },
  popup: { text: '文字输入弹窗', args: [['prompt', '提示'], ['key', '输入名称'], ['fallback', '默认值']] },
  popupName: { text: '用弹窗输入改名', args: [['actor', '角色（0 为主角）'], ['key', '输入名称']] },
  openingGuard: { text: '仅在开始新游戏时继续', args: [] },
};

// 步骤（#动作 后面的那些词）→ 移动路线指令编号（Game_Character.ROUTE_*）
//   上下左右可以带步数（上3）；等可以带秒（等0.5）；速度 1~6；前进 / 后退也可以带步数（前进3）
const STEP_CODES = {
  上: 4, 下: 1, 左: 2, 右: 3, 前进: 12, 后退: 13, 靠近主角: 10, 远离主角: 11, 乱走: 9,
  转上: 19, 转下: 16, 转左: 17, 转右: 18, 转身: 22, 面向主角: 25, 背对主角: 26,
  跳: 14, 慢: 29, 快: 29, 隐身: 39, 现身: 40, 穿透: 37, 不穿透: 38, 踏步: 33, 停步: 34,
};
const BALLOON_STEPS = { '！': 1, '!': 1, '？': 2, '?': 2, '♪': 3, '♥': 4, '怒': 5, '汗': 6, '乱': 7, '…': 8, '……': 8, '灯': 9, 'Zzz': 10, 'zzz': 10 };
const STEP_RE = /^(?:(上|下|左|右|前进|后退)(\d{1,2})?|等(\d+(?:\.\d+)?)秒?|速度([1-6]))$/;
const DIAGONALS = { 转左下: 1, 转右下: 3, 转左上: 7, 转右上: 9 };
const validStep = s => STEP_RE.test(s) || Object.hasOwn(DIAGONALS, s) || s in STEP_CODES || s in BALLOON_STEPS;
// 朝向：0 = 不变（RPG Maker 的「场所移动」也是这几个数）
const DIRS = { 下: 2, 左: 4, 右: 6, 上: 8 };
const DIR_TEXT = { 2: '下', 4: '左', 6: '右', 8: '上' };

const pluginSource = () => `//=============================================================================
// ${PLUGIN}.js  v${VERSION}
// rpgStudio 演出插件（编辑器自动装上的；#飘字 #动作 #扮演 #传送、场景独立、选项条件都靠它，别删）
//=============================================================================
/*:
 * @target MZ
 * @plugindesc ${DESCRIPTION}
 * @author rpgStudio
 * @url https://github.com/dexterWsl/rpgstudio
 *
 * @help
 * rpgStudio 编辑框里的这几种写法会变成这个插件的插件指令：
 *
 *   #飘字 林屿：真的是我的问题吗      字从林屿头上飘起来再淡掉（不挡剧情）
 *   #飘字 画面：……                 在画面中间随便一处飘
 *   #气泡 林屿：你好                在角色头顶显示文字气泡
 *   #移动 赵磊 转身 ！ 下2 等0.5 转右上
 *   #移动 王浩 跳 不等               不等 = 不等他做完，接着往下（两个人一起动）
 *
 * 场景（公共事件第一条是注释 <RpgStudioScene>）里：
 *   #扮演 圣佳                       主角的小人换成圣佳（数据库里叫这个名字的角色的行走图）
 *   #扮演 路人 People1 3             没有角色的人：写行走图和编号
 *   #传送 圣佳 学校 10 5 前进3        换成圣佳、传送过去、到了往前走 3 格
 *   场景里传送过、扮演过别人：场景播完主角自动回到进场景前的地方，换回原来的样子。
 *   场景外的传送就是主角传送，不受影响。
 *
 * 选项条件（游戏里没装 WD_ConditionalChoice 时由这个插件来演，写法一样）：
 *   <<[s[3]]>>选项文字       开关 3 开着的时候这个选项是灰的、选不了
 *   (([!v[5]>=2]))选项文字   变量 5 不到 2 的时候不显示这个选项
 *
 * 「谁」：主角 / 本事件 / 带队角色的名字（= 主角）/ 正在扮演的人 / 这张地图上事件的名字
 *       （事件名「赵磊·吃饭/赵磊」「赵磊·走」这种也认得出是赵磊；有好几个时先找看得见的）。
 * 步骤：上 下 左 右 前进 后退（可带步数：上3、前进3）、靠近主角、远离主角、乱走、
 *       转上 转下 转左 转右、转左上 转右上 转左下 转右下、转身、面向主角、背对主角、跳、等0.5（秒）、
 *       速度1~6、慢、快、隐身、现身、穿透、不穿透、踏步、停步、
 *       气泡：！ ？ ♪ ♥ 怒 汗 乱 … 灯 Zzz
 * 走不过去的那一步会跳过，不会卡住。
 *
 * @command bgm
 * @text 场景音乐
 * @arg name
 * @text 曲名
 * @type file
 * @dir audio/bgm
 * @arg ending
 * @text 结束并恢复
 * @type boolean
 * @default false
 *
 * @command light
 * @text 切换光源
 * @arg target
 * @text 光源
 * @desc player 代表主角，地图光源写成 x,y
 * @default player
 * @arg on
 * @text 开启
 * @type boolean
 * @default true
 *
 * @command lightRange
 * @text 调整光源范围
 * @arg target
 * @text 光源
 * @desc player 代表主角，地图光源写成 x,y
 * @default player
 * @arg radius
 * @text 照射距离（格）
 * @type number
 * @min 0.5
 * @max 256
 * @decimals 1
 * @default 6
 * @arg angle
 * @text 光束张角（度）
 * @type number
 * @min 1
 * @max 360
 * @default 60
 *
 * @command tileLayer
 * @text 地图图层显隐
 * @arg layer
 * @text 图层
 * @type number
 * @min 1
 * @max 4
 * @default 1
 * @arg show
 * @text 显示
 * @type boolean
 * @default true
 *
 * @command float
 * @text 飘字
 * @arg who
 * @text 谁
 * @desc 主角 / 本事件 / 画面 / 地图上事件的名字；空 = 主角
 * @default
 * @arg text
 * @text 文字
 * @default
 *
 * @command speech
 * @text 文字气泡
 * @arg who
 * @text 谁
 * @default 本事件
 * @arg text
 * @text 文字
 * @default
 *
 * @command act
 * @text 动作
 * @arg who
 * @text 谁
 * @default 主角
 * @arg steps
 * @text 步骤
 * @desc 用空格隔开，比如：转身 ！ 下2 等0.5
 * @default
 * @arg wait
 * @text 等做完
 * @type boolean
 * @default true
 *
 * @command as
 * @text 扮演
 * @desc 场景里：主角的小人换成这个人，场景播完自动换回
 * @arg who
 * @text 谁
 * @desc 角色名（用数据库里这个角色的行走图）；主角 = 换回主角
 * @default
 * @arg sheet
 * @text 行走图
 * @desc 不是角色的人才要写（img/characters 里的图名）
 * @default
 * @arg index
 * @text 编号
 * @desc 行走图里的第几个（0~7）
 * @default 0
 *
 * @command look
 * @text 切换小人
 * @desc 切换角色关联的小人造型，并同步刷新主角与地图上对应的 NPC
 * @arg actor
 * @text 角色
 * @desc 角色编号（0 = 主角）
 * @default 0
 * @arg look
 * @text 造型
 * @desc 人物页关联的小人名称；默认 = 恢复原貌
 * @default 默认
 * @arg sheet
 * @text 行走图
 * @default
 * @arg index
 * @text 编号
 * @default 0
 * @arg face
 * @text 头像
 * @default
 * @arg faceIndex
 * @text 头像编号
 * @default 0
 *
 * @command transfer
 * @text 传送
 * @desc 在场景里：传送完、场景播完自动回到原来的地方
 * @arg who
 * @text 谁
 * @desc 场景里换成谁来演（角色名）；空 = 不换人
 * @default
 * @arg map
 * @text 地图
 * @type number
 * @default 1
 * @arg x
 * @text X
 * @type number
 * @default 0
 * @arg y
 * @text Y
 * @type number
 * @default 0
 * @arg dir
 * @text 朝向
 * @desc 0 = 不变，2 下 4 左 6 右 8 上
 * @default 0
 * @arg steps
 * @text 到了以后
 * @desc 到了以后做的动作（跟「动作」的步骤一样）
 * @default
 *
 * @command popup
 * @text 文字输入弹窗
 * @arg prompt
 * @text 提示
 * @arg key
 * @text 输入名称
 * @arg fallback
 * @text 默认值
 *
 * @command popupName
 * @text 用弹窗输入改名
 * @arg actor
 * @text 角色（0 为主角）
 * @type number
 * @default 0
 * @arg key
 * @text 输入名称
 *
 * @command openingGuard
 * @text 仅在开始新游戏时继续
 */
(() => {
  const NAME = "${PLUGIN}";
  const MZ = typeof PluginManager.registerCommand === "function";
  const CODES = ${JSON.stringify(STEP_CODES)};
  const DIAGONALS = ${JSON.stringify(DIAGONALS)};
  const BALLOONS = ${JSON.stringify(BALLOON_STEPS)};
  const SCENE_MARK = ${JSON.stringify(MARK)};
  const EV_MARK = "<RpgStudioMark>";   // 事件页最前面的标识注释，见 core/marks.js
  const hasPlugin = n => typeof $plugins !== "undefined" && $plugins.some(p => p && p.status && p.name === n);

  // ---------- 找人 ----------
  function findCharacter(interp, who) {
    who = String(who || "").trim();
    const player = $gamePlayer;
    if (!who || who === "主角" || who === "玩家") return player;
    if (who === "本事件" || who === "这个人") return interp.character(0);
    if (player._rsAs && player._rsAs.name === who) return player;
    const leader = $gameParty.leader();
    if (!player._rsAs && leader && leader.name() === who) return player;
    // 名字完全一样的优先；其次是「赵磊·吃饭/赵磊」这种几个名字拼起来的、或「赵磊·走」这种带后缀的
    const names = e => String((e.event() && e.event().name) || "").split("/").map(s => s.trim());
    const all = $gameMap.events().filter(e => e && e.event() && !e._erased);
    const tiers = [
      all.filter(e => e.event().name === who),
      all.filter(e => names(e).includes(who)),
      all.filter(e => names(e).some(n => n.split("·")[0] === who)),
    ];
    // 先在每一档里找看得见的（这一段有行走图的那个），都没有再退回看不见的
    for (const t of tiers) { const v = t.find(e => e.characterName() && e.page()); if (v) return v; }
    for (const t of tiers) if (t.length) return t[0];
    return null;
  }
  const charRef = ch => (ch === $gamePlayer ? { p: 1 } : ch ? { e: ch.eventId() } : null);
  const charOf = ref => (!ref ? null : ref.p ? $gamePlayer : $gameMap.event(ref.e));

  // ---------- 飘字 ----------
  const floats = () => ($gameTemp._rsFloats = $gameTemp._rsFloats || []);
  let serial = 0;
  // 并行事件（路人闲聊）里的飘字：剧情在演、对话框开着的时候不飘，不抢戏
  function ambientBusy(interp) {
    const id = interp && interp._eventId;
    const ev = id > 0 && $gameMap.event(id);
    if (!ev || ev._trigger !== 4) return false;
    return $gameMap.isEventRunning() || $gameMessage.isBusy();
  }
  function addFloat(interp, who, text, speech) {
    text = String(text || "");
    if (!text || ambientBusy(interp)) return;
    const isCharObj = who && typeof who === "object" && (who === $gamePlayer || typeof who.eventId === "function");
    const screen = !isCharObj && (String(who || "").trim() === "画面" || who === null);
    const ch = isCharObj ? who : (screen ? null : findCharacter(interp, who));
    if (!screen && !ch) return;
    const len = [...text].length;
    const life = Math.min(480, 170 + len * 7);
    const list = floats();
    // 同一个人头上已经有字：旧的往上让一行（像念头一个一个冒出来，把前面的顶上去），新的左右稍微错开一点
    const same = list.filter(f => (screen ? f.screen : !f.screen && JSON.stringify(f.ref) === JSON.stringify(charRef(ch))));
    for (const o of same) o.lift = (o.lift || 0) + (screen ? 40 : 32);
    const dx = same.length ? Math.round((Math.random() * 2 - 1) * 26) : 0;
    const f = { id: ++serial, text, t: 0, life, dx, screen, speech, ref: charRef(ch), big: screen, lift: 0, shown: 0 };
    if (screen) {
      f.x = Math.round(Graphics.width * (0.22 + Math.random() * 0.56));
      f.y = Math.round(Graphics.height * (0.34 + Math.random() * 0.36));
    }
    list.push(f);
  }
  window.RpgStudioStageFloat = (who, text, speech = false) => addFloat(null, who, text, speech);

  function Sprite_RsFloat() { this.initialize(...arguments); }
  Sprite_RsFloat.prototype = Object.create(Sprite.prototype);
  Sprite_RsFloat.prototype.constructor = Sprite_RsFloat;
  Sprite_RsFloat.prototype.initialize = function(f) {
    Sprite.prototype.initialize.call(this);
    this._f = f;
    const size = f.big ? 26 : 21;
    const face = MZ ? $gameSystem.mainFontFace() : "GameFont";
    const probe = new Bitmap(1, 1);
    probe.fontFace = face; probe.fontSize = size;
    const lines = [""];
    if (f.speech) {
      for (const letter of f.text) {
        const i = lines.length - 1;
        if (lines[i] && probe.measureTextWidth(lines[i] + letter) > 260) lines.push(letter);
        else lines[i] += letter;
      }
    } else lines[0] = f.text;
    const w = Math.ceil(Math.max(...lines.map(line => probe.measureTextWidth(line)))) + 20, h = lines.length * (size + 5) + 14;
    this.bitmap = new Bitmap(w, h);
    this.bitmap.fontFace = face;
    this.bitmap.fontSize = size;
    this.bitmap.outlineColor = "rgba(0, 0, 0, 0.8)";
    this.bitmap.outlineWidth = f.speech ? 0 : 5;
    this.bitmap.textColor = "#f4f4f4";
    if (f.speech) {
      this.bitmap.fillRect(0, 0, w, h - 5, "rgba(239, 232, 204, 0.95)");
      this.bitmap.fillRect(1, 1, w - 2, h - 7, "rgba(24, 25, 30, 0.94)");
      for (let i = 0; i < 5; i++) this.bitmap.fillRect(Math.floor(w / 2) - 5 + i, h - 5 + i, 10 - 2 * i, 1, "rgba(239, 232, 204, 0.95)");
    }
    lines.forEach((line, i) => this.bitmap.drawText(line, 0, 3 + i * (size + 5), w, size + 6, "center"));
    this.anchor.x = 0.5;
    this.anchor.y = 1;
    this.opacity = 0;
    this.update();
  };
  Sprite_RsFloat.prototype.update = function() {
    Sprite.prototype.update.call(this);
    const f = this._f;
    let bx, by;
    if (f.still && f.screen) { this.visible = true; this.x = f.x; this.y = f.y; this.opacity = 255; return; }
    if (f.screen) { bx = f.x; by = f.y; }
    else {
      const ch = charOf(f.ref);
      if (!ch) { this.visible = false; return; }
      // 事件标识：挂在头顶不动、不淡出（飘字会往上飘，标识要一直在）
      if (f.still) {
        this.visible = true;
        this.x = Math.round(ch.screenX());
        this.y = Math.max(30, Math.round(ch.screenY() - 58));
        this.opacity = 255;
        return;
      }
      bx = ch.screenX(); by = ch.screenY() - 54;
    }
    const k = f.t / f.life;
    if (f.speech) {
      this.x = Math.round(bx);
      this.y = Math.round(Math.max(this.bitmap.height, by - 4));
      this.opacity = Math.min(255, (1 - k) * 1020, 70 + f.t * 40);
      return;
    }
    // 被顶上去的那一段慢慢挪过去，不跳
    f.shown = (f.shown || 0) + ((f.lift || 0) - (f.shown || 0)) * 0.18;
    // 人在画面最上面（比如躺在靠墙的床上）：往上飘会出画面，改成从脚下往下排
    if (f.down == null) f.down = !f.screen && by < 150;
    this.x = Math.round(bx + f.dx + Math.sin(f.t / 28 + f.id) * 3);
    this.y = f.down ? Math.round(by + 100 + k * 30 + f.shown) : Math.round(by - k * (f.screen ? 24 : 30) - f.shown);
    const fadeIn = Math.min(1, f.t / 24), fadeOut = Math.min(1, (f.life - f.t) / 50);
    this.opacity = Math.round(255 * Math.max(0, Math.min(fadeIn, fadeOut)));
    const half = this.bitmap ? this.bitmap.width / 2 : 0;
    this.x = Math.max(half, Math.min(Graphics.width - half, this.x));
  };

  // 事件标识的气泡：自己播 Balloon.png，挂在人物头顶，位置由我定（不受引擎图层影响）
  function Sprite_RsMark(f) { this.initialize(...arguments); }
  Sprite_RsMark.prototype = Object.create(Sprite.prototype);
  Sprite_RsMark.prototype.constructor = Sprite_RsMark;
  Sprite_RsMark.prototype.initialize = function(f) {
    Sprite.prototype.initialize.call(this);
    this._f = f;
    this.bitmap = ImageManager.loadSystem("Balloon");
    this.anchor.x = 0.5;
    this.anchor.y = 1;
    this.visible = false;
  };
  Sprite_RsMark.prototype.update = function() {
    Sprite.prototype.update.call(this);
    const f = this._f;
    const ch = charOf(f.ref);
    if (!ch || !this.bitmap || !this.bitmap.isReady()) { this.visible = false; return; }
    this.x = Math.round(ch.screenX());
    this.y = Math.max(56, Math.round(ch.screenY() - 36));
    // 150 帧一轮：前 48 帧把气泡播完（8 格 × 6 帧），其余时间藏着
    const t = (f.t || 0) % 150;
    if (t < 48) {
      this.visible = true;
      this.setFrame(Math.min(7, Math.floor(t / 6)) * 48, (f.balloon - 1) * 48, 48, 48);
    } else {
      this.visible = false;
    }
  };

  function FloatLayer() { this.initialize(...arguments); }
  FloatLayer.prototype = Object.create(Sprite.prototype);
  FloatLayer.prototype.constructor = FloatLayer;
  FloatLayer.prototype.initialize = function() { Sprite.prototype.initialize.call(this); this._map = new Map(); };
  FloatLayer.prototype.update = function() {
    const list = floats();
    const live = new Set(list.map(f => f.id));
    const drop = sp => {
      this.removeChild(sp);
      // 问号用的是系统 Balloon.png，不能销毁，不然这一张图废了，要切地图才重新载入
      if (sp._kind !== "b" && sp.bitmap && sp.bitmap.destroy) sp.bitmap.destroy();
    };
    for (const [id, sp] of this._map) if (!live.has(id)) { drop(sp); this._map.delete(id); }
    for (const f of list) {
      const kind = f.balloon ? "b" : "t";
      const prev = this._map.get(f.id);
      // 换页时换了新的记录，旧精灵还指着旧记录，气泡就冻住了
      if (prev && (prev._f !== f || prev._kind !== kind || prev._sig !== f.sig)) { drop(prev); this._map.delete(f.id); }
      if (!this._map.has(f.id)) {
        const sp = f.balloon ? new Sprite_RsMark(f) : new Sprite_RsFloat(f);
        sp._kind = kind;
        sp._sig = f.sig;
        this._map.set(f.id, sp);
        this.addChild(sp);
      }
    }
    Sprite.prototype.update.call(this);
  };

  // 字在人物和天气上面、图片（CG、立绘）下面；色调不染它
  const _createPictures = Spriteset_Base.prototype.createPictures;
  Spriteset_Base.prototype.createPictures = function() {
    if (this instanceof Spriteset_Map) { this._rsFloatLayer = new FloatLayer(); this.addChild(this._rsFloatLayer); }
    _createPictures.call(this);
  };
  // ---------- 事件标识：页最前面写了 <RpgStudioMark> ♥ 的，这一页生效时头顶一直有标记 ----------
  //   气泡符号（！ ？ ♪ ♥ 怒 汗 乱 … 灯 Zzz）→ 隔 2.5 秒冒一次；其它文字（ev、序章…）→ 常驻小字
  const markOf = list => {
    for (let i = 0; i < (list || []).length; i++) {
      const c = list[i];
      if (c && c.code === 108 && String((c.parameters || [])[0] || "").indexOf(EV_MARK) === 0) return String(c.parameters[0]).slice(EV_MARK.length).trim();
    }
    return "";
  };
  const markOfEvent = ev => {
    const page = ev.page && ev.page();
    return markOf(page && page.list);
  };
  let markLogged = "";
  const RS_DEBUG = typeof location !== "undefined" && /[?&]rsdebug=1/.test(location.search);
  const debugText = text => {
    const list = floats();
    let f = null;
    for (const x of list) if (x.id === -9999) { f = x; break; }
    if (f && f.text === text) return;
    if (f) list.splice(list.indexOf(f), 1);
    list.push({ id: -9999, text, t: 0, life: Infinity, dx: 0, screen: true, x: Math.round(Graphics.width / 2), y: 46, lift: 0, shown: 0, still: true });
  };
  function tickMarks() {
    const alive = new Set();
    const found = [];
    for (const ev of $gameMap.events()) {
      if (!ev || ev._erased || !ev.page) continue;
      const m = markOfEvent(ev);
      if (!m) continue;
      const key = ev.eventId();
      alive.add(key);
      found.push(key + "=" + m + "(第" + (ev._pageIndex + 1) + "页)");
      // 自己画：气泡符号用 Balloon.png 的贴图逐帧播，别的一律当小字。
      // 不用原生的 requestBalloon —— 它挂在 tilemap 上，会被有图像的事件自己挡住。
      const bid = BALLOONS[m] || 0;
      const list = floats();
      let f = null;
      for (const x of list) if (x.id === -key) { f = x; break; }
      const sig = bid ? "balloon" + bid : "text" + m;
      const pi = ev._pageIndex;
      if (!f) {
        f = { id: -key, sig, page: pi, t: 0, life: Infinity, dx: 0, screen: false, ref: { e: key }, lift: 0, shown: 0 };
        if (bid) f.balloon = bid; else { f.text = m; f.still = true; f.big = true; }
        list.push(f);
      } else if (f.sig !== sig || f.page !== pi) {
        // 就地改，不换对象。画面上的气泡拿着这个对象，换掉就还指着旧的，问号不再冒
        f.sig = sig;
        f.page = pi;
        f.t = 0;
        if (bid) { f.balloon = bid; delete f.text; delete f.still; delete f.big; }
        else { delete f.balloon; f.text = m; f.still = true; f.big = true; }
      }
    }
    const list = floats();
    for (let i = list.length - 1; i >= 0; i--) {
      const f = list[i];
      if (f.id >= 0 || !(f.still || f.balloon)) continue;
      if (!alive.has(-f.id)) list.splice(i, 1);
    }


    if (RS_DEBUG) {
      const ev21 = $gameMap.event(21);
      const p21 = ev21 ? (ev21._pageIndex + 1) : "?";
      const v39 = $gameVariables ? $gameVariables.value(39) : "?";
      debugText("EV021 第" + p21 + "页｜变量39=" + v39 + "｜扫到：" + (found.length ? found.join("；") : "无"));
    }
    // 换地图后打一行日志，方便排查「标识到底扫到没有」
    const tag = $gameMap.mapId() + ":" + found.join(",");
    if (tag !== markLogged) {
      markLogged = tag;
      console.log(NAME + "：地图 " + $gameMap.mapId() + " 的标识 " + (found.length ? found.join("；") : "（这一页没有）"));
    }
  }
  const _mapUpdate = Scene_Map.prototype.update;
  Scene_Map.prototype.update = function() {
    _mapUpdate.call(this);
    try { tickMarks(); } catch (e) { console.error(NAME + "：事件标识出错", e); }
    const list = floats();
    if (!list.length) return;
    for (const f of list) if (f.life !== Infinity || f.balloon) f.t++;
    $gameTemp._rsFloats = list.filter(f => f.life === Infinity || f.t < f.life);
  };

  // ---------- 气泡画在角色之上 ----------
  //   MZ 的 _effectsContainer 就是 tilemap 本身，角色精灵压在它上面：
  //   有图像的事件（比如门）会把自己的气泡整个挡住。这里给气泡单开一层，加在角色后面。
  function balloonLayer(spriteset) {
    if (!spriteset._rsBalloonLayer) {
      const layer = new Sprite();
      if (spriteset._baseSprite) spriteset._baseSprite.addChild(layer); else spriteset.addChild(layer);
      spriteset._rsBalloonLayer = layer;
    }
    return spriteset._rsBalloonLayer;
  }
  const _createBalloon = Spriteset_Map.prototype.createBalloon;
  Spriteset_Map.prototype.createBalloon = function(request) {
    const targetSprite = this.findTargetSprite(request.target);
    if (!targetSprite) return;
    const sprite = new Sprite_Balloon();
    sprite.targetObject = request.target;
    sprite.setup(targetSprite, request.balloonId);
    balloonLayer(this).addChild(sprite);
    (this._balloonSprites = this._balloonSprites || []).push(sprite);
  };
  const _removeBalloon = Spriteset_Map.prototype.removeBalloon;
  Spriteset_Map.prototype.removeBalloon = function(sprite) {
    if (this._balloonSprites) this._balloonSprites.remove(sprite);
    if (sprite.parent) sprite.parent.removeChild(sprite);
    if (sprite.targetObject && sprite.targetObject.endBalloon) sprite.targetObject.endBalloon();
  };

  // ---------- 动作 ----------
  function buildRoute(steps) {
    const list = [];
    const push = (code, parameters) => list.push({ code, indent: null, parameters: parameters || [] });
    for (const s of String(steps || "").split(/\\s+/).filter(Boolean)) {
      let m;
      if ((m = /^(上|下|左|右|前进|后退)(\\d{1,2})?$/.exec(s))) { for (let i = 0; i < (Number(m[2]) || 1); i++) push(CODES[m[1]]); }
      else if ((m = /^等(\\d+(?:\\.\\d+)?)秒?$/.exec(s))) push(15, [Math.max(1, Math.round(Number(m[1]) * 60))]);
      else if ((m = /^速度([1-6])$/.exec(s))) push(29, [Number(m[1])]);
      else if (s === "慢") push(29, [2]);
      else if (s === "快") push(29, [5]);
      else if (s === "跳") push(14, [0, 0]);
      else if (DIAGONALS[s]) push(45, ["RpgStudioStage.faceDiagonal(this, " + DIAGONALS[s] + ")"]);
      else if (BALLOONS[s]) push(45, ["RpgStudioStage.balloon(this, " + BALLOONS[s] + ")"]);
      else if (CODES[s]) push(CODES[s]);
    }
    list.push({ code: 0, parameters: [] });
    return { list, repeat: false, skippable: true, wait: false };
  }
  const _setDirection = Game_CharacterBase.prototype.setDirection;
  Game_CharacterBase.prototype.setDirection = function(direction) {
    this._rsDiagonal = 0;
    _setDirection.call(this, direction);
  };
  window.RpgStudioStage = {
    balloon(ch, id) { if (MZ) $gameTemp.requestBalloon(ch, id); else ch.requestBalloon(id); },
    faceDiagonal(ch, direction) {
      if (ch.isDirectionFixed()) return;
      const horizontal = direction === 1 || direction === 7 ? 4 : 6;
      const vertical = direction === 1 || direction === 3 ? 2 : 8;
      ch.setDirection(ch.direction() === horizontal ? horizontal : vertical);
      ch._rsDiagonal = direction;
    },
  };
  function act(interp, who, steps, wait) {
    const ch = findCharacter(interp, who);
    if (!ch) return;
    $gameMap.refreshIfNeeded && $gameMap.refreshIfNeeded();
    ch.forceMoveRoute(buildRoute(steps));
    // 等他做完：MZ 认 _characterId（-1 = 主角，其他 = 事件编号），MV 认 _character；两个都设上
    if (wait) { interp._character = ch; interp._characterId = ch === $gamePlayer ? -1 : ch.eventId(); interp.setWaitMode("route"); }
  }

  // ---------- 场景独立：场景里传送过、扮演过别人，播完回到进场景前的样子 ----------
  //   进场景时记下主角在哪、什么样子（_rsSnap）；场景里传送 / 扮演就记一笔（_rsDirty）；
  //   场景结束（解释器 terminate）时有记过的就恢复。存在解释器上，存档读档也跟着走。
  const isSceneList = list => !!list && list.slice(0, 3).some(c => c && c.code === 108 && String(c.parameters[0] || "").startsWith(SCENE_MARK));
  function snapshot() {
    const p = $gamePlayer;
    return { map: $gameMap.mapId(), x: p.x, y: p.y, d: p.direction(), diagonal: p._rsDiagonal || 0, as: p._rsAs || null, followers: p.followers().isVisible(),
      transparent: p.isTransparent(), speed: p.moveSpeed(), through: !!p._through };
  }
  let popupWindow = null;
  function showPopup(interp, args) {
    if (popupWindow) return;
    const dialog = document.createElement("dialog");
    dialog.setAttribute("aria-label", args.prompt);
    dialog.style.cssText = "position:fixed;z-index:10000;max-width:min(90vw,420px);width:100%;color:#eef3ff;background:#192230;border:1px solid #607897;border-radius:10px;padding:20px;box-sizing:border-box";
    const form = document.createElement("form");
    const label = document.createElement("label");
    const input = document.createElement("input");
    input.type = "text";
    input.maxLength = 120;
    input.value = args.fallback || "";
    input.style.cssText = "display:block;width:100%;box-sizing:border-box;margin:12px 0;padding:10px;font:inherit";
    label.textContent = args.prompt;
    label.append(input);
    const confirm = document.createElement("button");
    confirm.type = "submit";
    confirm.textContent = "确定";
    form.append(label, confirm);
    const finish = value => {
      if (popupWindow?.dialog !== dialog) return;
      delete interp._rsPopupPending;
      if (value !== null) {
        const values = interp._rsPopupValues || (interp._rsPopupValues = {});
        values["@" + args.key] = value.trim();
      }
      popupWindow = null;
      dialog.close();
      dialog.remove();
      Input.clear();
      TouchInput.clear();
    };
    if (args.fallback) {
      const useDefault = document.createElement("button");
      useDefault.type = "button";
      useDefault.textContent = "使用默认";
      useDefault.style.marginLeft = "8px";
      useDefault.onclick = () => finish(args.fallback);
      form.append(useDefault);
    }
    let composing = false;
    input.addEventListener("compositionstart", () => { composing = true; });
    input.addEventListener("compositionend", () => { composing = false; });
    dialog.oncancel = e => e.preventDefault();
    for (const event of ["keydown", "keyup", "mousedown", "mouseup", "touchstart", "touchend", "touchmove", "wheel"]) {
      dialog.addEventListener(event, e => e.stopPropagation());
    }
    form.onsubmit = e => { e.preventDefault(); if (!composing) finish(input.value); };
    dialog.append(form);
    document.body.append(dialog);
    popupWindow = { dialog, scene: SceneManager._scene, finish };
    Input.clear();
    TouchInput.clear();
    dialog.showModal();
    input.focus();
    input.select();
    interp._rsPopupPending = args;
    interp.setWaitMode("rpgStudioPopup");
  }
  Game_Interpreter.prototype.rpgStudioPopupValue = function(key) {
    return this._rsPopupValues?.["@" + key] ?? "";
  };
  const _terminatePopupScene = Scene_Base.prototype.terminate;
  Scene_Base.prototype.terminate = function() {
    if (popupWindow?.scene === this) popupWindow.finish(null);
    return _terminatePopupScene.call(this);
  };
  const _setup = Game_Interpreter.prototype.setup;
  Game_Interpreter.prototype.setup = function(list, eventId) {
    this._rsPopupValues = null;
    this._rsPopupPending = null;
    _setup.call(this, list, eventId);
    this._rsScene = isSceneList(list);
    this._rsSnap = this._rsScene && $gamePlayer ? snapshot() : null;
    this._rsDirty = false;
    this._rsThen = "";
  };
  const touch = interp => { if (interp._rsScene) interp._rsDirty = true; };
  // 样子：{ as: { name, sheet, index } 或 null（= 主角自己），followers: 队友跟不跟着 }
  function lookOf(interp, a) {
    const who = String(a.who || "").trim();
    const leader = $gameParty.leader();
    if (!who || who === "主角" || who === "玩家" || (leader && leader.name() === who)) return { as: null, followers: interp._rsSnap ? interp._rsSnap.followers : true };
    let sheet = String(a.sheet || ""), index = Number(a.index) || 0;
    if (!sheet) {
      const d = $dataActors.find(x => x && x.name === who);
      const actor = d && $gameActors.actor(d.id);
      if (actor) { sheet = actor.characterName(); index = actor.characterIndex(); }
    }
    if (!sheet) { console.warn(NAME + "：不知道「" + who + "」用哪张行走图（数据库里没有叫这个名字的角色）"); return null; }
    return { as: { name: who, sheet, index }, followers: false };
  }
  function setLook(L) {
    const p = $gamePlayer;
    p._rsAs = L.as;
    if (L.followers) p.showFollowers(); else p.hideFollowers();
    p.refresh();
  }
  // 后面紧跟着传送：等传送过去再换样子（不然换装会在原地图上闪一下）
  function nextIsTransfer(interp) {
    const list = interp._list || [];
    let k = interp._index + 1;
    while (list[k] && list[k].code === 657) k++;
    const c = list[k];
    if (!c) return false;
    if (c.code === 201) return true;
    if (c.code === 357) return c.parameters[0] === NAME && c.parameters[1] === "transfer";
    if (c.code === 356) return String(c.parameters[0] || "").startsWith(NAME + " transfer");
    return false;
  }
  function actAs(interp, a) {
    touch(interp);
    const L = lookOf(interp, a);
    if (!L) return;
    if (nextIsTransfer(interp)) $gamePlayer._rsAsNext = L; else setLook(L);
  }
  function sceneTransfer(interp, a) {
    if ($gameParty.inBattle()) return;
    touch(interp);
    if (String(a.who || "").trim()) { const L = lookOf(interp, a); if (L) $gamePlayer._rsAsNext = L; }
    $gamePlayer.reserveTransfer(Number(a.map) || $gameMap.mapId(), Number(a.x) || 0, Number(a.y) || 0, Number(a.dir) || 0, 0);
    interp.setWaitMode("transfer");
    interp._rsThen = String(a.steps || "").trim();
  }
  function restore(s) {
    const p = $gamePlayer;
    const L = { as: s.as, followers: s.followers, diagonal: s.diagonal || 0 };
    p.setTransparent(s.transparent); p.setMoveSpeed(s.speed); p.setThrough(s.through);
    if ($gameMap.mapId() !== s.map || p.x !== s.x || p.y !== s.y) { p._rsAsNext = L; p.reserveTransfer(s.map, s.x, s.y, s.d, 0); }
    else { setLook(L); p.setDirection(s.d); p._rsDiagonal = L.diagonal; p.center(p.x, p.y); }
  }
  // 场景里的「场所移动」也算场景里的事
  const _command201 = Game_Interpreter.prototype.command201;
  Game_Interpreter.prototype.command201 = function() {
    if (!$gameParty.inBattle()) touch(this);
    return _command201.apply(this, arguments);
  };

  const VOICE_PREFIX = ${JSON.stringify(VOICE_PREFIX)};
  const validName = ${validName.toString()};
  const voiceBefore = ${voiceBefore.toString()};
  const command101 = Game_Interpreter.prototype.command101;
  Game_Interpreter.prototype.command101 = function() {
    if (!$gameMessage.isBusy()) $gameMessage._rsVoice = voiceBefore(this._list, this._index);
    return command101.apply(this, arguments);
  };
  const clearMessage = Game_Message.prototype.clear;
  Game_Message.prototype.clear = function() {
    clearMessage.call(this);
    this._rsVoice = "";
  };
  // 录音独立走 SE 音量，翻页时只停止这一条录音。
  let voiceBuffer;
  function stopVoice() {
    if (!voiceBuffer) return;
    if (voiceBuffer.destroy) voiceBuffer.destroy();
    else voiceBuffer.stop();
    voiceBuffer = null;
  }
  const startMessage = Window_Message.prototype.startMessage;
  Window_Message.prototype.startMessage = function() {
    stopVoice();
    startMessage.call(this);
    const name = $gameMessage._rsVoice;
    if (!name) return;
    voiceBuffer = AudioManager.createBuffer(MZ ? "se/" : "se", name);
    AudioManager.updateSeParameters(voiceBuffer, { name, volume: 90, pitch: 100, pan: 0 });
    voiceBuffer.play(false);
  };
  const terminateMessage = Window_Message.prototype.terminateMessage;
  Window_Message.prototype.terminateMessage = function() {
    stopVoice();
    terminateMessage.call(this);
  };
  const stopAllAudio = AudioManager.stopAll;
  AudioManager.stopAll = function() {
    stopVoice();
    stopAllAudio.call(this);
  };

  function sceneBgm(interp, name, ending) {
    const stack = interp._rsBgm || (interp._rsBgm = []);
    if (!ending) {
      if (!validName(name)) return;
      stack.push({ name, previous: AudioManager.saveBgm() });
      AudioManager.playBgm({ name, volume: 90, pitch: 100, pan: 0 });
      return;
    }
    const cue = stack[stack.length - 1];
    if (!cue || (name && cue.name !== name)) return;
    stack.pop();
    // 换地图等原生流程已经播放了另一首时，让那首继续播放。
    if (AudioManager.saveBgm().name !== cue.name) return;
    if (cue.previous.name) AudioManager.replayBgm(cue.previous);
    else AudioManager.stopBgm();
  }
  let _rsRefreshing = 0;
  const _mapRefresh = Game_Map.prototype.refresh;
  Game_Map.prototype.refresh = function() {
    _rsRefreshing++;
    try { _mapRefresh.call(this); }
    finally { _rsRefreshing--; }
  };
  function applyNewEvents() {
    // 刷新过程里，条件插件会把一段公共事件跑完。那段结束时再刷新，会从这里再进一次刷新，堆栈就爆了
    if (_rsRefreshing || !$gameMap || ($gameParty && $gameParty.inBattle())) return;
    // 这一页播完：立刻按新的开关变量重算每一页，不等下一次进地图
    $gameMap.requestRefresh();
    if ($gameMap.refreshIfNeeded) $gameMap.refreshIfNeeded();
    try { tickMarks(); } catch (e) { console.error(NAME + "：刷新事件标识出错", e); }
  }
  const _terminate = Game_Interpreter.prototype.terminate;
  Game_Interpreter.prototype.terminate = function() {
    const s = this._rsDirty && this._rsSnap;
    const eventId = this._eventId;
    const depth = this._depth || 0;
    this._rsDirty = false;
    while (this._rsBgm && this._rsBgm.length) sceneBgm(this, "", true);
    _terminate.call(this);
    if (s) restore(s);
    // 只在玩家刚看完的那段结束时刷新。并行事件每帧都会结束，跟着刷会把条件判断再跑一遍
    if (depth === 0 && eventId > 0 && $gameMap && this === $gameMap._interpreter) applyNewEvents();
  };
  // 场景播完要传送回去：调用它的那一层等传送完再往下走
  const _updateChild = Game_Interpreter.prototype.updateChild;
  Game_Interpreter.prototype.updateChild = function() {
    const had = !!this._childInterpreter;
    const r = _updateChild.call(this);
    if (had && !this._childInterpreter && $gamePlayer.isTransferring()) { this.setWaitMode("transfer"); return true; }
    return r;
  };
  // 传送带的「到了以后」：传送完再动
  const _updateWaitMode = Game_Interpreter.prototype.updateWaitMode;
  Game_Interpreter.prototype.updateWaitMode = function() {
    if (this._waitMode === "rpgStudioPopup" && this._rsPopupPending) {
      if (!popupWindow) showPopup(this, this._rsPopupPending);
      return true;
    }
    if (_updateWaitMode.call(this)) return true;
    if (this._rsThen) { const steps = this._rsThen; this._rsThen = ""; act(this, "主角", steps, true); return this._waitMode === "route"; }
    return false;
  };
  // 扮演：主角的行走图换成那个人的（refresh 会按带队角色重设，所以在它后面再套一次）
  const _playerRefresh = Game_Player.prototype.refresh;
  Game_Player.prototype.refresh = function() {
    _playerRefresh.call(this);
    if (this._rsAs) this.setImage(this._rsAs.sheet, this._rsAs.index);
  };
  const _setupNewGame = DataManager.setupNewGame;
  DataManager.setupNewGame = function() {
    _setupNewGame.call(this);
    $gameTemp._rsOpeningPending = !!$dataSystem.rpgStudioOpening;
  };
  // 换地图：清掉飘字；要等传送过去才换的样子在这时候换上（performTransfer 里会 refresh）
  const _performTransfer = Game_Player.prototype.performTransfer;
  Game_Player.prototype.performTransfer = function() {
    let L = null;
    if (this.isTransferring()) {
      if ($gameTemp?._rsOpeningPending && this.newMapId() !== $dataSystem.startMapId) $gameTemp._rsOpeningPending = false;
      if ($gameTemp) $gameTemp._rsFloats = [];
      L = this._rsAsNext;
      if (L) { this._rsAsNext = null; this._rsAs = L.as; if (L.followers) this.showFollowers(); else this.hideFollowers(); }
    }
    _performTransfer.call(this);
    if (L && L.diagonal != null) this._rsDiagonal = L.diagonal;
  };

  // ---------- 选项条件（没装 WD_ConditionalChoice 时）----------
  //   <<[条件]>> 条件成立时锁住（灰的、选不了）；(([条件])) 条件成立时不显示
  if (!hasPlugin("WD_ConditionalChoice")) {
    const DIS = /<<\\[(.*?)\\]>>/, HID = /\\(\\(\\[(.*?)\\]\\)\\)/, ANY = /<<\\[(.*?)\\]>>|\\(\\(\\[(.*?)\\]\\)\\)/g, HAS = /<<\\[.*?\\]>>|\\(\\(\\[.*?\\]\\)\\)/;
    const TOK = /[sviwap]\\[\\d+\\]|g|===|==|<=|>=|!==|!=|=|<|>|[-+]?\\d+/g;
    const OPS = ["===", "==", "=", "!==", "!=", "<=", ">=", "<", ">"];
    const count = (k, id) => {
      const item = (k === "i" ? $dataItems : k === "w" ? $dataWeapons : $dataArmors)[id];
      if (!item) return 0;
      let n = $gameParty.numItems(item);
      if (k !== "i") for (const actor of $gameParty.members()) for (const e of actor.equips()) if (e === item) n++;
      return n;
    };
    const value = v => {
      let m;
      if (v === "g") return $gameParty.gold();
      if ((m = /^([sviwap])\\[(\\d+)\\]$/.exec(v))) {
        const k = m[1], id = Number(m[2]);
        if (k === "s") return $gameSwitches.value(id) ? 1 : 0;
        if (k === "v") return Number($gameVariables.value(id)) || 0;
        if (k === "p") return $gameParty._actors.includes(id) ? 1 : 0;
        return count(k, id);
      }
      return Number(v) || 0;
    };
    const term = t => {
      const s = String(t).replace(/\\s+/g, "");
      const toks = s.match(TOK) || [];
      let rest = s;
      for (const k of toks) rest = rest.replace(k, "");
      if (rest !== "" && rest !== "!") return null;
      let r;
      if (toks.length === 1 && !OPS.includes(toks[0])) r = value(toks[0]) > 0;
      else if (toks.length === 3 && OPS.includes(toks[1]) && !OPS.includes(toks[0]) && !OPS.includes(toks[2])) {
        const a = value(toks[0]), b = value(toks[2]), op = toks[1];
        r = op === "<" ? a < b : op === "<=" ? a <= b : op === ">" ? a > b : op === ">=" ? a >= b : op[0] === "!" ? a !== b : a === b;
      } else return null;
      return rest === "!" ? !r : r;
    };
    const test = cond => {
      const s = String(cond || "").replace(/\\s+/g, "");
      const or = s.includes(";") && !s.includes(",");
      const rs = s.split(/[;,]/).filter(Boolean).map(term).filter(r => r !== null);   // 看不懂的跳过
      if (!rs.length) return false;
      return or ? rs.some(Boolean) : rs.every(Boolean);
    };
    window.RpgStudioStage.choiceTest = test;
    const _setupChoices = Game_Interpreter.prototype.setupChoices;
    Game_Interpreter.prototype.setupChoices = function(params) {
      const all = params[0] || [];
      if (!all.some(t => HAS.test(String(t)))) return _setupChoices.call(this, params);
      const map = [], texts = [], locked = [];
      all.forEach((t, i) => {
        t = String(t);
        const h = HID.exec(t), d = DIS.exec(t);
        if (h && test(h[1])) return;
        map.push(i); texts.push(t.replace(ANY, "")); locked.push(!!(d && test(d[1])));
      });
      const indent = this._indent;
      if (!texts.length) { this._branch[indent] = -1; return; }   // 全都不显示：当成什么都没选
      let cancel = params[1] >= all.length ? -2 : params[1];
      if (cancel >= 0) { const k = map.indexOf(cancel); cancel = k >= 0 && !locked[k] ? k : -1; }
      const def = params.length > 2 ? params[2] : 0;
      $gameMessage.setChoices(texts, def >= 0 ? map.indexOf(def) : -1, cancel);
      $gameMessage.setChoiceBackground(params.length > 4 ? params[4] : 0);
      $gameMessage.setChoicePositionType(params.length > 3 ? params[3] : 2);
      $gameMessage._rsLocked = locked;
      $gameMessage.setChoiceCallback(n => { this._branch[indent] = n >= 0 ? map[n] : n; });
    };
    const _clear = Game_Message.prototype.clear;
    Game_Message.prototype.clear = function() { _clear.call(this); this._rsLocked = null; };
    const _makeCommandList = Window_ChoiceList.prototype.makeCommandList;
    Window_ChoiceList.prototype.makeCommandList = function() {
      _makeCommandList.call(this);
      const lk = $gameMessage._rsLocked;
      if (lk) this._list.forEach((c, i) => { if (lk[typeof c.ext === "number" ? c.ext : i]) c.enabled = false; });
    };
    const _drawItem = Window_ChoiceList.prototype.drawItem;
    Window_ChoiceList.prototype.drawItem = function(index) {
      const off = !this.isCommandEnabled(index);
      if (off) this.changePaintOpacity(false);
      _drawItem.call(this, index);
      if (off) this.changePaintOpacity(true);
    };
  }

  // ---------- 插件指令 ----------
  const yes = v => v === true || v === "true";
  if (typeof Tilemap !== "undefined") {
    const readMapData = Tilemap.prototype._readMapData;
    Tilemap.prototype._readMapData = function(x, y, z) {
      if (z >= 0 && z < 4 && this._mapData === $dataMap?.data &&
          ($gameMap?._rsHiddenLayers?.[$gameMap.mapId()] & (1 << z))) return 0;
      return readMapData.call(this, x, y, z);
    };
  }
  function setTileLayer(layer, show) {
    if (!Number.isInteger(layer) || layer < 1 || layer > 4 || !$gameMap || $gameParty.inBattle()) return;
    const current = $gameMap.mapId(), bit = 1 << (layer - 1);
    const masks = $gameMap._rsHiddenLayers ||= {};
    const old = masks[current] || 0;
    const next = show ? old & ~bit : old | bit;
    if (old === next) return;
    masks[current] = next;
    SceneManager._scene?._spriteset?._tilemap?.refresh();
  }
  // ---------- 人物换装：切换关联小人并同步刷新主角/队友与地图 NPC ----------
  function findActorLook(actorId, lookName) {
    const list = $dataSystem && $dataSystem.rpgStudioActorLooks && $dataSystem.rpgStudioActorLooks[String(actorId)];
    if (!Array.isArray(list)) return null;
    return list.find(x => x && x.name === lookName) || null;
  }
  function eventMatchesActor(ev, actor, data) {
    const pg = ev && ev.page && ev.page();
    if (!pg) return false;
    const im = pg.image || {};
    const name = String((actor && actor.name()) || (data && data.name) || "").trim();
    const evName = String((ev.event && ev.event() && ev.event().name) || "").trim();
    const byName = !!(name && (evName === name || evName.startsWith(name + "·") || evName.startsWith(name + "/") || evName.split("/").includes(name)));
    const defSheet = String((data && data.characterName) || ""), defIndex = Number(data && data.characterIndex) || 0;
    const byDef = !!(defSheet && im.characterName === defSheet && (Number(im.characterIndex) || 0) === defIndex);
    return byName || byDef;
  }
  function syncActorMapEvents(actorId) {
    if (!$gameMap || !$gameMap.events) return;
    const actor = $gameActors.actor(actorId), data = $dataActors && $dataActors[actorId];
    if (!actor || !data) return;
    for (const ev of $gameMap.events()) {
      if (!eventMatchesActor(ev, actor, data)) continue;
      const pg = ev.page();
      const im = (pg && pg.image) || {};
      if (actor._rsLook && actor._rsLook.sheet) ev.setImage(actor._rsLook.sheet, Number(actor._rsLook.index) || 0);
      else if (im.characterName) ev.setImage(im.characterName, Number(im.characterIndex) || 0);
    }
  }
  function applyLook(a) {
    const actorId = Number(a.actor) || ($gameParty.leader() ? $gameParty.leader().actorId() : 0);
    const actor = actorId ? $gameActors.actor(actorId) : null;
    const data = actorId && $dataActors ? $dataActors[actorId] : null;
    if (!actor || !data) return;
    const lookName = String(a.look || "").trim();
    if (!lookName || lookName === "默认") {
      actor._rsLook = null;
      actor.setCharacterImage(data.characterName || "", Number(data.characterIndex) || 0);
      actor.setFaceImage(data.faceName || "", Number(data.faceIndex) || 0);
    } else {
      const reg = findActorLook(actorId, lookName);
      const sheet = (reg && reg.characterName) || String(a.sheet || "");
      const index = reg ? (Number(reg.characterIndex) || 0) : (Number(a.index) || 0);
      const face = (reg && reg.faceName) || String(a.face || "");
      const faceIndex = reg ? (Number(reg.faceIndex) || 0) : (Number(a.faceIndex) || 0);
      if (!sheet) return;
      actor._rsLook = { name: lookName, sheet, index, face, faceIndex };
      actor.setCharacterImage(sheet, index);
      if (face) actor.setFaceImage(face, faceIndex);
    }
    $gamePlayer.refresh();
    syncActorMapEvents(actorId);
  }
  const _setupPageSettings = Game_Event.prototype.setupPageSettings;
  Game_Event.prototype.setupPageSettings = function() {
    _setupPageSettings.call(this);
    if (!$gameActors || !$dataActors) return;
    for (let i = 1; i < $dataActors.length; i++) {
      const data = $dataActors[i];
      if (!data) continue;
      const actor = $gameActors._data && $gameActors._data[i];
      if (!actor || !actor._rsLook || !actor._rsLook.sheet) continue;
      if (eventMatchesActor(this, actor, data)) {
        this.setImage(actor._rsLook.sheet, Number(actor._rsLook.index) || 0);
        break;
      }
    }
  };

  const run = (interp, cmd, a) => {
    if (cmd === "float" || cmd === "speech") addFloat(interp, a.who, a.text, cmd === "speech");
    else if (cmd === "act") act(interp, a.who, a.steps, yes(a.wait));
    else if (cmd === "as") actAs(interp, a);
    else if (cmd === "look") applyLook(a);
    else if (cmd === "transfer") sceneTransfer(interp, a);
    else if (cmd === "bgm") sceneBgm(interp, a.name, yes(a.ending));
    else if (cmd === "light" && !$gameParty.inBattle()) $gameMap.rpgStudioSetLight?.(a.target, yes(a.on));
    else if (cmd === "lightRange" && !$gameParty.inBattle()) $gameMap.rpgStudioSetLightRange?.(a.target, Number(a.radius), Number(a.angle));
    else if (cmd === "tileLayer") setTileLayer(Number(a.layer), yes(a.show));
    else if (cmd === "popup") {
      interp._rsPopupPending = a;
      interp.setWaitMode("rpgStudioPopup");
    } else if (cmd === "popupName") {
      const actor = Number(a.actor) ? $gameActors.actor(Number(a.actor)) : $gameParty.leader();
      const value = interp.rpgStudioPopupValue(a.key);
      if (actor && value) actor.setName(value);
    } else if (cmd === "openingGuard") {
      if (!$gameTemp._rsOpeningPending) interp.command115();
      $gameTemp._rsOpeningPending = false;
    }
  };
  if (MZ) for (const cmd of ${JSON.stringify(Object.keys(COMMANDS))}) PluginManager.registerCommand(NAME, cmd, function(a) { run(this, cmd, a); });
  // MV：插件指令是一行字「RpgStudio_Stage float {...}」
  const _pluginCommand = Game_Interpreter.prototype.pluginCommand;
  Game_Interpreter.prototype.pluginCommand = function(command, args) {
    if (command !== NAME) return _pluginCommand.call(this, command, args);
    let a = {};
    try { a = JSON.parse(args.slice(1).join(" ")); } catch (e) { }
    run(this, args[0], a);
  };
})();
`;

// ---------- 编辑器这边用的 ----------
const isStageCmd = c => !!c && ((c.code === 357 && (c.parameters || [])[0] === PLUGIN) || (c.code === 356 && String((c.parameters || [])[0] || '').startsWith(PLUGIN + ' ')));
// 插件指令 → { cmd, args }（MZ 357 / MV 356 两种都认）；不是就 null
function parseCmd(c) {
  if (!isStageCmd(c)) return null;
  if (c.code === 357) return { cmd: String(c.parameters[1] || ''), args: c.parameters[3] && typeof c.parameters[3] === 'object' ? c.parameters[3] : {} };
  const m = new RegExp('^' + PLUGIN + ' (\\w+) (\\{.*\\})$').exec(String(c.parameters[0] || ''));
  if (!m) return null;
  try { return { cmd: m[1], args: JSON.parse(m[2]) }; } catch { return null; }
}
// 生成插件指令：MZ 是「插件指令」+ 每个参数一行续行；MV 是一行字
function commands(cmd, args, mz) {
  const def = COMMANDS[cmd];
  if (!def) throw new Error('演出插件没有这个指令：' + cmd);
  const a = {};
  for (const [k] of def.args) a[k] = args[k] == null ? '' : String(args[k]);
  if (!mz) return [{ code: 356, indent: 0, parameters: [PLUGIN + ' ' + cmd + ' ' + JSON.stringify(a)] }];
  return [
    { code: 357, indent: 0, parameters: [PLUGIN, cmd, def.text, a] },
    ...def.args.map(([k, label]) => ({ code: 657, indent: 0, parameters: [label + ' = ' + a[k]] })),
  ];
}
const hasChoiceCond = list => (list || []).some(c => c && c.code === 102 && (c.parameters[0] || []).some(t => /<<\[.*?\]>>|\(\(\[.*?\]\)\)/.test(String(t))));
const usesStage = list => (list || []).some(isStageCmd);
const wants = list => usesStage(list) || hasChoiceCond(list) || !!marks.get(list) || (list || []).some((c, i) => c?.code === 101 && voiceBefore(list, i));

// 装上 / 更新插件；返回做了什么（'' = 本来就装好了）
function ensure(root) {
  const js = path.join(root, 'js');
  const listFile = path.join(js, 'plugins.js');
  if (!fs.existsSync(listFile)) return '';
  let did = '';
  const file = path.join(js, 'plugins', PLUGIN + '.js');
  let old = '';
  try { old = fs.readFileSync(file, 'utf8'); } catch { }
  const src = pluginSource();
  if (old !== src) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tmp = file + '.tmp-' + process.pid;
    fs.writeFileSync(tmp, src, 'utf8');
    fs.renameSync(tmp, file);
    did = old ? 'updated' : 'installed';
  }
  const list = fs.readFileSync(listFile, 'utf8');
  if (!new RegExp('["\']name["\']\\s*:\\s*["\']' + PLUGIN + '["\']').test(list)) {
    // $plugins = [ ... ]; 在最后一项后面加上（插件列表是 JS，不是 JSON：只动结尾的那个「]」）
    const at = list.lastIndexOf(']');
    if (at < 0) return did;
    const before = list.slice(0, at).replace(/\s*$/, '');
    const entry = JSON.stringify(ENTRY);
    const sep = /\[\s*$/.test(before) ? '\n' : ',\n';
    const next = before + sep + entry + '\n' + list.slice(at);
    const tmp = listFile + '.tmp-' + process.pid;
    fs.writeFileSync(tmp, next, 'utf8');
    fs.renameSync(tmp, listFile);
    did = did || 'registered';
  }
  return did;
}

module.exports = { PLUGIN, VERSION, ENTRY, PLUGIN_FILE, KEY, used, COMMANDS, STEP_CODES, BALLOON_STEPS, DIRS, DIR_TEXT, validStep, isStageCmd, parseCmd, commands, usesStage, hasChoiceCond, wants, ensure, pluginSource };
