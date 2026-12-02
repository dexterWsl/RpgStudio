'use strict';
// 地图模板：用一套基础图块画出能玩的房间。图按 RPG Maker 的 B 页编号画，
// 工程里已经有同名图就不覆盖，没有才写进去。
const { canvas, encodePng } = require('../lib/png.js');

const SHEET = 'RpgStudio_Play';
const TILE = 48;
const tiles = { floor: 1, wall: 2, start: 3, goal: 4, plate: 5, box: 6 };
const roleOf = { '.': 'floor', '#': 'wall', S: 'start', G: 'goal', P: 'plate', B: 'box' };

const layouts = [
  {
    id: 'stroke',
    name: '一笔画',
    hint: '一条不回头的路，起点和终点用不同颜色标出。',
    rows: [
      '#########',
      '#S......#',
      '#######.#',
      '#G......#',
      '#########',
    ],
  },
  {
    id: 'sokoban',
    name: '推箱子',
    hint: '房间、箱子起点和压板用不同图块标出。箱子本身还是地图上的事件。',
    rows: [
      '#######',
      '#.....#',
      '#.BB..#',
      '#.PP..#',
      '#..S..#',
      '#######',
    ],
  },
];

function tileOrigin(id) {
  const sx = (Math.floor(id / 128) % 2 * 8 + id % 8) * TILE;
  const sy = Math.floor((id % 256) / 8) % 16 * TILE;
  return { x: sx, y: sy };
}

function playSheet() {
  const c = canvas(TILE * 16, TILE * 16);
  const paint = (id, fill, inset, mark) => {
    const o = tileOrigin(id);
    c.rect(o.x, o.y, TILE, TILE, fill);
    c.frame(o.x, o.y, TILE, TILE, [40, 32, 24, 180], 2);
    if (inset) c.rect(o.x + 10, o.y + 10, TILE - 20, TILE - 20, inset);
    if (mark) c.rect(o.x + 18, o.y + 18, 12, 12, mark);
  };
  paint(tiles.floor, [196, 181, 154, 255]);
  paint(tiles.wall, [92, 74, 58, 255], [70, 54, 42, 255]);
  paint(tiles.start, [125, 206, 160, 255], null, [40, 120, 70, 255]);
  paint(tiles.goal, [240, 193, 74, 255], null, [160, 100, 20, 255]);
  paint(tiles.plate, [196, 181, 154, 255], [90, 150, 210, 255]);
  paint(tiles.box, [196, 122, 74, 255], [140, 80, 40, 255]);
  return encodePng(c);
}

function layoutOf(kind) {
  const layout = layouts.find(item => item.id === kind);
  if (!layout) throw new Error('请选择地图模板');
  return layout;
}

function buildLayout(kind) {
  const layout = layoutOf(kind);
  const rows = layout.rows;
  const height = rows.length;
  const width = rows[0].length;
  if (rows.some(row => row.length !== width)) throw new Error('模板的每一行要一样长');
  const data = new Array(width * height * 6).fill(0);
  const marks = { start: [], goal: [], plate: [], box: [] };
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const role = roleOf[rows[y][x]] || 'wall';
      data[y * width + x] = tiles[role];
      if (marks[role]) marks[role].push(x + ',' + y);
    }
  }
  const lines = ['玩法模板：' + layout.name];
  if (marks.start.length) lines.push('起点 ' + marks.start.join(' '));
  if (marks.goal.length) lines.push('终点 ' + marks.goal.join(' '));
  if (marks.plate.length) lines.push('压板 ' + marks.plate.join(' '));
  if (marks.box.length) lines.push('箱子位置 ' + marks.box.join(' '));
  lines.push('用基础图块画的。图块模式里用吸管点一种图块，再在右侧选新图块，按「替换相同图块」可以整张换掉。');
  return { id: layout.id, name: layout.name, width, height, data, note: lines.join('\n') };
}

function listLayouts() {
  return layouts.map(item => ({ id: item.id, name: item.name, width: item.rows[0].length, height: item.rows.length, hint: item.hint }));
}

// 同名图已经在 img/tilesets 里就不再写入。返回这次有没有新导入。
function ensurePlaySheet(project) {
  if (project.findImage('tilesets', SHEET)) return false;
  project.writeImage('tilesets', SHEET, playSheet(), { encrypt: !!project.sys().hasEncryptedImages });
  return true;
}

module.exports = { SHEET, tiles, layouts, listLayouts, buildLayout, ensurePlaySheet, playSheet };
