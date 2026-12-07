'use strict';
// 纯通过 rpgStudio 自身后端接口（/api/studio/...）在原生空白 RPG Maker MZ 工程上构建《海岬灯塔伪装案》
// 零手写游戏 JS 插件、零 355 脚本指令、零手工篡改事件 JSON。

const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { createStudio } = require('../../app/studio/handler.js');
const { createGame, engineInfo } = require('../../app/studio/core/blank.js');
const Layered = require('../../app/studio/core/layered-portrait.js');

const EXAMPLE_DIR = __dirname;
const BASE_TILESET = JSON.parse(fs.readFileSync(path.join(EXAMPLE_DIR, 'data/Tilesets.json'), 'utf8'))[1];

const REQUIRED_RTP = [
  'img/characters/Actor1.png',
  'img/characters/People1.png',
  'img/system/Balloon.png',
  'audio/se/Door2.ogg',
  'audio/se/Thunder9.ogg',
  ...['Inside_A2', 'Inside_A4', 'Inside_A5', 'Inside_B', 'Inside_C', 'SF_Outside_B']
    .map(name => `img/tilesets/${name}.png`),
];
const OPTIONAL_RTP = ['Window', 'ButtonSet', 'IconSet', 'GameOver', 'Shadow1']
  .map(name => `img/system/${name}.png`);

function buildMapLayers(w, h) {
  const data = new Array(w * h * 6).fill(0);
  const put = (z, x, y, id) => {
    if (x >= 0 && x < w && y >= 0 && y < h) data[(z * h + y) * w + x] = id;
  };
  const rect = (z, x0, y0, x1, y1, id) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) put(z, x, y, id);
  };

  // 第 1 层：墙体与木石地面（中央留出 y=2..3, x=9..11 观海拱窗透出远景「!海岬风暴夜海」）
  rect(0, 0, 0, 19, 13, 5935);
  rect(0, 1, 2, 8, 3, 6287);
  rect(0, 9, 2, 11, 3, 0);
  rect(0, 12, 2, 18, 3, 6287);
  rect(0, 1, 4, 8, 4, 1560);
  rect(0, 12, 4, 13, 4, 1560);
  rect(0, 1, 5, 8, 8, 1552);
  rect(0, 6, 9, 13, 12, 1552);
  rect(0, 9, 6, 11, 8, 1552);
  rect(0, 12, 5, 13, 8, 1552);
  // 中央灯塔井口石台
  rect(0, 9, 4, 11, 5, 1556);
  put(0, 10, 5, 1580);
  // 左下储物木地板区（x=1..5, y=9..12，其中 x=2..5, y=9..11 为 4×3 双箱推箱子区）
  rect(0, 1, 9, 5, 12, 1559);
  // 右侧配电与排水石砖区（x=14..18, y=4..12）
  rect(0, 14, 4, 18, 12, 1556);
  // 底部大门地砖
  put(0, 9, 13, 1632); put(0, 10, 13, 1633); put(0, 11, 13, 1634);

  // 第 2 层：家具/护栏/挡光石柱
  // 左上值班书房家具（书桌在 (3,5)-(4,5)）
  put(1, 2, 2, 64); put(1, 3, 2, 65); put(1, 2, 3, 72); put(1, 3, 3, 73);
  put(1, 5, 2, 128); put(1, 6, 2, 129); put(1, 7, 2, 117); put(1, 7, 3, 125);
  put(1, 3, 4, 112); put(1, 4, 4, 113);
  put(1, 3, 5, 80); put(1, 4, 5, 81);
  put(1, 1, 6, 138); put(1, 2, 6, 139); put(1, 3, 6, 88); put(1, 4, 6, 89);
  put(1, 1, 7, 146); put(1, 2, 7, 147);
  // 左侧靠墙货架（仅贴 x=1 墙边与 (2,8)，保证 x=2..5, y=9..11 储物推箱区 12 格完全畅通）
  put(1, 1, 8, 244); put(1, 2, 8, 245);
  put(1, 1, 9, 252); put(1, 1, 10, 232); put(1, 1, 11, 240);
  // 推箱子两块地面金属压板（(2,9) 与 (2,11)，通行标志为 0 可自由踩踏/推箱）
  put(1, 2, 9, 1652);
  put(1, 2, 11, 1652);
  // 中央井口后侧护栏与红毯通道
  put(1, 8, 4, 440); put(1, 9, 4, 480); put(1, 10, 4, 220); put(1, 11, 4, 483); put(1, 12, 4, 442);
  for (let y = 6; y <= 12; y++) {
    put(1, 9, y, 1640); put(1, 10, y, 1641); put(1, 11, y, 1643);
  }
  // 大厅四根承重挡光石柱（上截 25 ☆遮挡头顶，下截柱础 33 ×阻挡通行并配置 blockLight 实时投射阴影）
  for (const [px, py] of [[7, 4], [13, 4], [7, 8], [13, 8]]) {
    put(1, px, py, 25);
    put(1, px, py + 1, 33);
  }
  // 右上配电柜与仪表墙（(15,4) 为配电箱事件点，(14..16, 5..6) 六格地面留空作一笔画回路）
  put(1, 12, 2, 157); put(1, 13, 2, 158); put(1, 12, 3, 165); put(1, 13, 3, 166);
  put(1, 14, 2, 674); put(1, 15, 2, 675); put(1, 16, 2, 676); put(1, 17, 2, 68);
  put(1, 15, 3, 665); put(1, 17, 3, 76);
  put(1, 14, 4, 682); put(1, 16, 4, 679);
  // 右侧工具台与排水槽（(15,10) 为排水口事件点）
  put(1, 17, 6, 158); put(1, 18, 6, 159); put(1, 17, 7, 166); put(1, 18, 7, 167);
  put(1, 16, 9, 186); put(1, 17, 9, 187);
  put(1, 15, 10, 703); put(1, 16, 10, 711); put(1, 17, 10, 719);

  // 第 3 层：雨夜水渍/血迹/机关（白天序幕隐藏，入夜勘查显示；使用雨夜_B.png 的 E 页图块 769/770 水渍、771 血迹）
  // 配电回路地面导槽（14..16, 5..6）
  put(2, 14, 5, 688); put(2, 15, 5, 680); put(2, 16, 5, 680);
  put(2, 14, 6, 689); put(2, 15, 6, 680); put(2, 16, 6, 680);
  // 关键血迹（771：井口尸体旁、木箱下凶器暗格、排水口冲刷处）
  put(2, 10, 6, 771);
  put(2, 3, 10, 771);
  put(2, 15, 9, 771);
  // 雨夜积水（769 / 770）
  for (const [rx, ry, tid] of [
    [5, 4, 770], [5, 5, 769], [8, 6, 770], [9, 5, 770], [11, 5, 769],
    [11, 6, 770], [9, 7, 769], [14, 7, 769], [15, 7, 770], [16, 7, 769],
    [14, 8, 770], [11, 9, 770], [4, 11, 769], [3, 12, 770], [9, 12, 769],
    [15, 11, 769], [16, 11, 770],
  ]) put(2, rx, ry, tid);

  // 第 4 层：顶层装饰（保持干净，不放任何伪造挡光块）
  return data;
}

async function main() {
  const engineArg = process.argv[2];
  if (!engineArg) {
    console.error('用法: node examples/lighthouse-case/build-with-studio.cjs <原生MZ工程或newdata目录>');
    process.exit(1);
  }
  const engine = engineInfo(engineArg);
  if (!engine.ok) throw new Error(engine.error);

  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'lighthouse-studio-build-'));
  const workDir = path.join(tmpRoot, 'game');
  const backupsDir = path.join(tmpRoot, 'backups');

  // 1. 使用工具内置 createGame 从原始 RPGMZ 引擎创建空白工程，并拷入原版 RTP 与本案美术音频素材
  createGame(workDir, { title: '海岬灯塔伪装案', engineDir: engine.dir, copyAssets: false });
  for (const rel of [...REQUIRED_RTP, ...OPTIONAL_RTP]) {
    const src = path.join(engine.dir, rel);
    if (fs.existsSync(src)) {
      fs.mkdirSync(path.dirname(path.join(workDir, rel)), { recursive: true });
      fs.copyFileSync(src, path.join(workDir, rel));
    }
  }
  for (const folder of ['img', 'audio']) {
    const srcDir = path.join(EXAMPLE_DIR, folder);
    // 不拷贝旧生成的 _rpgstudio_layered，交由下方 API 重新生成
    fs.cpSync(srcDir, path.join(workDir, folder), {
      recursive: true,
      filter: p => !p.includes(Layered.partSub),
    });
  }

  // 2. 启动真实的 rpgStudio HTTP 服务，后续全部通过 /api/studio/... 接口完成创作
  const studio = createStudio({ gameDir: workDir, backupsDir, checkHost: false });
  const server = http.createServer((req, res) => studio.handle(req, res));
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));

  try {
    const base = `http://127.0.0.1:${server.address().port}/api/studio/`;
    let projectKey = '';
    const get = async route => {
      const res = await fetch(base + route, { headers: projectKey ? { 'x-studio-project': projectKey } : {} });
      const data = await res.json();
      assert.equal(res.status, 200, `GET ${route} 失败: ${JSON.stringify(data)}`);
      return data;
    };
    const post = async (route, body) => {
      const res = await fetch(base + route, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...(projectKey ? { 'x-studio-project': projectKey } : {}),
        },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      assert.equal(res.status, 200, `POST ${route} 失败: ${JSON.stringify(data)}`);
      return data;
    };

    projectKey = (await get('project')).projectKey;

    // 3. 图块集配置（挂入 E 页「雨夜_B」，修正水渍/血迹 769~771 为地面可踩踏 flag=0，石柱上截 25=0x10、柱础 33=15）
    const flags = Array.from({ length: 8192 }, (_, i) => Number((BASE_TILESET.flags || [])[i]) || 0);
    flags[0] = 0x10;
    flags[25] = 0x10;
    flags[33] = 15;
    flags[251] = 0;
    flags[402] = 0;
    flags[680] = 0;
    flags[688] = 0;
    flags[689] = 0;
    flags[703] = 0;
    flags[711] = 0;
    flags[769] = 0;
    flags[770] = 0;
    flags[771] = 0;
    flags[1640] = 0;
    flags[1641] = 0;
    flags[1643] = 0;
    flags[1652] = 0;
    await post('tileset/save', {
      id: 1,
      name: '海岬灯塔室内与雨夜',
      mode: 1,
      names: ['', 'Inside_A2', '', 'Inside_A4', 'Inside_A5', 'Inside_B', 'Inside_C', 'SF_Outside_B', '雨夜_B'],
      flags,
    });

    // 4. 数据库人物创建与配置（林默、周铭、守塔人）
    await post('actor/update', {
      id: 1,
      name: '林默',
      nickname: '刑侦顾问',
      profile: '擅长现场痕迹重建与时间差推理的调查官。',
      characterName: 'Actor1',
      characterIndex: 0,
    });
    await post('actor/create', {
      name: '周铭',
      nickname: '现场警员',
      profile: '随林默一同冒雨登岛勘查海岬灯塔的年轻警员。',
      characterName: 'Actor1',
      characterIndex: 4,
    });
    await post('actor/create', {
      name: '守塔人',
      nickname: '灯塔看守',
      profile: '常年驻守海岬灯塔的管理员，熟悉配电线路与器械维护。',
      characterName: 'People1',
      characterIndex: 6,
    });

    // 5. 生成主角分层立绘木偶部件并开启「动态立绘（分层木偶画中画模式）」
    const demoRig = await post('layered-portrait/demo', { actor: 1 });
    await post('layered-portrait', {
      actor: 1,
      layout: { ...demoRig.layout, name: '' },
    });
    await post('plugin/animated-portrait', {
      enabled: true,
      mode: 'layered',
      layeredActor: 1,
      layeredFaces: { idle: '', walk: '', run: '', jump: '', attack: '', guard: '', damage: '', victory: '' },
      position: 'bottom',
      width: 22,
      scale: 46,
      fade: { in: 0.35, out: 0.35 },
    });

    // 6. 配置地图属性、远景图、4 层备注名、挡光石柱规则、图块与默认关闭的光源（保证白天序幕无黑雾）
    await post('map/update', {
      map: 1,
      name: '海岬灯塔底层大厅',
      displayName: '海岬灯塔·底层大厅',
      width: 20,
      height: 14,
      tilesetId: 1,
      parallaxName: '!海岬风暴夜海',
      bgmName: '',
      bgsName: '',
    });
    await post('map/layers', {
      map: 1,
      layerNames: ['墙体与木石地面', '家具/护栏/挡光石柱', '雨夜水渍/血迹/机关', '顶层装饰'],
    });
    const ruleView = await get('map/tile-rules?map=1&ids=33');
    await post('map/tile-rules', {
      map: 1,
      tileset: ruleView.tileset,
      ids: [33],
      hash: ruleView.hash,
      mask: 15,
      bits: 15,
      rule: { blockLight: true },
    });

    const curTiles = await get('maptiles?id=1');
    const mapData = buildMapLayers(20, 14);
    const lights = [
      { target: 'player', mode: 'flashlight', radius: 7.5, angle: 85, brightness: 100, enabled: false },
      { target: 'tile', x: 15, y: 4, mode: 'circle', radius: 3.5, angle: 360, brightness: 95, enabled: false, layer: 0, interact: false, direction: 2 },
      { target: 'tile', x: 10, y: 5, mode: 'circle', radius: 3, angle: 360, brightness: 88, enabled: false, layer: 0, interact: false, direction: 2 },
    ];
    await post('map/tiles', {
      map: 1,
      hash: curTiles.hash,
      data: mapData,
      lights,
    });

    // 7. 系统出生点与标题设置
    await post('system/update', {
      title: '海岬灯塔伪装案',
      start: { map: 1, x: 10, y: 12 },
      party: [1],
      followers: false,
      titleBgm: '暗流潜行',
      drawTitle: true,
    });

    // 8. 创建开关与变量
    const swRain = await post('name', { kind: 'switch', id: 1, name: '暴雨勘查' });
    const swPower = await post('name', { kind: 'switch', id: 2, name: '电源恢复' });
    const swWeapon = await post('name', { kind: 'switch', id: 3, name: '凶器显露' });
    const swChase = await post('name', { kind: 'switch', id: 4, name: '追捕开始' });
    const swArrest = await post('name', { kind: 'switch', id: 5, name: '真凶落网' });
    const varClues = await post('name', { kind: 'var', id: 1, name: '线索进度' });
    await post('name', { kind: 'var', id: 'new', name: '主角名称' });
    assert.equal(swRain.id, 1);
    assert.equal(swPower.id, 2);
    assert.equal(swWeapon.id, 3);
    assert.equal(swChase.id, 4);
    assert.equal(swArrest.id, 5);
    assert.equal(varClues.id, 1);

    // 9. 先在地图上创建全部 9 个交互与演出事件（以固定编号 1~9 对应玩法与剧情引用）
    // EV 1：尸体 (10, 5)
    const ev1 = await post('event/create', {
      map: 1, x: 10, y: 5, name: '尸体',
      image: { characterName: 'People1', characterIndex: 7, direction: 2, pattern: 1 },
      directionFix: true,
    });
    assert.equal(ev1.id, 1);

    // EV 2：守塔人 (10, 8) —— 平时隐蔽，追捕阶段现身绕柱追击
    const ev2 = await post('event/create', {
      map: 1, x: 10, y: 8, name: '守塔人',
    });
    assert.equal(ev2.id, 2);

    // EV 3：配电箱 (15, 4)
    const ev3 = await post('event/create', {
      map: 1, x: 15, y: 4, name: '配电箱',
    });
    assert.equal(ev3.id, 3);

    // EV 4：带血扳手 (3, 10) —— 第 1 页在角色下方（priorityType=0），不阻挡上方木箱推动
    const ev4 = await post('event/create', {
      map: 1, x: 3, y: 10, name: '带血扳手',
    });
    assert.equal(ev4.id, 4);
    await post('page/settings', { map: 1, ev: 4, page: 0, priorityType: 0, trigger: 0 });

    // EV 5：排水口 (15, 10)
    const ev5 = await post('event/create', {
      map: 1, x: 15, y: 10, name: '排水口',
    });
    assert.equal(ev5.id, 5);

    // EV 6：开场与案情调度 (10, 12)
    const ev6 = await post('event/create', {
      map: 1, x: 10, y: 12, name: '开场与案情调度',
    });
    assert.equal(ev6.id, 6);

    // EV 7 & EV 8：两只重木箱 (3, 10)? 注意 event/create 不允许同坐标重叠！
    // 先在 (2, 10) 创建 EV 7，再通过后面布局：
    // 等等！让我们把带血扳手放在 (3, 10) 旁边还是让两只重木箱初始在 (3, 10) 与 (4, 10)？
    // 看：EV 4 带血扳手放在 (4, 10) 还是 (3, 9)？不对，event/create 检查同格不能有两个事件，但若两个箱子初始在 (3, 10) 与 (4, 10)，带血扳手如果在 (3, 9) 或 (2, 10)？
    // 慢着！分析一下：如果带血扳手在 (3, 10) 以外的格子，比如暗格在 (3, 10)，为什么不让：
    // 货箱A 在 (3, 10)，货箱B 在 (4, 10)，而带血扳手在 (2, 10)？不对，玩家一开始就能走到 (2, 10)（虽然第 1 页隐藏看不见）！
    // 更妙的设计：完全遵守编辑器「一格一事件」的干净规范！
    // 看储物区 4×3（x=2..5, y=9..11）：
    // 如果重木箱A 在 (3, 10)，重木箱B 在 (4, 10)，而「暗格扳手」（EV 4）就在 (2, 10)（初始被锁在金属暗格盖板下，只有两块压板 (2,9) 与 (2,11) 同时压上重木箱，中间 (2,10) 的暗格才会弹开露出带血扳手）！！
    // 等一下！！想一想这个机关逻辑：
    // (2,9) 是上压板，(2,11) 是下压板，夹在正中间的 (2,10) 就是配重联动暗格！！
    // 1. 两个事件完全不重叠，100% 符合 rpgStudio 地图画布每格一个事件的原生操作规范！
    // 2. 推箱子解法完全成立：把 (3,10) 推到上压板 (2,9)，把 (4,10) 推到下压板 (2,11)，玩家走到暗格正前方终点 (3,10)，配重机关「咔哒」弹开，正前方一格 (2,10) 弹出带血扳手！！
    // 先把 EV 4 移到 (2, 10)，然后在 (3, 10) 和 (4, 10) 创建重木箱A、重木箱B！
    await post('event/update', { map: 1, ev: 4, x: 2, y: 10 });

    const ev7 = await post('event/create', {
      map: 1, x: 3, y: 10, name: '重木箱A',
      image: { tileId: 251 },
    });
    assert.equal(ev7.id, 7);

    const ev8 = await post('event/create', {
      map: 1, x: 4, y: 10, name: '重木箱B',
      image: { tileId: 251 },
    });
    assert.equal(ev8.id, 8);

    // EV 9：值班书桌 (4, 5)
    const ev9 = await post('event/create', {
      map: 1, x: 4, y: 5, name: '值班书桌',
    });
    assert.equal(ev9.id, 9);

    // 同步微调第 3 层血迹：在 (2,10) 暗格缝隙与 (3,10) 拖痕处画上血迹 771
    const tiles2 = await get('maptiles?id=1');
    tiles2.data[(2 * 14 + 10) * 20 + 2] = 771;
    await post('map/tiles', { map: 1, hash: tiles2.hash, data: tiles2.data });

    // 10. 在「游戏」面板创建 3 个具名地图玩法（local: false，编辑器左侧「游戏」列表直接可见可编辑）
    // 玩法 1：配电回路（一笔画）
    const gameCircuit = await post('game/save', {
      name: '配电回路',
      local: false,
      mapId: 1,
      kind: '一笔画',
      start: '14,5',
      end: '14,6',
      cells: ['14,5', '15,5', '16,5', '14,6', '15,6', '16,6'],
      fail: 'start',
      resetKey: 'R',
      skippable: true,
    });

    // 玩法 2：挪开货箱（4×3 真正需绕位解谜的双箱推箱子）
    const sokobanCells = [];
    for (let y = 9; y <= 11; y++) for (let x = 2; x <= 5; x++) sokobanCells.push(`${x},${y}`);
    const gameSokoban = await post('game/save', {
      name: '挪开货箱',
      local: false,
      mapId: 1,
      kind: '推箱子',
      start: '5,11',
      end: '3,10',
      cells: sokobanCells,
      boxes: [7, 8],
      plates: ['2,9', '2,11'],
      fail: 'start',
      resetKey: 'R',
      skippable: true,
    });

    // 玩法 3：雨夜追捕（中央大厅绕四根挡光石柱的真 AI 追逐玩法）
    const chaseCells = [];
    for (let y = 6; y <= 12; y++) for (let x = 6; x <= 14; x++) chaseCells.push(`${x},${y}`);
    const gameChase = await post('game/save', {
      name: '雨夜追捕',
      local: false,
      mapId: 1,
      kind: '追逐',
      start: '10,12',
      end: '10,6',
      cells: chaseCells,
      hunter: 2,
      fail: 'start',
      resetKey: 'R',
      skippable: true,
    });
    assert(gameCircuit.id && gameSokoban.id && gameChase.id);

    // 11. 使用「变量组」创建布尔结果开关「证据齐全」（全部五处线索查明 + 两个现场机关通关）
    const groupRes = await post('variable/group', {
      switch: 'new',
      name: '证据齐全',
      mode: 'all',
      text: [
        '变量 线索进度 >= 5',
        '变量 曾经通关 配电回路 >= 1',
        '变量 曾经通关 挪开货箱 >= 1',
      ].join('\n'),
    });
    const swEvidenceReady = groupRes.id;
    assert.equal(swEvidenceReady, 6);

    // 12. 创建场景 1：「杀人隐藏线索」（第一幕：白天行凶与五处伪装序幕，播完自动归还主角林默于 10,12）
    const prologueLines = [
      '@音效 暗流潜行',
      '#字幕 海岬灯塔 · 傍晚 16:15｜特大风暴登陆前两小时',
      '#传送 守塔人 海岬灯塔底层大厅 10 6 朝上',
      '#气泡 ！ 守塔人',
      '#立绘 守塔人 惊慌 右',
      '守塔人：糟了……假账被巡检员当场撞破，',
      '守塔人：争执间这一扳手竟直接要了他的命……',
      '守塔人：今晚正好有特大暴雨封海，',
      '守塔人：只要伪装成雨夜停电失足就能瞒天过海！',
      '#退场 守塔人',
      '#传送 守塔人 海岬灯塔底层大厅 4 6 朝上',
      '#气泡 … 守塔人',
      '守塔人：先把书桌上写有争执记录的日志撕掉，',
      '守塔人：只留下半页停电报修单掩人耳目。',
      '#传送 守塔人 海岬灯塔底层大厅 15 5 朝上',
      '#音效 Door2 85',
      '#气泡 ！ 守塔人',
      '守塔人：再把配电箱的备用跳线全部拔乱，',
      '守塔人：伪造暴雨夜雷击跳闸停电的假象。',
      '#传送 守塔人 海岬灯塔底层大厅 5 10 朝左',
      '#气泡 汗 守塔人',
      '守塔人：带血扳手先藏进储物区的配重暗格，',
      '守塔人：再用两只重木箱死死堵住通道！',
      '#传送 守塔人 海岬灯塔底层大厅 15 9 朝下',
      '守塔人：最后在排水口冲净手上的血迹……',
      '守塔人：等夜里雨水倒灌，一切都会冲干净。',
      '@音效 暗流潜行 结束',
    ].join('\n');
    const scenePrologue = await post('scene/create', {
      name: '杀人隐藏线索',
      text: prologueLines,
    });
    assert.equal(scenePrologue.id, 1);

    // 13. 创建公共事件 2：「核对线索与手电衰减」（每查明一处新线索，手电电量逐级衰减变暗，营造压迫感）
    const ceBattery = await post('ce/create', { name: '核对线索与手电衰减' });
    assert.equal(ceBattery.id, 2);
    await post('text', {
      at: { type: 'ce', ce: 2 },
      text: [
        '#如果 变量 线索进度 = 1',
        '#光源范围 主角 6.5 75',
        '#气泡 主角：已锁定 1/5 处疑点，手电电压开始下降了。',
        '#结束',
        '#如果 变量 线索进度 = 2',
        '#光源范围 主角 5.5 65',
        '#气泡 主角：已锁定 2/5 处疑点，光束又窄了一圈。',
        '#结束',
        '#如果 变量 线索进度 = 3',
        '#光源范围 主角 4.5 56',
        '#气泡 主角：已锁定 3/5 处疑点，抓紧查清剩余痕迹。',
        '#结束',
        '#如果 变量 线索进度 = 4',
        '#光源范围 主角 3.5 50',
        '#气泡 主角：只差最后一处关键物证了！',
        '#结束',
      ].join('\n'),
    });

    // 14. 编写全部地图事件的多页状态机、头顶常驻标识与台词脚本
    // --- EV 1：尸体 (10, 5) ---
    await post('page/settings', {
      map: 1, ev: 1, page: 0,
      priorityType: 1, trigger: 0, directionFix: true,
      image: { characterName: 'People1', characterIndex: 7, direction: 2, pattern: 1 },
    });
    await post('page/add', { map: 1, ev: 1, copyFrom: 0 }); // Page 1: 暴雨勘查
    await post('page/settings', {
      map: 1, ev: 1, page: 1,
      priorityType: 1, trigger: 0, directionFix: true,
      conditions: { switch1Valid: true, switch1Id: swRain.id },
    });
        await post('text', {
      at: { type: 'map', map: 1, ev: 1, page: 1 },
      text: [
        '周铭：死者是上岛查账的航标巡检员，后脑有钝器裂口。@周铭_01.ogg',
        '#立绘 林默 凝重 左',
        '林默：外层风衣虽湿，内领却完全干爽，尸斑也已固定。@林默_02.ogg',
        '林默：他绝非雨夜失足，死亡时间在傍晚暴雨之前！',
        '#退场 林默',
        '#变量 线索进度 + 1',
        '#场景 核对线索与手电衰减',
        '#独立开关 A 开',
      ].join('\n'),
    });
    await post('mark/set', { at: { type: 'map', map: 1, ev: 1, page: 1 }, mark: '！' });
    await post('page/add', { map: 1, ev: 1, copyFrom: 0 }); // Page 2: 已勘验
    await post('page/settings', {
      map: 1, ev: 1, page: 2,
      priorityType: 1, trigger: 0, directionFix: true,
      conditions: { selfSwitchValid: true, selfSwitchCh: 'A' },
    });
        await post('text', {
      at: { type: 'map', map: 1, ev: 1, page: 2 },
      text: '【物证① 井口尸体】尸斑固定且内领干爽，死于暴雨前。',
    });
    await post('mark/set', { at: { type: 'map', map: 1, ev: 1, page: 2 }, mark: '✓井口尸体' });

    // --- EV 9：值班书桌 (4, 5) ---
    await post('page/settings', { map: 1, ev: 9, page: 0, priorityType: 1, trigger: 0 });
    await post('page/add', { map: 1, ev: 9 }); // Page 1: 暴雨勘查
    await post('page/settings', {
      map: 1, ev: 9, page: 1,
      priorityType: 1, trigger: 0,
      conditions: { switch1Valid: true, switch1Id: swRain.id },
    });
        await post('text', {
      at: { type: 'map', map: 1, ev: 9, page: 1 },
      text: [
        '#立绘 林默 凝重 左',
        '林默：下午四点的巡检页被撕走了，垫纸留有深深压痕。',
        '林默：「经费亏空核查」后紧跟停电记录，有人在掩盖动机！',
        '#退场 林默',
        '#变量 线索进度 + 1',
        '#场景 核对线索与手电衰减',
        '#独立开关 A 开',
      ].join('\n'),
    });
    await post('mark/set', { at: { type: 'map', map: 1, ev: 9, page: 1 }, mark: '？' });
    await post('page/add', { map: 1, ev: 9 }); // Page 2: 已勘验
    await post('page/settings', {
      map: 1, ev: 9, page: 2,
      priorityType: 1, trigger: 0,
      conditions: { selfSwitchValid: true, selfSwitchCh: 'A' },
    });
        await post('text', {
      at: { type: 'map', map: 1, ev: 9, page: 2 },
      text: '【物证② 值班日志】撕页压痕暴露了经费核查争执动机。',
    });
    await post('mark/set', { at: { type: 'map', map: 1, ev: 9, page: 2 }, mark: '✓值班日志' });

    // --- EV 3：配电箱 (15, 4) ---
    await post('page/settings', { map: 1, ev: 3, page: 0, priorityType: 1, trigger: 0 });
    await post('page/add', { map: 1, ev: 3 }); // Page 1: 暴雨勘查（触发一笔画）
    await post('page/settings', {
      map: 1, ev: 3, page: 1,
      priorityType: 1, trigger: 0,
      conditions: { switch1Valid: true, switch1Id: swRain.id },
    });
        await post('text', {
      at: { type: 'map', map: 1, ev: 3, page: 1 },
      text: [
        '林默：配电箱无雷击焦痕，六组备用跳线是人为拔乱的。',
        '【配电回路】一笔走遍 6 格导槽合闸（R 重置，Esc 跳过）。',
      '#动作 主角 转右',
        '#游戏 配电回路',
        '#游戏 配电回路 通关',
        '#音效 Door2 90',
        '#光源 15 4 开',
        '#开关 电源恢复 开',
        '#立绘 林默 锐利 左',
        '林默：应急灯亮了！切口干燥平整，是内部人员伪造停电！@林默_03.ogg',
        '#退场 林默',
        '#变量 线索进度 + 1',
        '#场景 核对线索与手电衰减',
        '#独立开关 A 开',
        '#否则',
        '回路尚未接通，可再次调查配电箱重连跳线。',
        '#结束',
      ].join('\n'),
    });
    await post('mark/set', { at: { type: 'map', map: 1, ev: 3, page: 1 }, mark: '③配电箱' });
    await post('page/add', { map: 1, ev: 3 }); // Page 2: 已勘验
    await post('page/settings', {
      map: 1, ev: 3, page: 2,
      priorityType: 1, trigger: 0,
      conditions: { selfSwitchValid: true, selfSwitchCh: 'A' },
    });
        await post('text', {
      at: { type: 'map', map: 1, ev: 3, page: 2 },
      text: '【物证③ 配电箱】人为拔乱跳线，证实停电系蓄意伪装。',
    });
    await post('mark/set', { at: { type: 'map', map: 1, ev: 3, page: 2 }, mark: '✓配电箱' });

    // --- EV 7 & EV 8：储物区双箱推箱子（挪开货箱） ---
    const sokobanScript = [
      '两只重木箱堵在中央，左侧上下各有一块金属压板。',
      '【挪开货箱】将双箱推上左侧两块压板，再踏入中间终点格。',
      '#动作 主角 转左',
      '#游戏 挪开货箱',
      '#游戏 挪开货箱 通关',
      '#音效 Door2 95',
      '#事件归位 事件7 2 9',
      '#事件归位 事件8 2 11',
      '#开关 凶器显露 开',
      '#动作 主角 转左',
      '#气泡 ！ 带血扳手',
      '林默：压板下沉，暗格弹开了——快调查那把带血扳手！',
      '#否则',
      '木箱尚未推上左侧压板，可再次调查重木箱尝试。',
      '#结束',
    ].join('\n');

    for (const [boxEv, showMark] of [[7, true], [8, false]]) {
      await post('page/settings', {
        map: 1, ev: boxEv, page: 0,
        priorityType: 1, trigger: 0,
        image: { tileId: 251 },
      });
      await post('page/add', { map: 1, ev: boxEv, copyFrom: 0 }); // Page 1: 暴雨勘查
      await post('page/settings', {
        map: 1, ev: boxEv, page: 1,
        priorityType: 1, trigger: 0,
        image: { tileId: 251 },
        conditions: { switch1Valid: true, switch1Id: swRain.id },
      });
      await post('text', { at: { type: 'map', map: 1, ev: boxEv, page: 1 }, text: sokobanScript });
      if (showMark) {
        await post('mark/set', { at: { type: 'map', map: 1, ev: boxEv, page: 1 }, mark: '④重木箱' });
      }

      await post('page/add', { map: 1, ev: boxEv, copyFrom: 0 }); // Page 2: 凶器显露后
      await post('page/settings', {
        map: 1, ev: boxEv, page: 2,
        priorityType: 1, trigger: 0,
        image: { tileId: 251 },
        conditions: { switch1Valid: true, switch1Id: swWeapon.id },
      });
      await post('text', {
        at: { type: 'map', map: 1, ev: boxEv, page: 2 },
        text: '重木箱已稳稳压住金属配重板，暗格锁扣已弹开。',
      });
    }

    // --- EV 4：带血扳手 (2, 10) ---
    await post('page/add', { map: 1, ev: 4 }); // Page 1: 凶器显露
    await post('page/settings', {
      map: 1, ev: 4, page: 1,
      priorityType: 1, trigger: 0,
      image: { tileId: 402 },
      conditions: { switch1Valid: true, switch1Id: swWeapon.id },
    });
        await post('text', {
      at: { type: 'map', map: 1, ev: 4, page: 1 },
      text: [
        '#立绘 林默 锐利 左',
        '林默：灯塔专用校准扳手！柄部缠有看守室黄铜防滑线。',
        '林默：棱角凝着血迹，只有熟知暗格的内部人能藏进这里！',
        '#退场 林默',
        '#变量 线索进度 + 1',
        '#场景 核对线索与手电衰减',
        '#独立开关 A 开',
      ].join('\n'),
    });
    await post('mark/set', { at: { type: 'map', map: 1, ev: 4, page: 1 }, mark: '！凶器' });
    await post('page/add', { map: 1, ev: 4, copyFrom: 0 }); // Page 2: 已勘验
    await post('page/settings', {
      map: 1, ev: 4, page: 2,
      priorityType: 1, trigger: 0,
      image: { tileId: 402 },
      conditions: { selfSwitchValid: true, selfSwitchCh: 'A' },
    });
        await post('text', {
      at: { type: 'map', map: 1, ev: 4, page: 2 },
      text: '【物证④ 带血扳手】暗格内的专用扳手，直指内部看守。',
    });
    await post('mark/set', { at: { type: 'map', map: 1, ev: 4, page: 2 }, mark: '✓带血扳手' });

    // --- EV 5：排水口 (15, 10) ---
    await post('page/settings', { map: 1, ev: 5, page: 0, priorityType: 1, trigger: 0 });
    await post('page/add', { map: 1, ev: 5 }); // Page 1: 暴雨勘查
    await post('page/settings', {
      map: 1, ev: 5, page: 1,
      priorityType: 1, trigger: 0,
      conditions: { switch1Valid: true, switch1Id: swRain.id },
    });
        await post('text', {
      at: { type: 'map', map: 1, ev: 5, page: 1 },
      text: [
        '周铭：林队，排水口铁篦子上有半干的血痂！@周铭_02.ogg',
        '#立绘 林默 凝重 左',
        '林默：血痂早于夜间雨水干涸，凶手傍晚就在此洗过血迹！',
        '#退场 林默',
        '#变量 线索进度 + 1',
        '#场景 核对线索与手电衰减',
        '#独立开关 A 开',
      ].join('\n'),
    });
    await post('mark/set', { at: { type: 'map', map: 1, ev: 5, page: 1 }, mark: '⑤排水口' });
    await post('page/add', { map: 1, ev: 5 }); // Page 2: 已勘验
    await post('page/settings', {
      map: 1, ev: 5, page: 2,
      priorityType: 1, trigger: 0,
      conditions: { selfSwitchValid: true, selfSwitchCh: 'A' },
    });
        await post('text', {
      at: { type: 'map', map: 1, ev: 5, page: 2 },
      text: '【物证⑤ 排水口血痂】干涸血痂戳穿了雨夜意外的时间谎言。',
    });
    await post('mark/set', { at: { type: 'map', map: 1, ev: 5, page: 2 }, mark: '✓排水口' });

    // --- EV 2：守塔人 (10, 8) ---
    await post('page/settings', {
      map: 1, ev: 2, page: 0,
      priorityType: 0, trigger: 0, through: true,
      image: { characterName: '' },
    });
    await post('page/add', { map: 1, ev: 2 }); // Page 1: 追捕开始（现身追击）
    await post('page/settings', {
      map: 1, ev: 2, page: 1,
      priorityType: 1, trigger: 0, through: false, moveSpeed: 4, walkAnime: true,
      image: { characterName: 'People1', characterIndex: 6, direction: 2, pattern: 1 },
      conditions: { switch1Valid: true, switch1Id: swEvidenceReady },
    });
    await post('mark/set', { at: { type: 'map', map: 1, ev: 2, page: 1 }, mark: '！守塔人' });

    await post('page/add', { map: 1, ev: 2, copyFrom: 0 }); // Page 2: 真凶落网（天亮结案可对话）
    await post('page/settings', {
      map: 1, ev: 2, page: 2,
      priorityType: 1, trigger: 0, through: false,
      image: { characterName: 'People1', characterIndex: 6, direction: 2, pattern: 1 },
      conditions: { switch1Valid: true, switch1Id: swArrest.id },
    });
        await post('text', {
      at: { type: 'map', map: 1, ev: 2, page: 2 },
      text: '守塔人低垂着头坐在井口旁，等待海警登岛押解。',
    });
    await post('mark/set', { at: { type: 'map', map: 1, ev: 2, page: 2 }, mark: '已制服' });

    // 游戏开场：用三页分别编排起名、序章和雨夜接管前的演出。
    const opening = await get('opening');
    await post('opening/save', {
      revision: opening.revision,
      enabled: true,
      stage: opening.stage,
      handoff: { ...opening.stage, dir: 8 },
      pages: [
        { id: 1, title: '主角起名', text: [
          '#插件 RpgStudio_AnimatedPortrait hide',
          '#弹窗 请输入主角名称 | 默认 林默',
          '@请输入名称',
          '#变量 主角名称=@请输入名称',
          '#改名 主角=@请输入名称',
        ].join('\n') },
        { id: 2, title: '序章 · 布置犯罪现场', text: [
          '#图层 雨夜水渍/血迹/机关 隐藏',
          '#场景 杀人隐藏线索',
        ].join('\n') },
        { id: 3, title: '雨夜勘查', text: [
          '#音效 Thunder9 90',
          '#图层 雨夜水渍/血迹/机关 显示',
          '#天气 暴雨 8 0.5',
          '#色调 夜晚 0.5',
          '#音乐 雨夜勘查 85',
          '#环境音 雨幕 50',
          '#光源 主角 开',
          '#光源范围 主角 7.5 85',
          '#动作 主角 转上',
          '#插件 RpgStudio_AnimatedPortrait show',
          '#插件 RpgStudio_AnimatedPortrait motion（walk，90）',
          '#气泡 ！ 尸体',
          '#立绘 林默 凝重 左',
          '林默：暴雨封死了海岬，趁涨潮前查清大厅全部疑点！@林默_01.ogg',
          '#退场 林默',
          '周铭：井口有人遇害！请用方向键打手电搜查五处标记线索！',
          '#开关 暴雨勘查 开',
        ].join('\n') },
      ],
    });

    // EV 6 从第 2 页开始处理勘查、推理与追捕。
    await post('page/settings', { map: 1, ev: 6, page: 0, priorityType: 0, trigger: 0 });
    // 第 2 页（暴雨勘查 = 开，trigger = 0 空页）：玩家完全自由移动探索、破译机关！
    await post('page/add', { map: 1, ev: 6 });
    await post('page/settings', {
      map: 1, ev: 6, page: 1,
      priorityType: 0, trigger: 0,
      conditions: { switch1Valid: true, switch1Id: swRain.id },
    });

    // 第 3 页（布尔变量组「证据齐全」自动点亮时，trigger = 3 Autorun）：真相推理与凶手现身
    await post('page/add', { map: 1, ev: 6 });
    await post('page/settings', {
      map: 1, ev: 6, page: 2,
      priorityType: 0, trigger: 3,
      conditions: { switch1Valid: true, switch1Id: swEvidenceReady },
    });
    await post('text', {
      at: { type: 'map', map: 1, ev: 6, page: 2 },
      text: [
        '#停音乐 0.5',
        '#音乐 绝命追击 90',
        '#光源 10 5 开',
        '#光源范围 主角 5.5 75',
        '#插件 RpgStudio_AnimatedPortrait motion（attack，180）',
        '#立绘 林默 锐利 左',
        '林默：固定尸斑、撕毁日志、拔乱跳线、干涸血痂与暗格扳手——@林默_04.ogg',
        '林默：这是傍晚行凶借暴雨伪装的谋杀！守塔人，出来吧！',
        '#退场 林默',
        '#气泡 ！ 守塔人',
        '#立绘 守塔人 惊慌 右',
        '守塔人：怎会这么快全被看穿……别过来，我要毁掉总闸！',
        '#退场 守塔人',
        '周铭：快借四根石柱绕开他，冲向井口终点拉响总闸！@周铭_03.ogg',
        '#开关 追捕开始 开',
      ].join('\n'),
    });

    // 第 4 页（追捕开始 = 开，trigger = 3 Autorun）：绕挡光石柱真 AI 追逐战 → 天亮结案
    await post('page/add', { map: 1, ev: 6 });
    await post('page/settings', {
      map: 1, ev: 6, page: 3,
      priorityType: 0, trigger: 3,
      conditions: { switch1Valid: true, switch1Id: swChase.id },
    });
    await post('text', {
      at: { type: 'map', map: 1, ev: 6, page: 3 },
      text: [
        '#动作 主角 转上',
        '#游戏 雨夜追捕',
        '#游戏 雨夜追捕 通关',
        '#音效 Door2 95',
        '#插件 RpgStudio_AnimatedPortrait hide',
        '#光源 主角 关',
        '#光源 15 4 关',
        '#光源 10 5 关',
        '#停环境音 1',
        '#停音乐 1',
        '#天气 晴 1 1',
        '#色调 正常 1',
        '#事件归位 事件2 10 7',
        '#动作 主角 转下',
        '#气泡 汗 守塔人',
        '#立绘 守塔人 惊慌 右',
        '守塔人：大灯全亮了……我认罪，下午对账败露才下了毒手。',
        '#退场 守塔人',
        '#立绘 林默 锐利 左',
        '林默：风暴散了，灯塔的谎言到此为止。联系海警收队吧。',
        '#退场 林默',
        '#字幕 海岬灯塔伪装案 · 真相大白｜现可在晨光下自由复盘现场',
        '#开关 真凶落网 开',
        '#否则',
        '周铭：被柱影拦住了！先向两侧引开他，再绕石柱冲向井口！',
        '#结束',
      ].join('\n'),
    });

    // 第 5 页（真凶落网 = 开，trigger = 0 空页）：破案后自由漫步
    await post('page/add', { map: 1, ev: 6 });
    await post('page/settings', {
      map: 1, ev: 6, page: 4,
      priorityType: 0, trigger: 0,
      conditions: { switch1Valid: true, switch1Id: swArrest.id },
    });

    // 15. 使用工具内置体检接口（GET check）做全工程零错误校验，并校验全部事件页可无损编辑且零 355 脚本
    const checkRes = await get('check');
    const errors = (checkRes.problems || []).filter(p => p.severity === 'error' || p.kind === 'error');
    assert.equal(checkRes.count || errors.length, 0, '工程体检发现问题: ' + JSON.stringify(checkRes));

    const mapDoc = JSON.parse(fs.readFileSync(path.join(workDir, 'data/Map001.json'), 'utf8'));
    const ceDoc = JSON.parse(fs.readFileSync(path.join(workDir, 'data/CommonEvents.json'), 'utf8'));
    for (const ev of mapDoc.events.filter(Boolean)) {
      for (const [pi, pg] of ev.pages.entries()) {
        assert(!pg.list.some(c => c.code === 355), `事件 ${ev.id} 第 ${pi + 1} 页含手写 JS 355 指令`);
        const evView = await get(`event?map=1&ev=${ev.id}`);
        assert(evView.pages[pi].script.editable, `事件 ${ev.id} 第 ${pi + 1} 页不可在工具编辑框无损编辑`);
      }
    }
    for (const ce of ceDoc.filter(c => c && c.list && c.list.length > 1)) {
      assert(!ce.list.some(c => c.code === 355), `公共事件 ${ce.id} 含手写 JS 355 指令`);
      const cv = await get(`ce?id=${ce.id}`);
      assert(cv.script.editable, `公共事件 ${ce.id} 不可在工具编辑框无损编辑`);
    }

    // 16. 将工具生成的纯正 data/*.json 与分层立绘部件同步回 examples/lighthouse-case/
    fs.rmSync(path.join(EXAMPLE_DIR, 'img', Layered.partSub), { recursive: true, force: true });
    fs.cpSync(
      path.join(workDir, 'img', Layered.partSub),
      path.join(EXAMPLE_DIR, 'img', Layered.partSub),
      { recursive: true }
    );
    for (const file of fs.readdirSync(path.join(workDir, 'data')).filter(f => f.endsWith('.json'))) {
      fs.copyFileSync(path.join(workDir, 'data', file), path.join(EXAMPLE_DIR, 'data', file));
    }

    console.log('✓ 已纯通过 rpgStudio API 在原始 RPGMZ 空白工程上构建《海岬灯塔伪装案》（体检 0 错误，0 条自定义 JS 355 指令）');
  } finally {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
