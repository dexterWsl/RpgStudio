'use strict';
const path = require('node:path');
const { need } = require('../lib/util');
const rules = require('../web/games-runtime');
const name = 'RpgStudio_Games';
const ENTRY = { name, status: true, description: 'rpgStudio 地图小游戏', parameters: {} };
const games = sys => sys?.rpgStudioGames || [];
const read = c => c?.code === 356 && /^RpgStudio_Games (\d+) (play|enter|failEnd)$/.exec(c.parameters?.[0]);
function gameOf(sys, ref) {
  const game = games(sys).find(g => g.name === ref || String(g.id) === ref);
  need(game, '找不到游戏「' + ref + '」，请先在「游戏」中保存模板');
  return game;
}
function resizedGames(sys, mapId, { width, height, dx, dy }) {
  const move = key => {
    const [x, y] = key.split(',').map(Number);
    const nx = x + dx, ny = y + dy;
    need(nx >= 0 && ny >= 0 && nx < width && ny < height, '玩法格子（' + key + '）会被裁掉，请先调整玩法范围');
    return nx + ',' + ny;
  };
  return games(sys).map(game => {
    if (game.mapId !== mapId) return game;
    return { ...game, start: move(game.start), end: move(game.end),
      cells: game.cells.map(move), plates: game.plates.map(move),
      tiles: Object.fromEntries(Object.entries(game.tiles).map(([key, value]) => [move(key), value])) };
  });
}
module.exports = { games, gameOf, read, rules, ENTRY, used: sys => games(sys).length > 0,
  resizedGames, PLUGIN_FILE: 'js/plugins/' + name + '.js', SOURCE: path.join(__dirname, '../web/games-runtime.js') };
