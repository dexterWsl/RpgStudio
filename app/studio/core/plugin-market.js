'use strict';
const animated = require('./animated-portrait.js');
const customMenu = require('./custom-menu.js');
const managed = [animated, customMenu];
const installed = [require('./games'), ...managed, require('./layered-portrait.js'), require('./stage.js'), require('./map-effects.js'), require('./map-enemies.js'), require('./shop.js'), require('./directions.js'), require('./sprite-frames.js'), require('./world-time.js'), require('./quests.js'), require('./variable-rules.js'), require('./page-conditions.js'), require('./game-config.js')];
const library = [
  ['RpgStudio_Games', '游戏', '一笔画、推箱子、探索与追逐场景。', '#/games'],
  ['RpgStudio_AnimatedPortrait', '动态立绘', '在游戏画面内用画中画显示 Live2D 或视频，可框选范围、设置淡入淡出并随主角动作切换。', '#/plugins/market/RpgStudio_AnimatedPortrait'],
  ['RpgStudio_CustomMenu', '自定义界面', '拖拽设计 X 键菜单和子页，连接原生功能、动态数据与剧情写法。支持 RPG Maker MZ。', '#/plugins/market/RpgStudio_CustomMenu'],
  ['RpgStudio_LayeredPortrait', '分层立绘', '在人物页拼接部位、组合表情，制作可用于剧情和画中画的立绘。', '#/people'],
  ['RpgStudio_Stage', '剧情演出', '移动、气泡、飘字和场景演出。', '#/scenes'],
  ['RpgStudio_MapEffects', '地图效果', '光源、手绘通行格、天气与地形高低差。', ''],
  ['RpgStudio_MapEnemies', '地图敌人', '游荡、追踪与随机遇敌条件。', '#/people/enemies'],
  ['RpgStudio_Shop', '条件商店', '购买条件、代币、限购和持有量。', '#/inventory'],
  ['RpgStudio_Directions', '斜向站姿', '为四方向走路补上斜向朝向。', '#/sprites'],
  ['RpgStudio_SpriteFrames', '多帧行走图', '支持超过 3 帧的流畅行走动画（4 / 6 / 8 / 12 帧等）。', '#/sprites'],
  ['RpgStudio_WorldTime', '世界时间', '游戏时钟和人物日程。', '#/people'],
  ['RpgStudio_Quests', '任务日志', '全局任务进度和游戏内日志。', '#/quests'],
  ['RpgStudio_VariableRules', '变量规则', '按步数或时间自动累计，以及变量组。', '#/names/var'],
  ['RpgStudio_PageConditions', '事件页条件', '同时判断多个变量、开关、持有物品等出现条件。', ''],
  ['RpgStudio_GameConfig', '游戏通用配置与鼠标光标', '自定义全局默认鼠标形状、事件/物品/素材悬停光标、WASD 操控、中文折行、打字音效、阴影与存档槽位扩展。', '#/system'],
];

function cards(project) {
  const system = project.sys(), registered = project.plugins();
  return library.map(([id, name, description, href]) => {
    const extension = installed.find(item => item.ENTRY?.name === id);
    const entry = registered.find(item => item.name === id);
    const configurable = managed.includes(extension);
    return { id, name, description, href, managed: configurable, enabled: configurable ? extension.used(system) :
      (!!entry && entry.status !== false) || !!extension?.used?.(system) };
  });
}

module.exports = { cards };
