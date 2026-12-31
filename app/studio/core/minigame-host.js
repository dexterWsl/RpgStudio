'use strict';
// 小游戏通用宿主（MZ）的工具侧描述：市场卡片、自动安装、修复。
// 宿主本身不认识任何具体玩法；玩法插件启用时由 minigame-blackjack.js 先安装本宿主，再安装玩法脚本。
const path = require('node:path');
const { ensureRuntimePlugin } = require('./runtime-plugin.js');

const ENTRY = { name: 'RpgStudio_Minigame', status: true, description: 'rpgStudio 小游戏宿主', parameters: {} };
const PLUGIN_FILE = 'js/plugins/' + ENTRY.name + '.js';
const SOURCE = path.join(__dirname, '../web/minigame-host-runtime.js');

function setEnabled(ctx, enabled) {
  if (ctx.workDataDir && ctx.workDataDir()) return;
  ensureRuntimePlugin(ctx, { ENTRY: { ...ENTRY, status: !!enabled }, SOURCE });
}

module.exports = { ENTRY, SOURCE, PLUGIN_FILE, setEnabled };
