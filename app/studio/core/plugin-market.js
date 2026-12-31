'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { need } = require('../lib/util.js');
const { ensureRuntimePlugin } = require('./runtime-plugin.js');
const MiniHost = require('./minigame-host.js');
const MiniBlackjack = require('./minigame-blackjack.js');
const MiniDuel = require('./minigame-duel.js');

// 通用宿主是否要随工程安装/试玩/修复：任一玩法处于启用状态即可。
// （目前有 21 点与打牌两个玩法；以后加玩法时把它的 used 一并放进这里。）
MiniHost.used = system => MiniBlackjack.used(system) || MiniDuel.used(system);

// 同一份工具插件清单用于市场、试玩、补丁和修复。依赖项先于使用者。
const library = [
  [require('./map-effects.js'), '地图效果', '光源、手绘通行格、天气与地形高低差。', ''],
  [require('./variable-rules.js'), '变量规则', '按步数或时间自动累计，以及变量组。', '#/names/var'],
  [require('./games.js'), '游戏', '一笔画、推箱子、探索与追逐场景。', '#/games'],
  [require('./quests.js'), '任务日志', '全局任务进度和游戏内日志。', '#/quests'],
  [require('./world-time.js'), '世界时间', '游戏时钟和人物日程。', '#/people'],
  [require('./map-enemies.js'), '地图敌人', '游荡、追踪与随机遇敌条件。', '#/people/enemies'],
  [require('./shop.js'), '条件商店', '购买条件、代币、限购和持有量。', '#/inventory'],
  [require('./directions.js'), '斜向站姿', '为四方向走路补上斜向朝向。', '#/sprites'],
  [require('./sprite-frames.js'), '多帧行走图', '支持超过 3 帧的流畅行走动画（4 / 6 / 8 / 12 帧等）。', '#/sprites'],
  [require('./game-config.js'), '游戏通用配置与鼠标光标', '自定义全局默认鼠标形状、事件/物品/素材悬停光标、WASD 操控、中文折行、打字音效、阴影与存档槽位扩展。', '#/system'],
  [require('./stage.js'), '剧情演出', '移动、气泡、飘字和场景演出。', '#/scenes'],
  [require('./layered-portrait.js'), '分层立绘', '在人物页拼接部位、组合表情，制作可用于剧情和画中画的立绘。', '#/people'],
  [require('./animated-portrait.js'), '动态立绘', '在游戏画面内用画中画显示 Live2D 或视频，可框选范围、设置淡入淡出并随主角动作切换。', '#/plugins/market/RpgStudio_AnimatedPortrait', true],
  [require('./page-conditions.js'), '事件页条件', '同时判断多个变量、开关、持有物品等出现条件。', ''],
  [require('./custom-menu.js'), '自定义界面', '拖拽设计 X 键菜单和子页，连接原生功能、动态数据与剧情写法。支持 RPG Maker MZ。', '#/plugins/market/RpgStudio_CustomMenu', true],
  [require('./card-duel.js'), '牌局·弱点', '打牌干扰对手，在立绘上标出弱点，按 X 或点 X 击破并更换下一幕立绘。支持 RPG Maker MZ。', '#/plugins/market/RpgStudio_CardDuel', true],
  [MiniHost, '小游戏宿主', '给「#小游戏」提供通用的启动、等待、结果记录和查询接口。由小游戏玩法插件自动安装并先加载，通常无需单独配置。支持 RPG Maker MZ。', ''],
  [MiniBlackjack, '小游戏·21点', '新建「暗牌对决」可配置三阶段对手、直接试玩或导出离线网页。也可用「看穿」示例设置双方技能与弱点击破。事件中写 #小游戏 21点 方案名。支持 RPG Maker MZ。', '#/plugins/market/RpgStudio_Minigame_Blackjack', true],
  [MiniDuel, '小游戏·打牌', '打牌干扰对手，在立绘上标出弱点并击破换幕；事件里用 #小游戏 打牌 方案名 开始，用 #如果 小游戏 打牌 弱点击破/胜利/击破数 >= 2 等查询。启用时自动安装通用宿主 RpgStudio_Minigame，再加载打牌玩法脚本。支持 RPG Maker MZ。', '#/plugins/market/RpgStudio_Minigame_Duel', true],
].map(([plugin, name, description, href, managed = false]) => ({
  plugin, id: plugin.ENTRY.name, name, description, href, managed,
  // 地图规则保存在单张地图上，独立数据目录试玩需始终提供地图运行时。
  overlay: system => plugin.used ? plugin.used(system) : true,
}));

function sourceOf(plugin) {
  return plugin.pluginSource ? plugin.pluginSource() : fs.readFileSync(plugin.SOURCE, 'utf8');
}

function cards(project, overlay = false) {
  const system = project.sys(), registered = project.plugins();
  return library.map(item => {
    const { plugin, id, name, description, href, managed } = item;
    const entry = registered.find(p => p.name === id);
    const required = !!plugin.used?.(system);
    const active = !!entry && entry.status !== false;
    const temporary = overlay && item.overlay(system);
    const enabled = temporary || (managed && overlay && system[plugin.KEY] ? required : active);
    const file = path.join(project.gameRoot(), plugin.PLUGIN_FILE);
    let issue = '';
    if (!overlay && (active || required)) {
      if (!fs.existsSync(file)) issue = '缺少脚本';
      else if (!active) issue = '尚未加载';
      else if (fs.readFileSync(file, 'utf8') !== sourceOf(plugin)) issue = '版本有差异';
    }
    return { id, name, description, href, managed, enabled, temporary, issue };
  });
}

function repair(ctx, id) {
  need(!ctx.workDataDir(), '独立数据目录试玩不修改原工程');
  const item = library.find(p => p.id === id);
  need(item && cards(ctx.project).find(c => c.id === id)?.issue, '该插件无需修复，请刷新页面');
  // 玩法插件依赖宿主；修复玩法时先把宿主脚本补齐，再补玩法。
  if (item.plugin.ensureDependencies) item.plugin.ensureDependencies(ctx);
  ensureRuntimePlugin(ctx, item.plugin);
}
module.exports = { cards, library, sourceOf, repair };
