/*:
 * @target MZ
 * @plugindesc rpgStudio 小游戏 · 21 点
 * @base RpgStudio_Minigame
 * @orderAfter RpgStudio_Minigame
 * @help
 * 在 rpgStudio 的「插件市场 → 小游戏 · 21 点」顶部查看写法、复制示例。
 * 以下指令在 rpgStudio 的剧本编辑框中编写，保存后由工具编译。
 *
 * 【地图事件、公共事件与场景】
 * #小游戏 21点
 * #小游戏 21点 方案名
 * #小游戏 21点 方案名 轮数=4 底注=2 允许加倍=是
 * 省略方案名时使用第一套方案。21点 也可写 黑杰克 或 blackjack。
 * 参数用空格分隔，仅本次生效。底注不能大于起始筹码。
 * 轮数=1～30  起始筹码=1～9999  底注=1～9999  牌副数=1～8
 * 目标筹码=0～9999  最多负局=0～999  这两项写 0 就关闭对应判定。
 * 打满轮数结果=失败 / 胜利 / 平局
 * 允许加倍=是 / 否  对手软17要牌=是 / 否（也可写 庄家软17要牌）
 * 行动模式=轮流行动（技能卡） / 同步抽牌（旧）
 * 先手=对手先 / 主角先
 * 发牌动画=标准 / 快速 / 舒缓 / 关闭（默认标准，发牌、翻牌、换牌和收牌一起调整）
 * #小游戏 21点 方案名 发牌动画=快速
 * 是 / 否也可写开 / 关、1 / 0、true / false、yes / no 或 on / off。支持 = 和 ＝。
 *
 * 【背景、立绘与临时图片】
 * 在「画面与按钮」选择方案共用图片，也可以单独设置每张画面。
 * #背景 赌场大厅
 * #立绘 人物 表情
 * #立绘 图片名
 * #立绘 切换 图片名
 * #背景 隐藏
 * #立绘 隐藏
 * #背景 恢复
 * #立绘 恢复
 * 牌局内换图持续到再次更换、恢复或离场。恢复时按当前画面设置显示。
 * 隐藏背景后露出默认牌桌。立绘保持原来的位置和点击区。
 * 立绘优先匹配图片名，其次用 立绘/人物_表情，省略表情时用「默认」。
 * 当图片名是「隐藏」或「恢复」时加半角双引号，如 #背景 "恢复"。
 * #图片 叠加在立绘之上，#清图 只清除这类临时图片。
 *
 * 【画面与按钮 → 框选立绘区域】
 * 在立绘上拖出矩形，编辑「点击时执行」。区域跟随立绘，游戏中不显示框和名称。
 * 形状可选矩形或圆形。可从素材库给区域选图标。不选图标时，区域完全透明。
 * 图标在区域可点击时才显示，大小按区域的百分比设置。圆形仅在圆内响应。
 * 每个区域可以单独设置触发条件、每轮一次、整局一次或不限次数。
 * 张三：你刚才换牌了。
 * #立绘 图片2
 * 李四：……被看穿了吗？
 * #技能 沉默
 * #技能 等同 #发动技能。区域默认只执行自己的剧本，选择「弱点击破」才共用击破次数和事件。
 *
 * 【牌局事件、画面台词和语法按钮】
 * 主角：看穿了！@文件名.ogg
 * +接上一句台词
 * #图片 图片名
 * #汗珠 58 38
 * #汗珠 关
 * 汗珠位置按立绘左上角起算，两个数分别为横向、纵向百分比（0～100）。
 * #等待 0.5秒
 * #清图 图片名
 * #清图 图片1
 * #清图
 * #变量 变量名 +1
 * #开关 开关名 开
 * #发动技能 沉默
 * #获得技能 观星
 * 发动技能只结算一次。击破事件中发动的观星在下一轮可用。
 * 获得技能后从下一轮起每轮自动发动，本局有效，重复获得不叠加。
 * 两条指令也可同行，例如 #发动技能 沉默 #获得技能 观星
 * 按名称找技能，也可指定单项效果，同名时先用技能。
 * 对局装配可为单张技能选择「隐藏提示」。技能正常发动，牌桌日志不会显示名称和效果。
 * 「双方技能」中，对手的观星只看指定张数，开重排后可组合多张凑 21 点。
 * 默认只排自己的牌。选择「双方牌堆」可同时压低主角的可得点数，优先让主角下一张爆牌。
 * 「每轮开始」只看一次，「自己行动前」每次重新看牌。指定牌序和强制抽牌优先。
 * 图片取自 img/pictures，省略扩展名。配音取自 audio/se，支持 .ogg、.m4a，兼容 .org 写法。
 * #图片 也可写 #图、#显示图片 或 #CG。#清图 可按名称、序号或全部清除。
 * #清图 也可写 #清除图片、#关闭图片、#关图 或 #不要图。
 * #等待 使用秒，支持小数，单次最多 60 秒。
 * 变量或开关可用名称或编号。变量支持 = + - * / % 和整数，开关写 开 或 关。
 *
 * 【事件与台词 → 拿牌时机】
 * 主角拿牌后（每轮第 2 张）：
 * #如果 小游戏 21点 主角手牌数 = 2
 * #立绘 图片2
 * 对手：你确定还要继续吗？
 * #结束
 * 对手拿牌后（仅第 3 轮第 2 张）：
 * #如果 小游戏 21点 当前轮次 = 3 并且 小游戏 21点 对手手牌数 = 2
 * 对手：这张牌……怎么会在这里？
 * #结束
 * 双方每轮各自从第 1 张起算。发牌后先执行事件，再补牌或结算。
 * 先手、加倍和自动补牌都算。换牌、重排、剧情结算调整牌面不算。
 * 要在每轮重置立绘，可在「每轮开始」写 #立绘 恢复。
 *
 * 【条件分支和查询】
 * #如果 小游戏 21点 弱点击破
 * #发动技能 沉默
 * #获得技能 观星
 * #否则
 * 主角：再观察一下。
 * #结束
 * #如果 开关 开关名 开 并且 变量 变量名 >= 1
 * #图片 图片名
 * #结束
 * 支持嵌套、并且、或者。可省略 #否则，也可用 ■如果、■否则、■条件结束。
 * 同义写法有 #条件、#不然、#条件结束、#结束条件 和 #endif。支持全角 ＃。
 * 牌局中查询当前局，回到地图后查询最近一局。
 * #如果 小游戏 21点 胜利
 * 是非条件直接填写查询名，可用 胜利、失败、平局、完成、中途退出、
 * 出过黑杰克、弱点暴露（信心归零待击破）、弱点击破（击破弱点）。
 * #如果 小游戏 21点 筹码 >= 18
 * 数值条件可用 =、==、!=、>、<、>=、<= 和整数。
 * 也可写等于、不等于、大于等于（不小于）、小于等于（不大于）。查询名包括
 * 筹码、净胜、已玩轮数（轮数）、胜局、负局、平局数、黑杰克数、
 * 当前轮次（第几轮、当前轮数）、主角手牌数（手牌数）、对手手牌数（庄家手牌数）、击破数、剩余信心（信心）。
 * 暗牌对决可查询 对手编号（从 1 起）、对手筹码、对手生命、主角生命。例：#如果 小游戏 21点 对手编号 = 2
 *
 * 【按钮显示条件与轮次设置】
 * #如果 小游戏 21点 弱点暴露
 * #如果 小游戏 21点 主角手牌数 >= 1
 * #如果 开关 开关名 开
 * 显示条件只写一行，可省略 #如果，不加 #结束。留空始终显示。
 * 弱点圈命中后触发一次「弱点击破」事件。多个击破点共享次数，可设为整局一次或每轮一次。
 * 生效轮次写 * 或 每轮，也可以写 2、1,3、2-4。
 * 可选择的事件时机有开局、每轮开始、对手发动技能、主角发动技能、弱点暴露、
 * 弱点击破、本轮赢、本轮输、本轮平、整局胜利、整局失败、整局平局和中途退出。
 */
'use strict';
// 小游戏玩法插件：21点（RpgStudio_Minigame_Blackjack）。
// 本文件只负责 21点 的规则内核、牌桌场景与玩法注册；通用的启动/等待/结果/查询由先加载的宿主 RpgStudio_Minigame 提供。
// 方案、画面、按钮、台词全部保存在工程数据里（rpgStudioBlackjack），本文件不内置任何角色或台词。
(() => {
  const KEY = 'rpgStudioBlackjack';
  const GAME_ID = 'blackjack';
  const GAME_NAMES = ['21点', '黑杰克'];
  const PLUGIN_NAME = 'RpgStudio_Minigame_Blackjack';
  const DEFAULT_FONT = 'sans-serif';

  // 暗牌对决。封装在一个无引擎依赖的工厂里，编辑器、MZ 与离线导出使用同一份规则和牌桌。
  function createHiddenTable() {
    const skills = [
      { name: '禁言令', p: 100, text: '封锁对方技能，双禁言抵消', icon: '×' },
      { name: '透视洗牌', p: 70, text: '查看并重排堆顶三张', icon: '◇' },
      { name: '沉重铅块', p: 60, text: '顶两张中较大的放在前面', icon: '↓' },
      { name: '强制续牌', p: 50, text: '对手首次行动必须要牌', icon: '+' },
    ];
    const reactions={takeLine:'要牌',stopLine:'停牌',blockLine:'出千被打断',passLine:'玩家让局',restLine:'出千耗尽'};
    function defaults() {
      return { battle:true, armor:1, hp: 2, rivals: [{ name: '三幕对决', chips: 3, hp: 2, buy: false, phases: [
        { name: '守门人', trait: '从容', line: '算一算，还剩几张安全牌？', armor: 1, stand: 16, risk: 15, portrait: '' },
        { name: '守门人', trait: '动摇', line: '我可不能再输下去了。', armor: 2, stand: 17, risk: 40, portrait: '' },
        { name: '守门人', trait: '孤注一掷', line: '这次，我押上所有。', armor: 2, stand: 18, risk: 85, portrait: '' },
      ].map((p,i)=>({...p,trick:'draw',charges:i+1})) }] };
    }
    function check(config) {
      const int = (n, lo, hi, name) => {
        if (!Number.isInteger(n) || n < lo || n > hi) throw Error(name + '须为 ' + lo + '～' + hi + ' 的整数');
        return n;
      };
      const text = (s, n, name, empty = false) => {
        if (typeof s !== 'string' || (!empty && !s.trim()) || s.length > n) throw Error(name + '请填写' + (empty ? '不超过' : ' 1～') + n + ' 字');
        return s.trim();
      };
      if (!Array.isArray(config?.rivals) || !config.rivals.length || config.rivals.length > 12) throw Error('请添加 1～12 位对手');
      return { battle: config.battle === true, ...(config.momentum===true?{momentum:true}:{}), armor: int(config.armor ?? 1,0,20,'玩家护甲'), hp: int(config.hp, 1, 30, '玩家生命'), rivals: config.rivals.map(r => {
        if (r?.phases?.length !== 3 || !Array.isArray(r.phases)) throw Error('每位对手需要三段心防');
        return { name: text(r.name, 12, '挑战名'), chips: int(r.chips, 0, 300, '对手筹码'), hp: int(r.hp, 1, 30, '对手生命'), buy: r.buy === true,
          ...Object.fromEntries(Object.entries(reactions).map(([k,label])=>[k,text(r[k]||'',34,label+'台词',true)])),
          phases: r.phases.map((f,i) => {
            const portrait = text(f.portrait || '', 240, '立绘', true);
            return { portrait, ...(f.sleeveArm===true?{sleeveArm:true}:{}), name: text(config.battle===true ? r.phases[0].name : f.name, 12, '角色名'), line: text(f.line, 54, '台词', true), trait: text(f.trait, 10, '性格'),
              trick: ['draw','guard','trap','crown'].includes(f.trick) ? f.trick : 'draw',
              charges: int(f.charges ?? i+1, 1, 5, '连续出千次数'),
              winLine: text(f.winLine || '', 54, '赢牌台词', true), loseLine: text(f.loseLine || '', 54, '输牌台词', true),
              armor: int(f.armor, 1, 20, '心防'), stand: int(f.stand, 11, 21, '停牌线'), risk: int(f.risk, 0, 100, '过载意愿') };
          }) };
      }) };
    }
    // 可移植方案只含规则、文本和图片名。导入不携带脚本、地图或对原工程的依赖。
    function pack(d) {
      if (typeof d.name !== 'string' || !/^[^\s,，=＝]{1,30}$/.test(d.name) || /^\d+$/.test(d.name)) throw Error('方案名限 1～30 字，不能有空格、逗号或等号，也不能是纯数字');
      const {bet, startChips} = d.rules || {};
      if (![bet,startChips].every(x=>Number.isInteger(x) && x>=1 && x<=9999) || bet>startChips) throw Error('请检查底注与起始筹码，底注不能超过起始筹码');
      return {format:'hidden21/1', name:d.name, title:String(d.title || '').slice(0,60), background:String(d.background || ''),
        rules:{bet,startChips}, dark:check(d.dark)};
    }
    function unpack(input, available) {
      if (input?.format !== 'hidden21/1') throw Error('请选择由「导出方案」生成的暗牌对决 JSON 文件');
      const data = pack(input), missing = new Set();
      function picture(name) {
        if (!name || available.has(name)) return name;
        missing.add(name);
        return '';
      }
      data.background = picture(data.background);
      for (const r of data.dark.rivals) for (const f of r.phases) f.portrait = picture(f.portrait);
      return {data, missing:[...missing]};
    }
    const numbers = Array.from({ length: 11 }, (_, i) => i + 1);
    const sum = a => a.reduce((v, n) => v + n, 0);
    const rival = (s, d) => d.dark.rivals[s.rival];
    const phase = (s, d) => rival(s, d).phases[s.phase];
    function random(s) {
      let x = s.rngState;
      x ^= x << 13; x ^= x >>> 17; x ^= x << 5;
      s.rngState = x >>> 0;
      return s.rngState / 4294967296;
    }
    function shuffle(s, list) {
      for (let i = list.length - 1; i > 0; i--) {
        const j = Math.floor(random(s) * (i + 1));
        [list[i], list[j]] = [list[j], list[i]];
      }
      return list;
    }
    function drawSkill(s, side) {
      const pile = s.piles[side];
      if (!pile.length) {
        pile.push(...shuffle(s, s.discards[side].splice(0)));
      }
      return pile.pop();
    }
    function deal(s, d) {
      const deck = shuffle(s, numbers.slice());
      Object.assign(s, { stage: 'order', phase: Math.min(s.weakBreakCount, 2), deck, player: deck.splice(0, 2), dealer: deck.splice(0, 2),
        dealerHidden: true, lastRound: null, enemyStood: false, playerStood: false, first: -1, turn: -1,
        force: [false, false], known: [[], []], locked: [[], []], choices: [], selected: [], queue: [], log: [], arrangement: [] });
      s.confidence = s.armor;
      s.weakExposed = s.bonus;
      if (s.battle) return newHand(s,d);
      s.bought = rival(s,d).buy && !s.bonus && !s.hands[1].length && s.bossChips >= 2*d.rules.bet;
      if (s.bought) {
        s.bossChips -= d.rules.bet;
        s.hands[1].push(drawSkill(s, 1));
      }
    }
    function start(d, seed, id = 0) {
      const r = d.dark.rivals[id];
      const s = { rival: id, rngState: (seed >>> 0) || ((Math.random() * 4294967296) >>> 0) || 1,
        status: 'playing', chips: d.rules.startChips, hp: d.dark.hp, bossChips: r.chips, bossHp: r.hp,
        armor: r.phases[0].armor, weakBreakCount: 0, weakBroken: false, bonus: false,
        roundsPlayed: 0, wins: 0, losses: 0, pushes: 0, blackjacks: 0, hands: [[], []],
        piles: [[], []], discards: [[0,1,2,3,0,1,2,3], [0,1,2,3,0,1,2,3]] };
      if (d.dark.battle) {
        Object.assign(s,{phase:0,bet:d.rules.bet,player:[],dealer:[],log:[],playerArmor:d.dark.armor??1,confidence:s.armor});
        return openBattle(s,d);
      }
      for (const side of [0, 1]) s.hands[side].push(drawSkill(s, side));
      deal(s, d);
      return s;
    }

    // 每幕公开出千次数。普通出千耗尽后，只有带买招特性的对手能花筹码续招。
    const tricks = {
      crown: { name:'王室加点', rules:[1,2,3].map(n=>'她没爆牌就加 '+n+' 点，最多加到 21。'), counter:'用禁言令封住，或者用强制续牌逼她爆牌。' },
      draw: { name:'神抽', rules:['她首次要牌时，从牌顶两张中挑最接近 21 的安全牌。','她首次要牌时，从整副牌里挑最接近 21 的安全牌。','她每次要牌都能从整副牌里挑最接近 21 的安全牌。'], counter:'禁言令或强制续牌都能打断神抽。' },
      guard: { name:'假平局', rules:[19,20,21].map(n=>'你不到 '+n+' 点，即使赢了也只算平局。'), counter:'用禁言令取消，或用透视洗牌凑高点。' },
      trap: { name:'强塞大牌', rules:['牌顶两张','牌顶四张','整副剩余牌'].map(n=>'你必须先抽走'+n+'中最大的一张。'), counter:'禁言能取消。透视可以改成抽你排好的第一张。' },
      rest: { name:'出千耗尽', rules:Array(3).fill('她只能正常要牌，趁现在反攻。'), counter:'' }
    };
    const decks = [
      {name:'均衡', counts:[2,2,2,2], hint:'四种技能各两张'},
      {name:'控牌', counts:[2,4,1,1], hint:'透视找 21 点'},
      {name:'强攻', counts:[1,1,3,3], hint:'铅块配强制续牌'}
    ];
    function openBattle(s,d) {
      s.battle = true;
      s.yieldCost = Math.ceil(s.bet/2);
      s.charges = phase(s,d).charges;
      s.stage = 'brief';
      s.build = decks[0].counts.slice();
      s.hands=[[],[]]; s.piles=[[],[]]; s.discards=[[],[]];
      return s;
    }
    function newHand(s,d) {
      const f=phase(s,d);
      if (s.phase !== s.previousPhase) s.charges=f.charges;
      s.previousPhase=s.phase;
      s.bought = !s.weakBroken && !s.charges && rival(s,d).buy && s.bossChips >= 2*d.rules.bet;
      if (s.bought) { s.bossChips-=d.rules.bet; s.charges=1; }
      s.intent=s.charges ? f.trick : 'rest';
      s.peek=false;
      s.active=s.intent;
      s.stage='plan';
      s.first=1;
      s.forcedMax=false;
      s.spent=false;
      if (s.hands[0].length < 3 && s.piles[0].length) s.hands[0].push(s.piles[0].pop());
      if (s.bought) s.log.push('对手支付 '+d.rules.bet+' 筹码，额外出千一次');
      s.log.push(tricks[s.intent].name+' · '+tricks[s.intent].rules[s.phase]);
    }
    function spend(s) {
      if (s.spent) return;
      s.spent=true;
      s.charges=Math.max(0,s.charges-1);
    }
    function battleActions(s) {
      const ids=[0,1,2,3];
      if (s.stage==='brief') {
        const count=sum(s.build);
        return decks.map((_,i)=>'build'+i).concat(
          ids.filter(i=>s.build[i]>0).map(i=>'minus'+i),
          ids.filter(i=>count<8 && s.build[i]<(i===0?2:4)).map(i=>'plus'+i),
          count===8?['begin']:[]);
      }
      if (s.stage==='reserve') return [...new Set(s.piles[0])].map(k=>'reserve'+k).concat('back');
      if (s.stage==='yield') return ['pay','back'];
      if (s.stage==='plan' && s.chips>=s.yieldCost) return ['yield'];
      return [];
    }
    function concede(s,id) {
      spend(s);
      s.roundsPlayed++; s.losses++; s.chips -= s.yieldCost;
      s.bonus=false; s.weakExposed=false;
      const effects=['筹码 −'+s.yieldCost];
      if (id!==undefined) {
        s.hands[0].push(...s.piles[0].splice(s.piles[0].indexOf(id),1));
        effects.push('拿到'+skills[id].name);
      }
      if (s.intent!=='rest') effects.push('耗掉一次'+tricks[s.intent].name);
      s.selected=[]; s.dealerHidden=false;
      s.lastRound={kind:'lose',conceded:true,text:effects.join('　')};
      s.stage='roundOver';
      s.log.push('主动让局 · '+s.lastRound.text);
    }
    function actBattle(s,d,action) {
      const i=Number(action.slice(-1));
      if (action==='begin') {
        const pool=s.build.flatMap((n,id)=>Array(n).fill(id));
        s.piles[0]=shuffle(s,pool);
        deal(s,d);
      } else if (action.startsWith('build')) s.build=decks[i].counts.slice();
      else if (action.startsWith('plus')) s.build[i]++;
      else if (action.startsWith('minus')) s.build[i]--;
      else if (action==='yield') s.stage=s.piles[0].length && s.hands[0].length<3 ? 'reserve' : 'yield';
      else if (action==='back') s.stage='plan';
      else if (action.startsWith('reserve')) concede(s,i);
      else if (action==='pay') concede(s);
    }
    function launchBattle(s,d) {
      spend(s);
      const use=s.locked[0];
      if (use.includes(0)) {
        s.active='rest';
        s.log.push('禁言令生效，本局出千取消');
      }
      s.first=use.includes(1) && !use.includes(3) ? 0 : 1;
      if (s.active==='trap') {
        s.first=0;
        s.force[0]=true;
        s.forcedMax=!use.includes(1);
        s.log.push(s.forcedMax?'你必须摸走最大的牌':'透视破解了最大牌，仍需先摸一张');
      }
      if (s.active==='draw' && use.includes(3)) {
        s.active='rest';
        s.log.push('强制续牌打断神抽，对手必须抽公共顶牌');
      }
      s.queue=use.filter(id=>id!==0).sort((a,b)=>a-b).map(id=>({side:0,id}));
      resolve(s,d);
    }
    function respond(s,d) {
      // 只有明示的神抽可检索真实牌堆。其余决定只使用己方牌和对手明牌。
      if (s.active==='draw' && (s.phase===2 || s.dealer.length===2)) {
        const room=21-sum(s.dealer);
        const pool=s.phase===0?s.deck.slice(0,2):s.deck;
        const best=Math.max(0,...pool.filter(n=>n<=room));
        if (best) {
          s.deck.unshift(...s.deck.splice(s.deck.indexOf(best),1));
          s.log.push('神抽取走 '+best+' 点');
          s.known[0]=[];
        }
        take(s,d,!!best);
      } else take(s,d,s.force[1] || wantsCard(view(s,d)));
    }

    // 只传入对手看得到的数据。手牌第一张是暗牌，不把真实余堆、玩家选牌或随机种子交给决策函数。
    function view(s, d) {
      return { own: s.dealer.slice(), up: s.player.slice(1), stood: s.playerStood, top: s.known[1].slice(),
        first: s.first, persona: {...phase(s, d)}, bonus: s.bonus };
    }
    function preference(v, k) {
      const score = sum(v.own);
      return [4, score <= 18 ? 6 : 2, v.first === 0 ? 3 : 1, v.up[0] >= 8 ? 7 : 2][k];
    }
    function think(v, cards, roll) {
      const order = cards.slice().sort((a,b) => preference(v,b) - preference(v,a));
      const use = [];
      if (order.includes(2) && order.includes(3) && v.first === 0 && v.up[0] >= 7) order.splice(0, order.length, 3, 2);
      for (const n of order) {
        if (use.includes(n) || (use.length && (v.bonus || roll >= v.persona.risk))) continue;
        if (v.persona.risk < 80 && n === 2 && v.first === 1 && sum(v.own) < v.persona.stand) continue;
        if (v.persona.risk < 80 && n === 3 && v.up[0] < 5) continue;
        use.push(n);
        if (use.length === 2) break;
      }
      return use;
    }
    function wantsCard(v) {
      const score = sum(v.own), shown = sum(v.up);
      if (score >= 21 || shown >= 21) return false;
      const possible = numbers.filter(n => !v.own.includes(n) && !v.up.includes(n) && !v.top.includes(n));
      const other = possible.map(n => n + shown).filter(n => n <= 21);
      if (v.stood && other.every(n => n < score)) return false;
      if (v.top.length) return score + v.top[0] <= 21;
      if (v.stood && other.length === possible.length && other.every(n => n > score)) return true;
      return score < v.persona.stand;
    }
    function orderSkills(s, d, side) {
      s.first = side;
      const enemy = s.hands[1], v = view(s, d);
      const options = [drawSkill(s, 1)];
      if (side === 1) options.push(drawSkill(s, 1));
      options.sort((a,b) => preference(v,b) - preference(v,a));
      enemy.push(options.shift());
      s.discards[1].push(...options);
      if (enemy.length > 3) {
        enemy.sort((a,b) => preference(v,b) - preference(v,a));
        s.discards[1].push(enemy.pop());
      }
      s.locked[1] = think(v, enemy, random(s) * 100);
      s.choices = [drawSkill(s, 0)];
      if (side === 0) {
        s.choices.push(drawSkill(s, 0));
        s.stage = 'pick';
      } else keep(s, 0);
    }
    function keep(s, index) {
      s.hands[0].push(s.choices.splice(index, 1)[0]);
      s.discards[0].push(...s.choices.splice(0));
      s.stage = s.hands[0].length > 3 ? 'discard' : 'plan';
    }
    function commit(s, d) {
      s.locked[0] = s.selected.map(i => s.hands[0][i]);
      for (const side of [0,1]) {
        const ids = s.locked[side];
        for (const id of ids) {
          const hand = s.hands[side];
          s.discards[side].push(...hand.splice(hand.indexOf(id), 1));
        }
        if (!s.battle || !side) s.log.push((side ? '对手' : '你') + (ids.length === 2 ? '过载' : '') + ' · ' + (ids.map(i => skills[i].name).join('＋') || '空过'));
      }
      if (s.battle) return launchBattle(s,d);
      const muted = s.locked.map(a => a.includes(0));
      const clash = muted[0] && muted[1];
      if (clash) s.log.push('双方禁言抵消');
      else if (muted.some(Boolean)) s.log.push((muted[0] ? '对手' : '你') + '被禁言，过载风险保留');
      if (s.bought) s.log.push('对手花 ' + d.rules.bet + ' 枚筹码补牌');
      for (const side of [s.first, 1 - s.first]) {
        if (!clash && muted[1 - side]) continue;
        for (const id of s.locked[side]) if (id !== 0) s.queue.push({side, id});
      }
      s.queue.sort((a,b) => skills[b.id].p - skills[a.id].p);
      resolve(s, d);
    }
    function rearrange(s, side, top) {
      s.deck.splice(0, top.length, ...top);
      s.known[side] = top.slice();
      s.known[1 - side] = [];
    }
    function resolve(s, d) {
      while (s.queue.length) {
        const {side, id} = s.queue.shift();
        const actor = side ? '对手' : '你';
        if (id === 1) {
          const top = s.deck.slice(0, 3);
          s.log.push(actor + '重排堆顶');
          if (!side) { s.arrangement = top; s.stage = 'scry'; return; }
          const own = sum(s.dealer);
          const value = n => own + n <= 21 ? own + n : -n;
          top.sort((a,b) => s.first === 1 ? value(b) - value(a) : b - a);
          rearrange(s, side, top);
        } else if (id === 2) {
          s.log.push(actor + '将顶两张中较大的置顶');
          if (s.deck[0] < s.deck[1]) [s.deck[0], s.deck[1]] = [s.deck[1], s.deck[0]];
          for (const top of s.known) if (top.length >= 2 && top[0] < top[1]) [top[0], top[1]] = [top[1], top[0]];
        } else if (id === 3) {
          s.log.push((side ? '你' : '对手') + '必须续牌');
          s.force[1 - side] = true;
        }
      }
      s.turn = s.first;
      s.stage = 'turn';
    }
    function settle(s, d) {
      const a = sum(s.player), raw = sum(s.dealer);
      const b = s.active==='crown' && raw<=21 ? Math.min(21,raw+s.phase+1) : raw;
      if (b!==raw) s.log.push('王室加点 · '+raw+' → '+b+' 点');
      const delta = (a > 21 ? 0 : a) - (b > 21 ? 0 : b);
      const kind = delta === 0 ? 'push' : delta > 0 ? 'win' : 'lose';
      s.stage = 'roundOver'; s.dealerHidden = false; s.roundsPlayed++;
      s.lastRound = { kind, player: a, dealer: b, text: '平局，不扣筹码' };
      if (s.active==='guard' && delta>0 && a<19+s.phase) {
        s.pushes++; s.lastRound.kind='push'; s.lastRound.text='假平局生效 · 你没凑到 '+(19+s.phase)+' 点，胜局改平';
        s.log.push(s.lastRound.text);
        return;
      }
      if (!delta) { s.pushes++; return; }
      const won = delta > 0;
      if (won) s.wins++; else s.losses++;
      const overloaded = s.locked[won && !s.battle ? 1 : 0].length === 2;
      const cost = d.rules.bet * (overloaded ? 2 : 1);
      const bank = won ? 'bossChips' : 'chips';
      const paid = Math.min(s[bank], cost);
      s[bank] -= paid;
      const burst = s.bonus && won;
      const damage = Math.ceil((cost - paid) / d.rules.bet) * (burst ? 2 : 1);
      const details = [];
      if (paid) details.push('筹码 −' + paid);
      s.bonus = false;
      const shield = won ? 'armor' : 'playerArmor';
      if (damage && s[shield] > 0) {
        details.push((s.battle ? '护甲 −' : '心防 −') + Math.min(s[shield], damage));
        s[shield] = Math.max(0, s[shield] - damage);
        if (won && !s.armor) {
          s.weakBreakCount++;
          s.bonus = true;
          s.weakBroken = s.weakBreakCount === 3;
          s.armor = s.weakBroken ? 0 : rival(s,d).phases[s.weakBreakCount].armor;
          details.push(s.weakBroken ? (s.battle ? '护甲全破' : '心防全破') : s.battle ? '阶段 '+s.weakBreakCount+' 突破' : '击破第 ' + s.weakBreakCount + ' 幕');
        }
      } else if (damage) {
        const hp = won ? 'bossHp' : 'hp';
        details.push('生命 −' + Math.min(s[hp], damage));
        s[hp] = Math.max(0, s[hp] - damage);
      }
      s.confidence = s.armor;
      s.weakExposed = s.bonus;
      s.lastRound.text = (overloaded ? '过载双倍 · ' : '') + (won ? '对手' : '你') + (burst ? '易伤 ' : '') + ' · ' + details.join('  ');
      if (!s.hp || !s.bossHp) {
        s.status = won ? 'won' : 'lost';
        s.endReason = 'hp';
      }
    }
    function take(s, d, hit) {
      const side = s.turn;
      if (hit) {
        if (!side && s.forcedMax) {
          const pool=s.deck.slice(0,[2,4,11][s.phase]);
          s.deck.unshift(...s.deck.splice(s.deck.indexOf(Math.max(...pool)),1));
          s.log.push('强塞大牌生效'); s.forcedMax=false;
        }
        const card = s.deck.shift();
        (side ? s.dealer : s.player).push(card);
        for (const top of s.known) top.shift();
        s.log.push((side ? '对手' : '你') + (s.force[side] ? '被迫要牌' : '要牌') + ' ＋' + card);
        s.force[side] = false;
      } else {
        if (side) s.enemyStood = true; else s.playerStood = true;
        s.log.push((side ? '对手' : '你') + '停牌');
      }
      if (!s.deck.length || (s.playerStood && s.enemyStood)) settle(s, d);
      else if (!(side ? s.playerStood : s.enemyStood)) s.turn = 1 - side;
    }
    function actions(s) {
      if(s.momentum)return momentum.actions(s);
      if (s.status !== 'playing') return ['leave'];
      if (s.battle && ['brief','reserve','yield'].includes(s.stage)) return battleActions(s);
      const slots = (name, cards) => cards.map((_, i) => name + i);
      switch (s.stage) {
        case 'order': return ['first', 'second'];
        case 'pick': return slots('pick', s.choices);
        case 'discard': return slots('drop', s.hands[0]);
        case 'plan': return slots('slot', s.hands[0]).filter((_,i) => s.selected.includes(i) ||
          (s.selected.length < 2 && !s.selected.some(j => s.hands[0][j] === s.hands[0][i]))).concat('commit',s.battle ? battleActions(s) : []);
        case 'scry': return [...slots('move', s.arrangement), 'confirm'];
        case 'turn': return s.turn ? ['respond'] : [sum(s.player) < 21 || s.force[0] ? 'hit' : '', !s.force[0] ? 'stand' : ''].filter(Boolean);
        case 'roundOver': return ['next'];
        default: return [];
      }
    }
    function play(s, d, action) {
      if(s.momentum)return momentum.play(s,action);
      if (action === 'forfeit' && s.status === 'playing') {
        s.status = 'aborted'; s.endReason = 'forfeit'; s.gaveUp = true;
        return { ok: true, exit: true };
      }
      if (!actions(s).includes(action)) return { ok: false, error: '当前不能执行此操作' };
      if (s.battle && battleActions(s).includes(action)) { actBattle(s,d,action); return {ok:true,action}; }
      const i = Number(action.slice(-1));
      if (action === 'leave') return { ok: true, exit: true };
      if (s.stage === 'order') orderSkills(s, d, action === 'first' ? 0 : 1);
      else if (s.stage === 'pick') keep(s, i);
      else if (s.stage === 'discard') { s.discards[0].push(...s.hands[0].splice(i, 1)); s.stage = 'plan'; }
      else if (s.stage === 'plan') {
        if (action === 'commit') commit(s,d);
        else if (s.selected.includes(i)) s.selected.splice(s.selected.indexOf(i), 1);
        else s.selected.push(i);
      } else if (s.stage === 'scry') {
        if (action === 'confirm') { rearrange(s, 0, s.arrangement); s.arrangement = []; resolve(s, d); }
        else s.arrangement.unshift(...s.arrangement.splice(i, 1));
      } else if (s.stage === 'turn') {
        if (s.turn) respond(s,d); else take(s,d,action==='hit');
      }
      else if (s.stage === 'roundOver') deal(s, d);
      return { ok: true, action };
    }
    // 蓄势对决和暗牌 21 点共享宿主、资源与导出路径，牌局状态相互独立。
    function createMomentum() {
      const playerMax=80;
      const talents = [
        ['完美主义','生命高于 80% 时，伤害 +30%。'],
        ['绝境反击','生命低于 30% 时，伤害 +50%。'],
        ['血色契约','造成实际伤害的 20% 转为生命。'],
        ['钢铁意志','每轮开始获得 4 点临时护甲。'],
        ['以小博大','打出 1～4 获胜时，伤害 +10。'],
        ['乘胜追击','从第 2 次连胜起，每次多打 3，最多加 9。'],
        ['运筹帷幄','首轮可看暗牌，用后隔一轮恢复。'],
        ['厚积薄发','不用技能每手蓄 2 点，最多 12。用技能赢时释放。'],
        ['逆转命运','本场首次受到致命伤害时保留 1 点生命。'],
        ['豪赌','蓄势变为 3 倍。蓄势失败额外失去 5 生命。']
      ];
      const arts = [
        ['透视','看穿本轮<br>全部暗牌',1],
        ['禁言令','本轮封住出千<br>换牌也还原',0],
        ['沉重铅块','她比点 −3<br>同点你赢',2],
        ['换牌','选中的牌换成<br>余堆顶二取大',3],
        ['坚守','本轮护甲<br>增加 10',4],
        ['急救','立即恢复<br>8 点生命',5],
        ['利刃','这手取胜<br>伤害增加 6',6]
      ];
      const types = [
        ['均衡',[0,8],[2,1,1,1,1,1,1]],
        ['看牌蓄势',[6,9],[1,2,2,1,0,0,2]],
        ['守势反击',[2,3],[1,1,1,1,2,2,0]]
      ];
      const acts = [
        ['袖中王牌','第三手把暗牌与袖中牌里较大的打出。','看清前两张，最后一张可是秘密。'],
        ['黑色帷幕','每轮新发的第二张也盖住。保留换牌，伤害 +3。','连第二张也能猜中吗？'],
        ['女王终局','两暗换牌，蓄势 ×3。增伤每轮再加 2。','最后一局，我可不会手软。']
      ];
      const boosts = [
        [['喘息','立即回复 32 点生命。'],['护符','每轮开始多 3 点临时护甲。'],['暗刺','赢下第三手时伤害 +5。']],
        [['再起','回复 26 点生命，下一手额外带 10 点护甲。'],['决心','所有胜牌伤害 +2。'],['孤注','第三手打出蓄势时再加 14 点伤害。']]
      ];
      const has=(s,id)=>s.talents.includes(id);
      const hasUp=(s,id)=>s.upgrades.includes(id);
      const mult=s=>has(s,9)?3:2;
      const cmp=(x,y,lead=false)=>x===1&&y===11 ? true : x===11&&y===1 ? false : lead?x>=y-3:x>y;
      function preset(s,n) {
        s.talents=types[n][1].slice();s.build=types[n][2].slice();
      }
      function startGame(d,seed,old) {
        const s={momentum:true,battle:true,rival:0,status:'playing',stage:'setup',phase:0,
          rngState:(seed>>>0)||Math.floor(Math.random()*4294967295)||1,
          hp:playerMax,maxHp:playerMax,bossHp:360,maxBoss:360,armor:0,chips:d.rules.startChips,bossChips:0,
          player:[],dealer:[],deck:[],pool:[],discard:[],skills:[],upgrades:[],log:[],
          round:0,roundsPlayed:0,wins:0,losses:0,pushes:0,blackjacks:0,weakBreakCount:0,
          streak:0,focus:0,revived:false,eyeRound:1,step:0,peak:0,history:[]};
        if(old){s.talents=old.talents.slice();s.build=old.build.slice();}
        else preset(s,0);
        return s;
      }
      // 演练使用独立牌局，不洗正式对局的两副牌，也不消耗玩家已选的构筑。
      function practice(d) {
        const s=startGame(d,1);
        Object.assign(s,{practice:true,round:1,talents:[],skills:[0],build:[1,0,0,0,0,0,0],
          player:[5,9,10],dealer:[3,7,6],sleeve:8,deck:[1,2,4,11],veil:false,open:false,
          muted:false,used:[],enemyBank:0,bank:0});
        ready(s);
        return s;
      }
      function refill(s) {
        if(s.skills.length>=3)return;
        if(!s.pool.length)s.pool=shuffle(s,s.discard.splice(0));
        if(s.pool.length)s.skills.push(s.pool.pop());
      }
      function freshRound(s){
        s.round++;
        s.veil=s.phase>=1;
        if(s.phase===2)s.heat=Math.min(s.heat+2,15);
        const pack=shuffle(s,numbers.slice());
        s.player=pack.splice(0,3);s.dealer=pack.splice(0,3);
        s.sleeve=pack.shift();s.deck=pack;
        s.step=0;s.open=false;s.muted=false;s.used=[];s.enemyBank=0;s.bank=0;
        s.armor=(has(s,3)?4:0)+(hasUp(s,1)?3:0);
        refill(s);
        ready(s);
      }
      function ready(s){
        s.pick=s.player.findIndex((_,i)=>!s.used.includes(i));
        if(s.step<2)s.pick=-1;
        s.art=-1;s.stage='play';s.lastRound=null;s.log=[];
      }
      function face(s,i){
        return i===2&&!s.muted?Math.max(s.dealer[2],s.sleeve):s.dealer[i];
      }
      const covered=(s,i)=>!s.open&&(i===2||i===1&&s.veil&&!s.muted);
      const eyeReady=s=>has(s,6)&&s.round>=s.eyeRound&&!s.open&&covered(s,2);
      const canCast=(s,id)=>s.art<0&&!(id===0&&s.open||id===1&&s.muted||id===3&&s.pick<0||id===5&&s.hp>=s.maxHp);
      function options(s){
        if(s.status!=='playing')return [];
        const indexed=(prefix,list,fn=()=>true)=>list.flatMap((x,i)=>fn(x,i)?[prefix+i]:[]);
        switch(s.stage){
          case 'setup': {
            const total=sum(s.build),n=s.talents.length;
            return indexed('kit',types).concat(indexed('trait',talents,(_,i)=>has(s,i)||n<2),
              indexed('add',s.build,x=>total<8&&x<2),indexed('cut',s.build,x=>x>0),
              total===8&&n===2?['fight']:[]);
          }
          case 'play':
            if(s.practice){
              if(s.step===1&&!s.open)return ['cast0'];
              return s.pick<0?['num'+s.step]:['reveal'];
            }
            return indexed('num',s.player,(_,i)=>!s.used.includes(i))
              .concat(indexed('cast',s.skills,x=>canCast(s,x)),eyeReady(s)?['eye']:[],s.pick>=0?['reveal']:[]);
          case 'press':return ['strike','store'];
          case 'result':return s.practice&&s.step===2?[]:['continue'];
          case 'upgrade':return indexed('gift',boosts[s.phase]);
          default:return [];
        }
      }
      function heal(s,amount) {
        const add=Math.min(amount,s.maxHp-s.hp);
        s.hp+=add;
        return add;
      }
      function cast(s,index){
        const id=s.skills.splice(index,1)[0];
        s.discard.push(id);s.art=id;
        let note=arts[id][0];
        if(id===0)s.open=true;
        if(id===1)s.muted=true;
        if(id===3){
          const a=s.deck[0]>s.deck[1]?0:1;
          note+='　'+s.player[s.pick]+' → '+s.deck[a];
          [s.player[s.pick],s.deck[a]]=[s.deck[a],s.player[s.pick]];
        }
        if(id===4)s.armor+=10;
        if(id===5)note+='　生命 +'+heal(s,8);
        s.log.push(note);
      }
      function attack(s,win,card) {
        const base=card===1&&(!win||face(s,s.step)===11)?11:card;
        const bonus=[];
        let scale=0;
        const add=(name,n)=>{if(n)bonus.push([name,n]);};
        if(win){
          if(has(s,4)&&card<=4)add('小牌',10);
          if(has(s,5))add('连胜',Math.min(s.streak*3,9));
          if(has(s,7)&&s.art>=0)add('积蓄',s.focus);
          if(s.art===6)add('利刃',6);
          if(s.step===2&&hasUp(s,2))add('暗刺',5);
          if(hasUp(s,4))add('决心',2);
          if(has(s,0)&&s.hp>s.maxHp*.8)scale=30;
          if(has(s,1)&&s.hp<s.maxHp*.3)scale=50;
        }else if(!s.muted)add('出千',[0,3,s.heat][s.phase]);
        const single=Math.round((base+sum(bonus.map(x=>x[1])))*(100+scale)/100);
        const charge=win?s.bank:s.enemyBank;
        const extra=win&&charge&&hasUp(s,5)?14:0;
        return {base,bonus,scale,single,charge,extra,total:single+charge+extra};
      }
      // 只按已经锁定的己方第三张与公开血量作蓄势判断。
      function willStore(last,damage,playerHp,shield,phase) {
        return damage<playerHp+shield && last>=[8,7,6][phase];
      }
      function reveal(s) {
        const x=s.player[s.pick],y=face(s,s.step);
        const win=cmp(x,y,s.art===2);
        const hit=attack(s,win,win?x:y);
        s.duel={x,y,win,hit};
        if(s.step===1&&win){s.stage='press';return;}
        const hold=s.step===1&&!win&&willStore(face(s,2),hit.total,s.hp,s.armor,s.muted?0:s.phase);
        settleHand(s,hold);
      }
      function settleHand(s,hold) {
        const {win,x,y,hit}=s.duel;
        const boost=win?mult(s):s.phase===2&&!s.muted?3:2;
        const wager=hold?hit.single*boost:0;
        const damage=hold?0:hit.total;
        const block=win?0:Math.min(s.armor,damage);
        const penalty=!win&&s.bank&&has(s,9)?5:0;
        const prevHp=s.hp,prevBoss=s.bossHp;
        const effects=[];
        if(win){
          s.wins++;s.streak++;s.bank=wager;
          s.bossHp=Math.max(0,s.bossHp-damage);
          s.peak=Math.max(s.peak,damage);
          if(has(s,2)&&damage){
            const regain=heal(s,Math.floor((prevBoss-s.bossHp)/5));
            if(regain)effects.push('吸血 +'+regain);
          }
          if(s.enemyBank)effects.push('击碎她的蓄势');
          s.enemyBank=0;
        }else{
          s.losses++;s.streak=0;s.enemyBank=wager;
          s.armor-=block;
          if(block)effects.push('护甲挡 '+block);
          if(s.bank)effects.push('蓄势落空');
          if(penalty)effects.push('豪赌 −5');
          s.bank=0;
          s.hp=Math.max(0,s.hp-damage+block-penalty);
          if(!s.hp&&has(s,8)&&!s.revived){
            s.revived=true;s.hp=1;effects.push('逆转命运');
          }
        }
        if(has(s,7)){
          if(s.art<0)s.focus=Math.min(12,s.focus+2);
          else if(win)s.focus=0;
        }
        s.roundsPlayed++;s.used.push(s.pick);
        s.weakBreakCount=s.bossHp<=0?3:s.bossHp<=120?2:s.bossHp<=240?1:0;
        s.weakBroken=s.weakBreakCount===3;
        const kind=win?'win':'lose';
        if(!s.hp||!s.bossHp){s.status=win?'won':'lost';s.endReason='hp';}
        const text=hold?(win?'你':'她')+'蓄势 +'+wager:
          win?'她的生命 −'+(prevBoss-s.bossHp):'你的生命 −'+(prevHp-s.hp);
        s.lastRound={kind,text,damage,block,penalty,hold,wager,effects,prevHp,prevBoss};
        // 比点已锁定后才把换走的原牌交给演出。透视提前显示的始终是最终出牌。
        const exchange=s.step===2&&y!==s.dealer[2]?{from:s.dealer[2],to:y}:null;
        s.lastRound.exchange=exchange;
        const swap=exchange?'　袖中王牌 · 暗牌 '+exchange.from+' → 袖中牌 '+exchange.to:'';
        const detail=hit.base+hit.bonus.map(([name,n])=>'＋'+name+n).join('')+(hit.scale?'　增伤 '+hit.scale+'%':'')+
          (hit.charge?'　蓄势 +'+hit.charge:'')+(hit.extra?'　孤注 +'+hit.extra:'');
        const line='第 '+s.roundsPlayed+' 手　你 '+x+' / 她 '+y+swap+'　'+text+'　'+detail;
        s.history.unshift([line,...s.log,...effects].join(' · '));
        s.lastRound.detail=detail;s.lastRound.swap=swap;
        s.stage='result';
      }
      function advance(s){
        if(s.step===2)freshRound(s);
        else {s.step++;ready(s);}
      }
      function act(s,key){
        if(key==='forfeit'&&s.status==='playing'){s.status='aborted';s.gaveUp=true;return {ok:true,exit:true};}
        if(!options(s).includes(key))return {ok:false,error:'现在不能执行此操作'};
        const i=Number(key.slice(-1));
        if(key.startsWith('kit'))preset(s,i);
        else if(key.startsWith('trait'))s.talents=has(s,i)?s.talents.filter(x=>x!==i):s.talents.concat(i);
        else if(key.startsWith('cut'))s.build[i]--;
        else if(key.startsWith('add'))s.build[i]++;
        else if(key==='fight'){
          s.pool=shuffle(s,s.build.flatMap((n,k)=>Array(n).fill(k)));
          freshRound(s);
        }else if(key.startsWith('num'))s.pick=i;
        else if(key.startsWith('cast'))cast(s,i);
        else if(key==='eye'){s.eyeRound=s.round+2;s.open=true;s.log.push('运筹帷幄 · 看穿暗牌');}
        else if(key==='reveal')reveal(s);
        else if(key==='strike'||key==='store')settleHand(s,key==='store');
        else if(key==='continue'){
          if(s.weakBreakCount>s.phase)s.stage='upgrade';
          else advance(s);
        }else if(key.startsWith('gift')){
          const id=s.phase*3+i;
          s.upgrades.push(id);
          if(id===0)heal(s,32);
          if(id===3)heal(s,26);
          s.phase++;
          if(s.phase===2)s.heat=s.step===2?1:3;
          if(s.phase===s.weakBreakCount)advance(s);
          if(id===3)s.armor+=10;
        }
        return {ok:true,action:key};
      }
      return {start:startGame,practice,play:act,actions:options,face,covered,attack,cmp,mult,has,eyeReady,talents,arts,types,acts,boosts,playerMax};
    }
    const momentum=createMomentum();
    function momentumBoard(s,d,img,popup,exit,prefs) {
      const g=momentum,legal=g.actions(s),can=k=>legal.includes(k);
      const practice=!!s.practice, hints=practice||prefs.hints;
      const finished=practice&&s.stage==='result'&&s.step===2;
      const f=phase(s,d),act=g.acts[s.phase],setup=s.stage==='setup',end=s.status!=='playing';
      const tag=(key,label,cls='')=>button(key,label,'',cls,!can(key));
      const btn=(key,label)=>button(key,label,'','quiet');
      const symbols=['♛','⚔','♥','◆','♣','✦','◉','✧','♠','♦'];
      const signs=emblems.concat([
        '<path d="M32 6 54 14V31Q51 49 32 58 13 49 10 31V14ZM32 15V48"/>',
        '<path d="M32 55 9 32C-4 12 20 2 32 19 44 2 68 12 55 32Z M32 23V39M24 31H40"/>',
        '<path d="M12 54 26 40M12 32 32 52M20 34 44 10 56 8 54 20 30 44Z M29 35 48 16"/>'
      ]);
      const glyph=id=>`<svg viewBox="0 0 64 64" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">${signs[g.arts[id][2]]}</svg>`;
      function life(boss){
        const hp=boss?s.bossHp:s.hp,max=boss?s.maxBoss:s.maxHp;
        return `<div class="mlife ${boss?'rival':'mine'}"><div class="mline"><b>${boss?esc(f.name):'你'} </b>${boss?`<small>阶段 ${s.phase+1} / 3</small>`:`<small>护甲 ${s.armor}</small>`}<span class="sp"></span><strong>${hp}</strong> / ${max}</div>
          <div class="mtrack" role="meter" aria-label="${boss?'对手':'玩家'}生命" aria-valuemin="0" aria-valuemax="${max}" aria-valuenow="${hp}"><i style="width:${hp/max*100}%"></i></div></div>`;
      }
      const active=(id)=>{
        if(id===0)return s.hp>s.maxHp*.8?'已生效':'';
        if(id===1)return s.hp<s.maxHp*.3?'已生效':'';
        if(id===5)return s.streak+' 连胜';
        if(id===7)return '积蓄 '+s.focus;
        if(id===8)return s.revived?'已用':'可用';
        if(id===6)return s.eyeRound>s.round?'冷却':'就绪';
        return '';
      };
      function setupBoard(){
        const total=sum(s.build),ready=can('fight');
        const kits=g.types.map(([name,t,b],i)=>button('kit'+i,name,'',b.join()===s.build.join()&&t.every(x=>g.has(s,x))?'chosen':'')).join('');
        return `<div class="msetup">
          <div class="mline"><h2>战前准备</h2><span>选 2 项被动，带 8 张技能</span><div class="sp"></div><small>快速配装</small>${kits}</div>
          <div class="mload"><div class="mtal"><div class="mline"><h3>被动　${s.talents.length} / 2</h3>${btn('traits','更换被动')}</div>
          ${[0,1].map(i=>{const id=s.talents[i];return `<button class="mtile" data-key="traits">${id==null?'＋ 选择被动':`<i>${symbols[id]}</i><div><b>${g.talents[id][0]}</b><p>${g.talents[id][1]}</p></div>`}</button>`;}).join('')}</div>
          <div class="mbuild"><div class="mline"><h3>技能　${total} / 8</h3><small>先减再加，每种最多 2 张</small></div><div class="marts">${g.arts.map(([name,text],id)=>
            `<div class="mart m${id} ${s.build[id]?'':'zero'}">${glyph(id)}<b>${name}</b><p>${text}</p><div class="inc"><button data-key="cut${id}" aria-label="减少${name}" ${can('cut'+id)?'':'disabled'}>−</button><strong>${s.build[id]}</strong><button data-key="add${id}" aria-label="增加${name}" ${can('add'+id)?'':'disabled'}>＋</button></div></div>`).join('')}</div></div></div>
          <div class="mline mstart"><div><b>你 ${s.maxHp} 血　对手 ${s.maxBoss} 血</b>　每轮各出三张，先打空对方生命获胜。<br>第一次玩？跟着提示练三手。练习不消耗你选好的牌。</div>
          ${button('practice','新手教学','跟玩三手 · 练习蓄势','lesson-start')}
          ${tag('fight',ready?'开始挑战　›':s.talents.length<2?'还差 '+(2-s.talents.length)+' 项被动':'还差 '+(8-total)+' 张技能','primary')}</div>
        </div>`;
      }
      const resolved=s.stage==='result'||s.stage==='press'||s.stage==='upgrade';
      const unknown=!resolved&&g.covered(s,s.step);
      const up=unknown?null:g.face(s,s.step);
      const duel=s.duel;
      const beats=n=>g.cmp(n,up,s.art===2);
      const showChoice=hints&&!resolved&&!unknown&&(!practice||s.pick<0);
      function numeric(enemy){
        const data=enemy?s.dealer:s.player;
        return `<div class="mnums ${enemy?'other':'own'}">`+data.map((n,i)=>{
          const reveal=enemy&&(i<s.step||i===s.step&&resolved);
          const hide=enemy&&!reveal&&g.covered(s,i);
          const value=hide?'?':enemy?g.face(s,i):n;
          const used=enemy?i<s.step:s.used.includes(i)&&i!==s.pick;
          const on=enemy?i===s.step:i===s.pick;
          const tagName=enemy?'div':'button';
          const cue=practice&&!enemy&&!resolved&&can('num'+i);
          const badge=!enemy&&showChoice&&!used&&!practice?
            '<span class="mverdict '+(beats(n)?'yes':'no')+'">'+(beats(n)?'赢':'输')+'</span>':'';
          return `<${tagName} class="mnum ${hide?'back':''} ${on?'on':''} ${used?'used':''} ${!hide&&value===1?'ace':''}" ${enemy?'':`aria-label="出牌 ${n}" aria-pressed="${on}" data-key="num${i}" ${can('num'+i)?'':'disabled'}`}>
          ${hide?'<i>♛</i>':`<small>${value}</small>${value}<em>${value===1?'♠':'♦'}</em>`}${enemy&&on&&s.art===2?'<sup>−3</sup>':''}${badge}${cue?'<span class="lesson-arrow">点我</span>':''}</${tagName}>`;
        }).join('')+'</div>';
      }
      function station(){
        if(finished){
          const banked=duel.hit.charge>0;
          return `<div class="mfeedback"><h2 class="mint">三手共打出 ${s.maxBoss-s.bossHp} 点</h2><p>${banked?'蓄势兑现　5 ＋ 0 ＋ (10 ＋ 18) ＝ 33':'直接攻击　5 ＋ 9 ＋ 10 ＝ 24'}</p><small>${banked?'如果直击，共打 24 点。末手没把握时选直击。':'蓄势再赢能打 33 点。末手输了，存下的伤害也会丢。'}</small></div>`;
        }
        if(s.stage==='press'){
          const power=duel.hit.single,bonus=power*g.mult(s),last=s.player.find((_,i)=>!s.used.includes(i)&&i!==s.pick);
          const other=g.covered(s,2)?'暗牌':g.face(s,2);
          return `<div class="mfeedback"><h2>末手　你留 ${last}　她留 ${other}</h2><b>直击现在打 ${power}，蓄势这手打 0</b><p>蓄势后下手赢了多打 ${bonus}，输掉则清空${g.has(s,9)?'，另扣 5 生命':''}。</p></div>`;
        }
        if(practice&&s.stage==='play'&&(s.step!==1||s.open)){
          const msg=!s.step?'每手只比一张牌，数字大的赢':s.step===1?'透视生效 · 她最后会出 8':s.bank?'蓄势 +18 · 取胜即可兑现':'上手已直击 · 这手单独计伤';
          return `<div class="mfeedback"><h3>${msg}</h3><p>${s.step?'最后一张数字牌会自动选中。':'伤害等于胜牌的点数。只有 1 可以反杀 11。'}</p></div>`;
        }
        if(resolved){
          const r=s.lastRound,win=r.kind==='win';
          const line=end?(s.status==='won'?'挑战成功':'挑战失败'):r.block&&!win&&r.damage===r.block&&!r.penalty?'护甲挡下全部伤害':r.text;
          const next=s.weakBreakCount>s.phase&&!end;
          const more=end?`共 ${s.roundsPlayed} 手　${s.wins} 胜 ${s.losses} 负　最高伤害 ${s.peak}`:next?'阶段突破 · 选择一项永久强化':r.hold?'第三手胜者兑现自己的蓄势。':r.effects.join(' · ')||s.log.join(' · ')||'';
          return `<div class="mfeedback"><h2 class="${win?'mint':'warn'}">${line}</h2><p>${end?r.text+'　':''}${r.hold?'本手 '+s.duel.hit.single+' × '+(r.wager/s.duel.hit.single)+' 蓄势':r.detail===String(r.damage)?'胜牌造成 '+r.damage+' 点伤害':r.detail+' ＝ '+r.damage+' 伤害'}${r.swap}</p><small>${more}</small></div>`;
        }
        return s.skills.map((id,index)=>{
          const [name,text]=g.arts[id],key='cast'+index;
          const why=s.art>=0?'本手已用':can(key)?'点击即用 · 消耗此牌':id===3?'先选数字牌':id===5?'生命已满':'已生效';
          return `<button class="mart cast m${id}${practice&&can(key)?' cue':''}" data-key="${key}" ${can(key)?'':'disabled'}>${glyph(id)}<b>${name}</b><p>${text}</p><small>${why}</small></button>`;
        }).join('')||`<div class="mfeedback"><h3>${s.art>=0?'技能已生效':'下轮补充技能'}</h3><p>${s.log.join(' · ')||'每轮补 1 张，最多留 3 张。'}</p></div>`;
      }
      function decisions(){
        if(finished)return button('backPractice','回到备战　›','','primary')+btn('practice','再练一轮');
        if(end)return button('retry','再战一次','','primary')+btn('prepare','重新配装')+(exit?btn('leave','结束挑战'):'');
        if(s.stage==='press')return button('strike','直击　'+duel.hit.single,'立即扣血','primary')+button('store','蓄势　+'+duel.hit.single*g.mult(s),'再赢才结算','risk'+(practice?' cue':''));
        if(resolved)return button('continue',s.weakBreakCount>s.phase?'选择强化　›':s.step===2?'下一轮　›':'下一手　›','','primary');
        const n=s.player[s.pick];
        if(practice&&!n)return `<p>跟着金色标记操作</p>`;
        const note=s.log.length?s.log[s.log.length-1]:practice?'点右下方确认出牌':s.skills.length?'每手限用 1 张，也可留牌':'下一轮补 1 张技能';
        return `<p>${note}</p>`+tag('reveal',n?`打出 ${n}　›`:'先选下排数字牌','primary'+(practice?' cue':''))+(g.eyeReady(s)?button('eye','运筹帷幄 · 看暗牌','','quiet'):'');
      }
      function guide(){
        if(finished)return ['练习完成','正式挑战由你自由选牌'];
        if(resolved){
          const counter=duel.x+duel.y===12&&Math.min(duel.x,duel.y)===1;
          return [s.stage==='press'?'赢了！选一种打法':duel.win?'你赢了这手':'她赢了这手',
            counter?'1 克制 11，反杀打 11 点':`你出 ${duel.x}　她出 ${duel.y}`+(s.art===2?'（比点 −3）':'')];
        }
        const n=s.player[s.pick];
        if(practice){
          if(!s.step)return n?['5 比 3 大','确认出牌，打她 5 点生命']:['先点下排的 5','她出 3。用 5 就能赢，留大牌。'];
          if(!s.open)return ['点下方的「透视」','先看她的底牌，再决定留哪张。'];
          if(s.step===1)return n?['9 比 7 大','确认后，你可以选择蓄势。']:['用 9 赢第二手','留着 10，对付最后的 8。'];
          return ['打出最后的 10',s.bank?'再赢，10 ＋ 18 一起打！':'这手赢了再打 10 点。'];
        }
        if(!hints)return [['第一手','第二手','最后一手'][s.step],n?'已选 '+n:'点选下排数字牌'];
        const available=id=>can('cast'+s.skills.indexOf(id));
        if(unknown){
          const info=can('eye')?'运筹帷幄可看牌，不耗技能牌':available(0)?'可用透视看清她的暗牌':
            available(1)&&s.step===1?'禁言令能掀开第二张暗牌':s.bank?'这手输掉，蓄势会清空':
            s.enemyBank?'这手赢了，就能打断她的蓄势':s.step===2?'她会选暗牌和袖中牌中较大的':'保留大牌，还是争取蓄势？';
          return [n?'选中 '+n+'，胜负未知':'她出的是暗牌',s.muted?'她无法再换牌，翻开后比大小':info];
        }
        const cards=s.player.filter((_,i)=>!s.used.includes(i));
        const viable=cards.filter(beats);
        const lead=available(2)&&cards.some(v=>g.cmp(v,up,true));
        if(!n){
          if(!viable.length){
            const plan=lead?'用沉重铅块，她的点数减 3':s.art<0&&s.skills.includes(3)?'先选一张小牌，再用换牌':
              available(4)?'可用坚守挡伤，留大牌给下手':'可以交出小牌，保留大牌';
            return ['这手暂时打不过',plan];
          }
          return ['选下排的牌迎战',viable.includes(1)&&up===11?'1 能反杀 11，造成 11 点伤害':s.step===1?'赢了能蓄势，记得留张好牌':'数字大的赢，可留大牌给后两手'];
        }
        if(beats(n))return ['可打 '+g.attack(s,true,n).total+' 点伤害',s.step===1?'赢下这手还能选择蓄势':s.bank?'已计入蓄势 +'+s.bank:n===1&&up===11?'1 克制 11':available(6)?'用利刃可再提高伤害':'确认出牌即可结算'];
        const incoming=g.attack(s,false,up).total;
        const answer=viable.length?'换成标「赢」的牌可反击':lead&&g.cmp(n,up,true)?'用沉重铅块可反胜':available(3)?'用换牌试试手气':
          available(4)?'坚守可增加 10 点护甲':s.step===1?'她也可能选择蓄势':s.armor?'护甲可挡 '+Math.min(s.armor,incoming)+' 点':
          n===11&&up===1?'11 会被 1 反杀':s.step===2?'最后一手，打完重新发牌':'可用小牌承担这次伤害';
        return ['她占优 · 伤害 '+incoming,answer];
      }
      function playBoard(){
        const [title,lead]=guide();
        const exchange=s.lastRound?.exchange;
        const stash=s.bank?'你蓄势 +'+s.bank:s.enemyBank?'她蓄势 +'+s.enemyBank:'';
        let text=stash?'她出 '+(unknown?'暗牌':up+' 点'):s.art===2?'比点减 3，同点你赢':s.muted?'已封住她的出千':s.open?'暗牌已看穿':s.step===2?'揭晓后比大小，1 克 11':'她按从左到右出牌';
        if(stash&&resolved)text='下手输了，蓄势会清空';
        if(practice&&!resolved&&!s.step)text='金框是她本手出的牌';
        if(practice&&s.step===1&&s.open&&!stash)text='看穿了！她第三手出 8';
        if(!resolved&&s.step===2&&s.open&&!s.muted&&!stash)text='透视已计入她的袖中牌';
        const right=exchange?
          `<small>袖中王牌</small>${prefs.speed?button('replaySwap','↻ 回看换牌','','replay-swap'):''}<h3>暗牌 ${exchange.from} → 袖中牌 ${exchange.to}</h3><p>${s.art===2?'铅块生效，比点再减 3':'出牌前用「禁言令」能阻止换牌'}</p>`:
          `<small>${stash?'第三手胜出才生效':resolved?'本手结算':'对方本手'}</small><h3>${stash||(unknown?'暗牌未揭晓':up+' 点')}</h3><p>${text}</p>`;
        const progress=['选牌','看牌蓄势','兑现'].map((label,i)=>`<span class="${i===s.step?'now':''}">${i+1} ${label}</span>`).join('');
        return `<div class="mboard">
          <div class="mguide"><small>${practice?'新手练习':'第 '+s.round+' 轮'}　·　第 ${s.step+1} / 3 手</small><h3>${title}</h3><p>${lead}</p></div>
          ${numeric(true)}${numeric(false)}
          <div class="mright">${right}</div>
        </div>
        <div class="mdock">
        <div class="mplayer">${life(false)}${practice?`<div class="lesson-steps">${progress}</div><p>练习牌局 · 不消耗正式配装</p>`:`<div class="mtags">${s.talents.map(id=>`<button data-key="load" title="${g.talents[id][1]}">${g.talents[id][0]}<small>${active(id)}</small></button>`).join('')}</div>
        ${btn('load','技能 '+s.skills.length+' / 3　余堆 '+s.pool.length+'　已用 '+s.discard.length)}`}</div>
        <div class="mstation" aria-live="polite">${station()}</div>
        <div class="mdecide">${decisions()}</div></div>`;
      }
      function overlay(){
        let title='',body='',foot=btn('close','返回牌桌');
        if(popup==='traits'){
          title='选择两项被动　'+s.talents.length+' / 2';
          body='<p>点击已选项可以取消。整场保持生效。</p><div class="mtraits">'+g.talents.map(([name,text],id)=>
            `<button class="${g.has(s,id)?'chosen':''}" data-key="trait${id}" aria-pressed="${g.has(s,id)}" ${can('trait'+id)?'':'disabled'}><b>${g.has(s,id)?'✓ ':''}${name}</b><small>${text}</small></button>`).join('')+'</div>';
          foot=button('close','返回配装','','primary');
        }else if(popup==='help'){
          title='蓄势对决 · 先打空她的 360 点生命';
          body=`<p><b>① 每轮三手</b>　共用 1～11 各一张。每轮重洗，你们各拿三张，她按从左到右的固定顺序出牌。点选下排任意未用的牌，再确认出牌。数字大的赢，伤害等于胜牌点数。1 唯独能克 11，反杀打 11 点。</p>
          <p><b>② 第二手可蓄势</b>　赢下第二手，可以立刻打伤害，或放弃本手伤害，押在第三手。再赢就多打所存伤害的 2 倍，输则清空。她也能蓄势。护甲先抵伤，每轮重置。</p>
          <p><b>③ 先用技能，再出数字</b>　技能牌点一下就消耗，整手限一张。每轮补一张，最多留三张。余堆空后重洗用过的技能。铅块只影响比点，1 克 11 优先。换牌只换你选中的牌。禁言会撤回本轮换牌，已结算的伤害与蓄势保留。</p>
          <p><b>④ 三阶段</b>　她在每轮发牌时就锁定袖中牌。血量降到 240 和 120 时你各选一次强化，双方不重置生命或手牌。最终阶段每过一轮增伤再加 2，上限 15。</p>
          <p>指引只判断已翻开的牌。1～3 选下排牌，回车确认或继续。碰牌时点击或回车跳过演出。Esc 关闭弹窗。</p>`;
        }else if(popup==='load'){
          title='本场构筑';
          body=s.talents.map(id=>`<p><b>${g.talents[id][0]}</b>　${g.talents[id][1]} ${active(id)}</p>`).join('')+
            s.upgrades.map(id=>{const u=g.boosts[Math.floor(id/3)][id%3];return `<p><b>${u[0]}</b>　${u[1]}</p>`;}).join('')+
            '<p><b>装备的技能</b>　'+s.build.map((n,i)=>n?g.arts[i][0]+' × '+n:'').filter(Boolean).join('　')+'</p>'+
            '<p>余堆剩 '+s.pool.length+' 张，已用 '+s.discard.length+' 张。余堆抽空后重洗已用牌。</p>';
        }else if(popup==='log'){
          title='本场记录 · 最高伤害 '+s.peak;
          body='<div class="history">'+s.log.concat(s.history).map(t=>'<div>'+esc(t)+'</div>').join('')+'</div>';
          if(!s.history.length&&!s.log.length)body='出牌后可在这里查看伤害与换牌记录。';
        }else if(popup==='quit'){
          title=exit?'结束本场挑战？':'返回战前准备？';
          body='<p>本场进度将清空，已选的被动和技能配方会保留到重新配装。</p>';
          foot=btn(exit?'forfeit':'prepare',exit?'退出挑战':'重新配装')+btn('close','继续挑战');
        }else if(s.stage==='upgrade'){
          const next=g.acts[s.phase+1];
          title=`第 ${s.phase+2} 阶段　${next[0]}`;
          body=`<p>${next[1]}　她还剩 ${s.bossHp} 生命。</p><h3>选择一项强化</h3><div class="mgifts">${g.boosts[s.phase].map(([name,text],i)=>button('gift'+i,name,text)).join('')}</div>`;
          foot='';
        }else return '';
        return `<div class="modal"><div class="popup" role="dialog" aria-modal="true"><h3>${title}</h3>${body}${foot?'<div class="tools">'+foot+'</div>':''}</div></div>`;
      }
      function reaction(){
        if(end)return s.status==='won'?'这场牌局，是你赢了。':'还要再来一场吗？';
        if(setup)return act[2];
        if(s.stage==='press')return '现在收手，还是赌我最后一张？';
        if(practice){
          if(finished)return duel.hit.charge?'连我袖子里的牌都算到了。':'稳稳地拿下了三手呢。';
          if(!s.step)return resolved?'用 5 赢我的 3，够精打细算。':'我先出 3。你打算用哪张接？';
          if(!resolved&&s.step===1)return s.open?'啧，连袖子里的牌都看穿了。':'你敢看一眼我的底牌吗？';
        }
        if(resolved){
          const r=s.lastRound;
          if(r.hold)return duel.win?'想一口气赢回来？':'这点伤害，留到最后再算。';
          if(duel.hit.charge)return duel.win?'你一直在等这一手？':'这才是我真正的赌注。';
          if(r.effects.includes('逆转命运'))return '还剩一口气？真顽强。';
          if(r.effects.includes('蓄势落空'))return '白白蓄势了呢。';
          if(r.effects.includes('击碎她的蓄势'))return '你竟然打断了我的计划。';
          if(r.block&&r.damage===r.block)return '这身护甲倒是碍事。';
          if(duel.x+duel.y===12&&Math.min(duel.x,duel.y)===1)return '最小的一张，偏偏能赢最大的。';
          if(r.swap)return duel.win?'换了牌也没能赢你……':'一点小手段，别介意。';
          if(duel.win&&s.streak>=3)return '你已经连赢 '+s.streak+' 手了。';
          return duel.win?f.loseLine:f.winLine;
        }
        if(s.art>=0)return ['看来得换个藏牌的地方了。','……','我的牌，怎么变沉了？','你也会这一招？','防得可真严。','还想多撑几手？','这一手，我得小心了。'][s.art];
        if(s.bank)return '可别在最后一手失算了。';
        if(s.enemyBank)return '猜猜这一下有多疼？';
        return s.step===1?'第二手了。给自己留好退路。':s.step===2?'轮到最后一张了。':act[2];
      }
      const talk=reaction();
      const note=s.muted?'本轮已禁言':s.phase===2?'伤害 +'+s.heat+'　蓄势 ×3':s.phase===1?'伤害 +3':'可用禁言令反制';
      return `<div class="battle momentum phase${s.phase+1}${d.background?'':' plain'}${f.sleeveArm&&f.portrait?' sleeve-pose':''}">
        <div class="salon">${f.portrait?`<img class="actor" data-asset="${esc(f.portrait)}" alt="${esc(f.name)}" src="${esc(img(f.portrait))}">`:''}</div>
        <div class="head"><div class="brand">♛</div><h1>${esc(d.title||d.name)}</h1><span>${practice?'新手练习':'蓄势对决'}</span>${setup?'':'<small>第 '+(s.roundsPlayed+(s.lastRound?0:1))+' 手</small>'}<div class="sp"></div>
           ${!setup&&!practice?btn('hints','指引 '+(prefs.hints?'开':'关')):''}
          ${btn('speed','演出 '+['关','标准','快速'][prefs.speed])}${btn('sound','音效 '+(prefs.sound?'开':'关'))}
          ${setup?btn('classic','原版 21 点'):btn('log','战斗记录')}${btn('help','玩法')}${practice?btn('backPractice','退出练习'):exit||!setup?btn(end?(exit?'leave':'prepare'):'quit',exit?'退出':'重开'):''}</div>
        <div class="mcaption">${life(true)}<span>阶段分界　240　／　120</span></div>
        <div class="voice"><p>${esc(talk)}</p></div>
        ${intentCard(['draw','guard','crown'][s.phase],act[0],s.muted?'这轮她只能按原始牌面出牌。':act[1],note,s.muted)}
        ${setup?setupBoard():playBoard()}${overlay()}</div>`;
    }
    function momentumStyles(){
      return `
      .battle.momentum .head{gap:10px}.momentum .head .quiet{padding:6px 10px}
      .momentum .msetup .mline.mstart>button.lesson-start{border-color:#85e7d9;color:#b5ffea;background:linear-gradient(105deg,#124546,#142b38);padding:6px 15px;min-width:206px}
      .mstart button small,.mdecide button small{display:block;font-size:13px;font-weight:400;margin-top:2px}
      .momentum .mdecide button:has(small){padding:6px 10px}
      .momentum .mguide{left:58px;max-width:289px}
      .momentum .mright{left:785px;max-width:288px}
      .momentum .replay-swap{margin-left:12px;padding:3px 10px;font-size:15px;font-weight:500;background:#10232f;color:#ffdfac;border-color:#d9ae6e99}
      .mguide p,.mright p{line-height:1.5}
      .mguide h3,.mright h3{color:#fff2c4}
      .mverdict,.lesson-arrow{position:absolute;top:-8px;right:-7px;border-radius:6px;padding:2px 6px;border:1px solid currentColor;font:bold 14px "Microsoft YaHei",sans-serif;box-shadow:0 2px 6px #13041266}
      .mverdict.yes{color:#a5ffdb;background:#074535}.mverdict.no{color:#ffc5bd;background:#72213e}
      .lesson-arrow{background:#ffe29a;color:#381627;font-size:16px;top:-14px;right:-12px}
      .lesson-steps{display:flex;justify-content:space-between;margin:16px 0 9px;color:#adc0c8;font-size:16px}
      .lesson-steps .now{color:#ffde95;font-weight:bold;border-bottom:2px solid}
      .lesson-steps+p{color:#b5bec7;font-size:14px}
      .momentum .cue,.momentum .own button:has(.lesson-arrow){outline:3px solid #ffdd82;outline-offset:2px;box-shadow:0 0 23px #f8ad32ab}
      .momentum .own .on:not(.used){transform:translateY(-7px)}
      .momentum .mdecide .risk.cue{outline-offset:0}
      .mx{position:absolute;inset:0;z-index:12;pointer-events:none}
      .mx.lock{pointer-events:auto;cursor:pointer}
      .mx>*{position:absolute;pointer-events:none}
      .mx .veil{inset:0;background:radial-gradient(ellipse 55% 55% at 50% 57%,#101527e6 8%,#140d1cba 46%,#0b061414 96%)}
      .mx:not(.lock) .skip{display:none}
      .mx .skip{font-size:14px;color:#e5d9c8;text-shadow:0 1px 3px black}
      .mx .fly{display:grid;place-items:center;filter:none;opacity:1;box-shadow:0 12px 24px #110813bb,0 0 0 2px var(--tint),0 0 18px var(--tint);font-size:39px;transition:none}
      .mx .fly.back{color:#ffe0a7}.mx .fly i{font-size:34px}
      .mx .ghost{opacity:1;box-shadow:0 0 24px var(--accent);transition:none}
      .mx .ray{height:3px;width:38px;transform-origin:0 50%;background:linear-gradient(90deg,transparent,var(--tint),#fff);box-shadow:6px 0 10px var(--tint)}
      .mx .ring{width:116px;height:116px;margin:-58px;border:3px solid #fff;border-radius:50%;box-shadow:0 0 20px var(--tint),inset 0 0 24px var(--tint)}
      .mx .blade{width:5px;height:298px;left:550px;top:194px;background:#fff;box-shadow:0 0 12px 4px var(--tint);border-radius:100%}
      .mx .callout,.mx .hit{white-space:nowrap;text-align:center;color:var(--tint);font:bold 30px "Microsoft YaHei";text-shadow:0 3px 2px #150c18,0 0 16px #04040e}
      .mx .callout{background:linear-gradient(90deg,transparent,#120e20eb 20% 80%,transparent);letter-spacing:3px;width:500px;margin-left:-250px;padding:7px 0}
      .mx .callout:before,.mx .callout:after{content:"";position:absolute;left:5%;width:90%;height:1px;top:0;background:linear-gradient(90deg,transparent,var(--tint),transparent)}
      .mx .callout:after{top:auto;bottom:0}
      .mx .hit{font-size:36px;letter-spacing:1px;-webkit-text-stroke:1px #271121;paint-order:stroke fill;line-height:1.2}
      .mx .duelist{color:var(--tint);font:bold 24px "Microsoft YaHei";text-shadow:0 2px 4px #130e20;background:linear-gradient(90deg,transparent,#110c20c9,transparent);width:90px;text-align:center;padding:4px}
      .mx .hit.major{font-size:48px}.mx .hit small{font-size:18px;display:block;letter-spacing:0;color:#fff4c9}
      .mx .ink{font-size:19px;letter-spacing:1px;width:316px;margin-left:-158px}
      .mx .sleeve-shade{inset:0;background:radial-gradient(ellipse 245px 176px at 54% 24%,transparent 38%,#15071738 70%,#0d0716de 135%),linear-gradient(0deg,#0e0716a8,transparent 52%)}
      .mx .sleeve-arm{width:90px;height:157px;transform-origin:45px 10px;filter:drop-shadow(2px 6px 5px #08051180)}
      .mx .sleeve-arm svg{display:block;width:100%;height:100%;overflow:visible}
      .mx .sleeve-card{box-shadow:0 6px 14px #080311a8,0 0 0 2px var(--tint),0 0 21px var(--tint);font-size:34px}
      .mx .sleeve-label{font:bold 19px "Microsoft YaHei";letter-spacing:2px;width:152px;margin-left:-76px;text-align:center;color:var(--tint);text-shadow:0 2px 4px #000}
      .mx .sleeve-arrow{width:56px;height:2px;background:linear-gradient(90deg,transparent,#ffe0aa);box-shadow:0 0 10px #ffb650}
      .mx .sleeve-arrow:after{content:"";position:absolute;right:0;top:-5px;border:solid #ffe0aa;border-width:2px 2px 0 0;width:10px;height:10px;transform:rotate(45deg)}
      .momentum .mtrack .trail{position:absolute;height:100%;background:#fff3af;left:0;top:0}
      .momentum .mtrack i{position:relative}
      .momentum .mnum:focus-visible,.momentum .head .quiet:focus-visible{outline:2px solid #fff}
      `;
    }
    function momentumSounds(prefs){
      let ctx,noise;
      function unlock(){
        if(!prefs.sound)return;
        try{
          const Audio=window.AudioContext||window.webkitAudioContext;
          if(!Audio)return;
          if(!ctx){
            ctx=new Audio();
            noise=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*.35),ctx.sampleRate);
            const data=noise.getChannelData(0);
            for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
          }
          if(ctx.state==='suspended')ctx.resume().catch(()=>{});
        }catch(_){ctx=null;}
      }
      // 纸面摩擦和短促的桌面冲击。仅在玩家操作后启用。
      function play(kind){
        if(!prefs.sound||!ctx||ctx.state==='closed')return;
        const t=ctx.currentTime;
        function shot(hz,end,duration,volume,thud=false){
          const src=thud?ctx.createOscillator():ctx.createBufferSource(),gain=ctx.createGain();
          const filter=thud?src:ctx.createBiquadFilter();
          if(!thud){src.buffer=noise;filter.type='bandpass';filter.Q.value=.7;src.connect(filter);}
          filter.frequency.setValueAtTime(hz,t);
          filter.frequency.exponentialRampToValueAtTime(end,t+duration);
          gain.gain.setValueAtTime(.0001,t);
          gain.gain.linearRampToValueAtTime(volume,t+.006);
          gain.gain.exponentialRampToValueAtTime(.0001,t+duration);
          filter.connect(gain);gain.connect(ctx.destination);
          src.start(t);src.stop(t+duration+.005);
        }
        if(kind==='hit'||kind==='slam'){
          const big=kind==='slam';
          shot(195,38,big ? .31 : .21,big ? .29 : .2,true);
          shot(3100,120,big ? .25 : .16,big ? .32 : .2);
        }else if(kind==='charge'){
          shot(300,4900,.33,.27);shot(80,180,.26,.12,true);
        }else if(kind==='sleeve'){
          shot(730,3600,.34,.19);shot(175,68,.21,.11,true);
        }else if(kind==='flip')shot(4200,530,.19,.19);
        else if(kind==='deal')shot(1600,4600,.12,.11);
        else{shot(2100,520,.09,.12);shot(260,100,.06,.08,true);}
      }
      function destroy(){ctx?.close().catch(()=>{});ctx=null;noise=null;}
      return {unlock,play,destroy};
    }
    // 前臂绕肩口转动。袖口和指尖绘在牌面上层，牌沿袖管滑出。
    function sleeveArt(){
      return `<svg viewBox="0 0 90 157" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="cuffSilk">
            <stop stop-color="#231b27"/><stop offset=".34" stop-color="#463947"/>
            <stop offset=".8" stop-color="#201922"/><stop offset="1" stop-color="#0c0a12"/>
          </linearGradient>
          <linearGradient id="cuffLace" x2=".12" y2="1">
            <stop stop-color="#a59497"/><stop offset=".5" stop-color="#f4e5d5"/><stop offset="1" stop-color="#fff6e9"/>
          </linearGradient>
        </defs>
        <g stroke-linecap="round" stroke-linejoin="round" stroke="#140f19" stroke-width="1.45">
          <g fill="#eedad1" stroke="#3d2228" stroke-width="1.15">
            <path d="M30 81 28 101Q27 106 24 110L19 118Q17 126 21 125L31 115Q31 134 34 135Q37 137 38 131L39 115 41 135Q44 142 47 136L48 114 52 129Q54 134 57 131L57 117 64 124Q70 127 68 119L61 105 58 85Z"/>
            <path fill="#bd9190" stroke="none" d="M28 101 30 87 58 89 60 105 55 101 50 105 39 102 32 107Z"/>
            <path d="M31 116 33 107M39 116 39 110M48 114 47 108M57 117 54 106" fill="none" stroke="#ae8781"/>
            <path fill="#251723" d="M32 128q5-3 5 1l-1 7q-4 1-4-8M42 131q3-3 5 0l-1 9q-4 1-4-9M52 126q3-3 5 0v7q-4 0-5-7M19 120l4 1-4 6q-2-2 0-7M64 119l3-2 2 8q-4-1-5-6"/>
            <path fill="#e7dbca" d="m39 112 9-1v4l-9 1Z"/>
            <path fill="#c12242" d="m40 114 3-5 4 4-3 5Z"/>
          </g>
          <path fill="url(#cuffSilk)" d="M29 8Q40-6 55 1Q68 3 69 20L66 42 69 57 74 82Q48 94 15 81L20 59 23 36Q17 22 29 8Z"/>
          <path fill="#17111c" stroke="none" d="m23 36 15-8-12 18 8-5-14 21zm42 2-12-9 13 22-10-2 15 21Z"/>
          <path d="M34 10 30 26 32 54 29 74M56 8 60 27 58 53 61 76" fill="none" stroke="#716371"/>
          <path d="m38 17 15 12-16 12 17 12-19 13m17-49L37 29l16 12-17 12 20 13" fill="none" stroke="#e9dbcd" stroke-width="1.6"/>
          <path fill="url(#cuffLace)" d="M17 74Q42 84 72 74L78 99 70 97 64 101 56 98 48 102 39 99 31 102 24 98 15 100 10 97Z"/>
          <path d="m21 79-6 21M27 80l-3 18m11-16-4 20m10-20-2 17m9-17v20m6-21 2 17m4-18 4 21m-1-22 7 18" stroke="#a88e89" fill="none"/>
          <path fill="url(#cuffLace)" d="M16 66Q45 77 73 66L77 83 70 81 62 86 54 83 46 87 37 84 29 87 23 82 15 84 11 81Z"/>
          <path fill="none" d="m22 70-5 13m11-12-5 11m9-9-3 13m10-13-2 11m9-11v13m7-13 2 10m4-11 3 13m6-15 2 11" stroke="#a98d86"/>
          <path d="M45 64Q28 52 32 65Q32 72 45 64Q61 53 58 65Q56 71 45 64L34 74M45 64l9 12" stroke="#ecdfd2" fill="none" stroke-width="2"/>
          <path d="M41 64 45 58 49 64 45 69Z" fill="#ab1333" stroke="#edc78b"/>
        </g>
      </svg>`;
    }

    function createMomentumShow(table,prefs){
      const audio=momentumSounds(prefs);
      const one=q=>table.querySelector(q),all=q=>[...table.querySelectorAll(q)];
      const tasks=[],gold='#ffe199',mint='#95ffe5',red='#ff8e94';
      let layer,locked=false,rate=1;
      function finish(){
        for(const cancel of tasks.splice(0))cancel();
        layer?.remove();layer=null;locked=false;
      }
      function later(delay,fn){
        const id=setTimeout(fn,delay*rate);
        tasks.push(()=>clearTimeout(id));
      }
      function animate(el,frames,ms,delay=0,easing='ease-out',fill='both'){
        if(!el)return;
        const handle=el.animate(frames,{duration:ms*rate,delay:delay*rate,easing,fill});
        tasks.push(()=>handle.cancel());
      }
      function capture(s,key){
        if(!prefs.speed)return;
        const cast=key.startsWith('cast'),skill=cast?one(`[data-key="${key}"]`):null;
        const [skillX,skillY]=skill?center(skill):[0,0];
        return {hp:s.hp,boss:s.bossHp,armor:s.armor,art:cast?s.skills[Number(key.slice(-1))]:-1,
          skill,skillX,skillY,round:s.round,
          previous:all('.other .mnum'),pick:s.player[s.pick],skills:s.skills.length};
      }
      // 动画全部使用牌桌的设计坐标，与窗口缩放分离。
      function center(el){
        const r=el.getBoundingClientRect(),root=table.getBoundingClientRect(),ratio=1104/(root.width||1104);
        return [(r.left+r.width/2-root.left)*ratio,(r.top+r.height/2-root.top)*ratio];
      }
      function add(cls,x=0,y=0,text='',color=gold){
        const el=document.createElement('div');
        el.className=cls;
        el.style.cssText=`left:${x}px;top:${y}px;--tint:${color}`;
        el.textContent=text;layer.append(el);return el;
      }
      function caption(text,y,at,ms=540,color=gold,small=false){
        const el=add('callout'+(small?' ink':''),552,y,text,color);
        animate(el,[{opacity:0,transform:'scale(1.28)'},{opacity:1,transform:'none',offset:.18},
          {opacity:1,transform:'none',offset:.78},{opacity:0,transform:'translateY(-12px)'}],ms,at);
      }
      function burst(x,y,color,at,heavy=false){
        const ring=add('ring',x,y,'',color);
        animate(ring,[{opacity:0,transform:'scale(.15)'},{opacity:.9,offset:.16},
          {opacity:0,transform:`scale(${heavy?2.4:1.6})`}],410,at);
        const count=heavy?24:14;
        for(let i=0;i<count;i++){
          const ray=add('ray',x,y,'',color),angle=i*360/count;
          const move=(r,w)=>`rotate(${angle}deg) translateX(${r}px) scaleX(${w})`;
          animate(ray,[{opacity:0,transform:move(10,0)},{opacity:1,transform:move(54,1.2),offset:.29},
            {opacity:0,transform:move((heavy?135:88)+i%4*21,.12)}],330+40*(i%4),at);
        }
      }
      function float(side,msg,at,color,major=false,note=''){
        const el=add('hit'+(major?' major':''),side==='mine'?175:230,side==='mine'?436:130,msg,color);
        if(note){
          const sub=document.createElement('small');sub.textContent=note;el.append(sub);
        }
        animate(el,[{opacity:0,transform:'translate(-50%,8px) scale(1.6)'},
          {opacity:1,transform:'translate(-50%,-5px) scale(1)',offset:.16},
          {opacity:1,transform:'translate(-50%,-15px)',offset:.7},
          {opacity:0,transform:'translate(-50%,-38px)'}],675,at);
      }
      function life(s,old,at,major){
        const block=s.lastRound?.block||0;
        for(const [side,from,to,max] of [['mine',old.hp,s.hp,s.maxHp],['rival',old.boss,s.bossHp,s.maxBoss]]){
          if(from===to){
            if(side==='mine'&&block)float(side,'格挡 '+block,at,mint);
            continue;
          }
          const el=one('.'+side),num=el.querySelector('strong'),bar=el.querySelector('i'),hurt=to<from;
          const trail=document.createElement('span');
          trail.className='trail';bar.before(trail);
          const widths=[{width:from/max*100+'%'},{width:to/max*100+'%'}];
          animate(bar,widths,345,at);
          if(hurt)animate(trail,widths,325,at+175);
          num.textContent=from;
          const start=performance.now()+at*rate;
          let frame;
          function tick(now){
            const f=Math.min(1,Math.max(0,(now-start)/(345*rate)));
            num.textContent=Math.round(from+(to-from)*(1-(1-f)**2));
            if(f<1)frame=requestAnimationFrame(tick);
          }
          frame=requestAnimationFrame(tick);
          tasks.push(()=>{cancelAnimationFrame(frame);num.textContent=to;trail.remove();});
          float(side,(hurt?'−':'+')+Math.abs(from-to),at,hurt?(side==='mine'?red:gold):mint,major,side==='mine'&&block?'护甲挡下 '+block:'');
          if(hurt){
            const amp=major?10:5;
            animate(el,[0,amp,-amp,amp*.6,0].map(x=>({transform:`translateX(${x}px)`})),260,at);
            if(side==='rival')animate(one('.actor'),[
              {transform:'translateX(-50%)'},{transform:`translate(-50%,${major?-9:-4}px) scale(.98)`,filter:'brightness(1.7)',offset:.26},
              {transform:'translateX(-50%)'}],320,at,'ease-out','none');
            else animate(one('.mdock'),[{boxShadow:'none'},{boxShadow:'inset 0 -28px 84px #ff365d99',offset:.23},{boxShadow:'none'}],360,at);
          }
        }
      }
      function cardCopy(card,cls,x,y,w,h,color){
        const div=add(cls,x-w/2,y-h/2,'',color);
        for(const c of card.classList)if(!['on','cue','cast'].includes(c))div.classList.add(c);
        div.innerHTML=card.innerHTML;
        div.querySelectorAll('.lesson-arrow,.mverdict').forEach(el=>el.remove());
        div.style.width=w+'px';div.style.height=h+'px';
        return div;
      }
      // 只在第三手锁牌后播放。背面抽出、替换、并排翻面、交回比点共用同一个时间轴。
      function sleeveSwap(exchange,seen){
        const {from,to}=exchange,source=one('.other .on'),[x,y]=center(source);
        const pivotX=596,pivotY=175,aside=1104-x;
        const duration=2160,turn=1250,redGold='#ffac73';
        function sequence(el,frames){
          const end=frames[frames.length-1][0];
          animate(el,frames.map(([t,frame])=>({offset:t/end,...frame})),end,0,'linear');
        }
        function move(transform,opacity=1,easing='ease-in-out'){
          return {transform,opacity,easing};
        }
        function pose(dx,dy,deg,k=1,flip=0){
          return `translate(${dx}px,${dy}px) rotate(${deg}deg) scale(${k}) perspective(500px) rotateY(${flip}deg)`;
        }
        function card(cx,cy,n,color){
          const el=add('mnum sleeve-card '+(n===0?'back':n===1?'ace':''),cx-31,cy-38,'',color);
          el.innerHTML=n?`<small>${n}</small>${n}<em>${n===1?'♠':'♦'}</em>`:'<i>♛</i>';
          return el;
        }
        const shade=add('sleeve-shade');
        sequence(shade,[[0,{opacity:0}],[195,{opacity:1}],[1930,{opacity:1}],[duration,{opacity:0}]]);
        for(const el of all('.other .used,.own .mnum')){
          animate(el,[{opacity:getComputedStyle(el).opacity},{opacity:0,offset:.15},{opacity:0,offset:.89},
            {opacity:getComputedStyle(el).opacity}],duration,0,'linear','none');
        }
        // 仅在方案明确指定右臂姿势时叠加袖口，其他立绘只演示两张牌交换。
        const actor=one('.sleeve-pose .actor');
        if(actor){
          const lifted='polygon(0 0,100% 0,100% 100%,64% 100%,64% 65%,62% 60%,59% 61%,58% 75%,55% 96%,54% 100%,0 100%)';
          animate(actor,[{clipPath:lifted},{clipPath:lifted}],1100,124,'linear','none');
        }
        // 旧牌退出第三格；新牌从袖口下伸出，保持被手指压着直到手腕落到格子上。
        const original=card(x,y,0,gold),drawn=card(pivotX,pivotY,0,redGold);
        if(actor){
          const arm=add('sleeve-arm',pivotX-45,pivotY-10);
          arm.innerHTML=sleeveArt();
          const swing=(a,k=1)=>`rotate(${a}deg) scale(${k})`;
          sequence(arm,[
            [0,move(swing(-3,.62),0)],[130,move(swing(-18,.78))],
            [360,move(swing(-53))],[855,move(swing(-53))],
            [1106,move(swing(-19,.95))],[1280,move(swing(1,.68),0)]
          ]);
        }
        const slide=(angle,radius,tilt=0)=>`rotate(${angle}deg) translateY(${radius}px) rotate(${tilt}deg)`;
        sequence(drawn,[
          [0,move(slide(-53,66),0)],
          [287,{...move(slide(-53,66),0),clipPath:'inset(96% 0 0 0)'}],
          [528,{...move(slide(-53,144)),clipPath:'inset(-25px)'}],
          [855,move(slide(-53,144))],[1106,move(slide(-19,130,19))],
          [1145,move(pose(x-pivotX,y-pivotY,0,1.08))],
          [turn-1,move(pose(x-pivotX,y-pivotY,0,1.25,90))],
          [turn,move(pose(x-pivotX,y-pivotY,0,1.25,90),0)]
        ]);
        sequence(original,[
          [0,move(pose(0,0,0))],[939,move(pose(0,0,0))],
          [1099,move(pose(aside-x-10,-12,-11,1.1))],[1146,move(pose(aside-x,0,-5,1.16))],
          [turn-1,move(pose(aside-x,0,0,1.25,90))],[turn,move(pose(aside-x,0,0,1.25,90),0)]
        ]);
        const oldFace=card(aside,y,from,'#cbbcb6'),newFace=card(x,y,to,redGold);
        for(const [el,dx] of [[oldFace,aside],[newFace,x]]){
          const old=el===oldFace;
          sequence(el,[
            [0,move(pose(0,0,0,1.25,-90),0)],[turn,move(pose(0,0,0,1.25,-90))],
            [1390,move(pose(0,0,0,1.45))],[1920,move(pose(0,0,0,1.45),old ? .77 : 1)],
            [duration-1,old?move(pose(-89,26,-25,.7),0):move(pose(0,0,0))],
            [duration,move('none',0)]
          ]);
          const label=add('sleeve-label',dx,y+70,old?'原暗牌':'袖中牌',old?'#f0dfd0':gold);
          animate(label,[{opacity:0},{opacity:1,offset:.16},{opacity:1,offset:.86},{opacity:0}],947,1100);
        }
        const arrow=add('sleeve-arrow',552-28,y);
        animate(arrow,[{opacity:0,transform:'translateX(-16px)'},{opacity:1,transform:'none',offset:.26},
          {opacity:1,offset:.83},{opacity:0}],716,1320);
        caption(seen?'透视还原 · 袖中王牌':'出千 · 袖中王牌',447,30,1130,redGold);
        caption('她用 '+to+' 换掉了 '+from,447,1260,870,gold);
        animate(one('.intent'),[{transform:'none'},{transform:'translateX(-10px) scale(1.06)',filter:'brightness(1.6)',offset:.35},
          {transform:'none'}],560,0,'ease-out','none');
        audio.play('sleeve');
        later(327,()=>audio.play('flip'));
        later(944,()=>audio.play('deal'));
        later(1092,()=>audio.play('press'));
        later(turn-77,()=>audio.play('flip'));
        later(1390,()=>audio.play('charge'));
        return duration;
      }

      function duelCard(source,back,enemy,win,impact,heavy,start){
        const [x,y]=center(source),sign=enemy?1:-1;
        const face=cardCopy(source,'fly',x,y,72,91,enemy?red:mint);
        const pose=(dx,dy,angle,size,turn=0)=>`translate(${552+sign*dx-x}px,${337-sign*dy-y}px) rotate(${angle*sign}deg) scale(${size}) perspective(600px) rotateY(${turn}deg)`;
        const ready=pose(112,21,10,1.55);
        const slam=pose(58,10,5,1.66);
        const rebound=pose(win?76:130,win?15:32,win?3:23,win?1.72:1.26);
        const end=impact+492;
        animate(source,[{opacity:0},{opacity:0,offset:.84},{opacity:1}],end,start,'ease-out',enemy?'both':'forwards');
        if(start)face.style.opacity='0';
        if(back){
          const covered=cardCopy(back,'fly',x,y,72,91,red);
          animate(covered,[{transform:'none'},{transform:ready,offset:.6},
            {opacity:1,transform:pose(112,21,10,1.55,90),offset:.99},{opacity:0,transform:pose(112,21,10,1.55,90)}],300);
          later(235,()=>audio.play('flip'));
        }
        const wait=back?300:0,offset=t=>(t-wait)/(end-wait);
        animate(face,[
          {opacity:back?0:1,transform:back?pose(112,21,10,1.55,-90):'none',easing:'ease-out'},
          {opacity:1,transform:ready,offset:offset(back?422:216)},
          {transform:ready,offset:offset(impact-100),easing:'ease-in'},
          {transform:slam,offset:offset(impact),filter:'brightness(1.45)'},
          {transform:slam,offset:offset(impact+(heavy?80:42)),easing:'ease-out'},
          {transform:rebound,offset:offset(impact+204),filter:win?'brightness(1.15)':'brightness(.6) grayscale(.6)'},
          {transform:rebound,offset:offset(impact+300),opacity:1},
          {transform:'none',opacity:0}
        ],end-wait,start+wait,'linear',start?'forwards':'both');
      }
      function clash(s,key,old){
        const r=s.lastRound,{win,x,y,hit}=s.duel,reveal=key==='reveal';
        const exchange=reveal&&r?.exchange;
        const back=!exchange&&old.previous[s.step]?.classList.contains('back')?old.previous[s.step]:null;
        const counter=x+y===12&&Math.min(x,y)===1;
        const heavy=!!(hit.charge||counter||r?.damage>=20||s.status!=='playing');
        locked=true;layer.classList.add('lock');
        const start=exchange?sleeveSwap(exchange,s.open):0;
        const contact=reveal?(back?580:365):130;
        const color=win?mint:red,impact=start+contact,at=impact+100;
        if(reveal){
          const veil=add('veil');
          animate(veil,[{opacity:0},{opacity:1,offset:.22},{opacity:1,offset:.76},{opacity:0}],contact+510,start);
          add('skip',915,584,'点击跳过演出');
          for(const [x,y,label,tint] of [[296,338,'你',mint],[718,297,'她',red]]){
            animate(add('duelist',x,y,label,tint),[{opacity:0},{opacity:1,offset:.2},{opacity:1,offset:.78},{opacity:0}],contact+400,start);
          }
          duelCard(one('.own .on'),null,false,win,contact,heavy,start);
          duelCard(one('.other .on'),back,true,!win,contact,heavy,start);
          if(hit.charge)caption((win?'你':'她')+'的蓄势　+'+hit.charge,181,start+100,530,gold,true);
          const blade=add('blade',550,194,'',color);
          animate(blade,[{transform:'rotate(23deg) scaleY(0)',opacity:0},{transform:'rotate(23deg) scaleY(1)',opacity:1,offset:.25},
            {transform:'rotate(23deg) scaleY(1.14)',opacity:0}],280,impact-35);
          burst(552,337,heavy?gold:color,impact,heavy);
        }else{
          const [cx,cy]=center(one('.own .on'));
          burst(cx,cy,gold,impact);
        }
        // 牌面和计量条先保留触碰前的状态，结算区在命中后才出现。
        for(const el of all('.mguide,.mright,.mdecide,.mstation,.voice,.mtags,.mcaption>span')){
          animate(el,[{opacity:0},{opacity:1}],165,at+155);
        }
        const shield=one('.mine small');
        if(shield&&old.armor!==s.armor){
          const next=shield.textContent;shield.textContent='护甲 '+old.armor;
          later(at,()=>shield.textContent=next);tasks.push(()=>shield.textContent=next);
        }
        const line=s.status!=='playing'?(win?'击破女王':'挑战失败'):
          r?.hold?(win?'你':'她')+'蓄势　+'+r.wager:!r?'第二手胜出':counter?'1 克 11 · 反杀':
          hit.charge?(win?'你':'她')+'蓄势爆发　'+hit.total:win?'你赢了这手':'她赢了这手';
        caption(line,reveal?451:296,impact,480,r?.hold||heavy?gold:color);
        if(r?.hold)animate(one('.mright h3'),[{transform:'scale(1.3)',color:gold},{transform:'none'}],370,at+165);
        if(r)life(s,old,at,heavy);
        if(!win&&!r?.hold){
          animate(one('.actor'),[{transform:'translateX(-50%)'},{transform:'translate(-50%,4px) scale(1.035)',offset:.45},
            {transform:'translateX(-50%)'}],380,impact-128,'ease-out','none');
        }
        if(start)later(start,()=>audio.play('flip'));
        else audio.play('flip');
        later(impact,()=>audio.play(r?.hold?'charge':heavy?'slam':'hit'));
        return at+670;
      }
      function skill(s,old){
        const id=old.art,seeing=id===0||id===-1,hero=id===4||id===5;
        const target=hero?one('.mine'):id===1?one('.intent'):seeing?one('.other .mnum:last-child'):id===3||id===6?one('.own .on')||one('.own'):one('.other .on');
        const [toX,toY]=center(target);
        if(old.skill){
          const ghost=cardCopy(old.skill,'ghost',old.skillX,old.skillY,127,151,mint);
          animate(ghost,[{transform:'none'},{transform:'translateY(-45px) rotate(-7deg) scale(1.1)',offset:.36},
            {transform:`translate(${toX-old.skillX}px,${toY-old.skillY}px) rotate(10deg) scale(.4)`,opacity:0}],355,0,'ease-in');
        }
        let name=id<0?'运筹帷幄':momentum.arts[id][0];
        if(id===3)name+='　'+old.pick+' → '+s.player[s.pick];
        if(id===2)name+='　比点 −3';
        if(id===6)name+='　胜出 +6';
        caption(name,id===1?205:184,145,520,id===1?red:mint,true);
        if(seeing||id===1){
          for(const el of all('.mguide,.mright,.mverdict,.lesson-arrow,.voice,.mstation .mfeedback')){
            animate(el,[{opacity:0},{opacity:1}],145,400);
          }
          all('.other .mnum').forEach((el,i)=>{
            const prev=old.previous[i];
            if(!prev||prev.textContent===el.textContent)return;
            const [x,y]=center(el),card=cardCopy(prev,'fly',x,y,62,76,gold);
            animate(card,[{opacity:1,transform:'none'},{opacity:1,transform:'rotateY(90deg)',offset:.99},{opacity:0}],150,180);
            animate(el,[{opacity:0,transform:'rotateY(-90deg)'},{opacity:1,transform:'none'}],180,330);
          });
        }
        if(id===3){
          const card=one('.own .on');
          const [cx,cy]=center(card);
          const prev=cardCopy(card,'fly',cx,cy,72,91,gold);
          prev.textContent=old.pick;
          animate(prev,[{opacity:1,transform:'none'},{opacity:0,transform:'translate(100px,-45px) rotate(26deg)'}],210,85);
          animate(card,[{opacity:0,transform:'translate(-72px,-40px) rotate(-16deg)'},{opacity:1,transform:'translateY(-7px)'}],185,233);
        }
        if(id===4)float('mine','护甲 +10',210,mint);
        if(id===5)life(s,old,200,false);
        animate(target,[{filter:'brightness(1)'},{filter:'brightness(1.85)',offset:.38},{filter:'brightness(1)'}],330,218,'ease-out','none');
        audio.play('flip');later(210,()=>audio.play(id===1?'hit':'charge'));
        return 865;
      }
      function enter(s,key,old){
        if(!prefs.speed||!old||!table.animate){
          audio.play(['reveal','strike'].includes(key)?'hit':key==='store'?'charge':'press');return;
        }
        const root=one('.momentum');
        if(!root)return;
        rate=prefs.speed===2 ? .48 : 1;
        layer=document.createElement('div');
        layer.className='mx';layer.setAttribute('aria-hidden','true');root.append(layer);
        let length=340;
        if(key==='replaySwap'){
          // 只重看这一手已公开的两张牌，不再提交行动或重放伤害。
          locked=true;layer.classList.add('lock');
          length=sleeveSwap(s.lastRound.exchange,s.open);
          add('skip',915,584,'点击结束回看');
          for(const el of all('.other .on,.mguide,.mright,.mdecide,.mstation,.voice,.mtags')){
            animate(el,[{opacity:0},{opacity:0}],length);
          }
        }else if(['reveal','store','strike'].includes(key)){
          length=clash(s,key,old);
          later(length-270,()=>{locked=false;layer.classList.remove('lock');});
        }else if(key.startsWith('cast')||key==='eye'){
          length=skill(s,old);
        }else if(key.startsWith('num')){
          animate(one('.own .on'),[{transform:'translateY(0)'},{transform:'translateY(-14px) rotate(-3deg)',offset:.44},{transform:'translateY(-7px)'}],220);
          audio.play('press');
        }else if((s.stage==='play'&&['practice','fight','continue','retry'].includes(key))||key.startsWith('gift')){
          if(s.round!==old.round||['practice','fight','retry'].includes(key)){
            for(const [i,el] of all('.mnums .mnum').entries()){
              const [x,y]=center(el),delay=(i%3*2+(i>=3?1:0))*52;
              animate(el,[{transform:`translate(${946-x}px,${310-y}px) rotate(29deg) scale(.68)`,opacity:0},
                {opacity:1,offset:.5},{transform:'none',opacity:1}],283,delay,'ease-out','backwards');
              if(i<3)later(delay,()=>audio.play('deal'));
            }
            if(s.skills.length>old.skills||s.round===1)animate(one('.mstation .cast:last-child'),[
              {transform:'translate(80px,135px) rotate(14deg)',opacity:0},{transform:'none',opacity:1}],305,186,'ease-out','backwards');
            length=600;
          }else{
            animate(one('.other .on'),[{transform:'translateY(-10px)',filter:'brightness(1.5)'},{transform:'none'}],244,0,'ease-out','none');
            audio.play('deal');
          }
          if(key.startsWith('gift')){
            caption('阶段 '+(s.phase+1)+'　'+momentum.acts[s.phase][0],176,20,850,red);
            animate(one('.intent'),[{opacity:0,transform:'translateY(-30px)'},{opacity:1,transform:'none'}],520);
            life(s,old,90,false);audio.play('slam');length=915;
          }
        }else audio.play('press');
        later(length,finish);
      }
      return {capture,enter,finish,busy:()=>locked,unlock:audio.unlock,destroy(){finish();audio.destroy();}};
    }
    function bossStyles() {
      return `
      .table:after{display:none}
      .momentum{--sea:#93eddc;--fine:#e5d7c5}
      .momentum .head{height:54px}
      .momentum .head small{font:16px "Microsoft YaHei";letter-spacing:0}
      .mcaption{position:absolute;top:65px;left:24px;width:350px;background:linear-gradient(100deg,#0c0716e8,#180c1766);padding:8px 15px 9px;border-radius:7px}
      .mcaption>span{color:#ead7c6;font-size:13px;display:block;margin-top:5px;letter-spacing:1px}
      .mline{display:flex;align-items:center;gap:10px}.mline small{color:#f2d9b2;font-size:15px}
      .mlife{font-size:16px;font-weight:600;color:#f7dfdb;text-shadow:0 2px 4px #000}
      .mlife .mline{gap:5px}.mlife b{font:bold 22px SimSun,serif;color:#ffebc3;margin-right:7px}
      .mlife strong{font:bold 26px Georgia;color:#ffe2da}.mlife small{font-weight:400}
      .mtrack{height:13px;border-radius:3px;border:1px solid #d4a87d96;background:#23111b;overflow:hidden;box-shadow:0 2px 4px #09061395;margin-top:6px;position:relative}
      .mtrack i{display:block;height:100%;background:linear-gradient(#ffb294,#ec586a 40%,#bd2b58)}
      .mine .mtrack i{background:linear-gradient(#afefd9,#52c7ae 45%,#207f7a)}
      .mine strong{color:var(--sea)}
      .rival .mtrack:after{content:"";position:absolute;inset:0 33.333%;border-inline:2px solid #461126c4}
      .momentum .voice{top:173px;font-size:16px;padding:8px 13px;max-width:355px}
      .momentum .intent{right:112px;top:57px;height:182px;width:196px}
      .momentum .intent svg{height:36px}.momentum .intent b{font-size:20px}
      .msetup{position:absolute;inset:253px 0 0;padding:14px 32px 16px;background:linear-gradient(180deg,#041e27c4,#0b1321eb 52%,#130e1ef5);border-top:1px solid #c69963}
      .msetup h2{font-size:24px}.msetup .mline>span{color:#d5dfdc;font-size:15px}
      .msetup .mline>button:not(.primary){padding:5px 16px;background:#101e2b;color:#e6dbd3;border-color:#9eb5ba65}
      .momentum button.chosen{color:#ffdb98;border-color:#f1c580;background:linear-gradient(120deg,#5a342e,#2d2026);box-shadow:inset 0 -2px #e0a458}
      .mload{display:grid;grid-template-columns:278px 1fr;gap:24px;margin:14px 0}
      .mload .mline{justify-content:space-between;height:32px;margin-bottom:9px}
      .mtile{width:100%;height:79px;padding:8px 12px;color:#ffd598;border:1px solid #b791656e;background:linear-gradient(105deg,#3b2634,#241e2b);display:flex;gap:11px;align-items:center;text-align:left;font-size:17px}
      .mtile+.mtile{margin-top:9px}
      .mtile i{font:30px Georgia;color:#ffd8a0}.mtile p{font-size:14px;line-height:1.42;font-weight:400;color:#e9ddde}
      .marts{display:flex;justify-content:space-between;gap:7px}
      .mart{--accent:#97ecdc;--hue:#116062;display:flex;flex-direction:column;align-items:center;justify-content:space-between;gap:3px;flex:1;color:var(--accent);text-align:center;border:1px solid var(--accent);background:radial-gradient(ellipse at 50% 0%,var(--hue),#141123 80%);box-shadow:0 4px 10px #0004,inset 0 0 0 3px #11152280;border-radius:8px;padding:8px 3px;height:167px}
      .mart.m1{--accent:#ffb2b6;--hue:#852746}.mart.m2{--accent:#d1bffc;--hue:#49367f}.mart.m3{--accent:#ffc486;--hue:#8e4928}
      .mart.m4{--accent:#a9d6ff;--hue:#2a5089}.mart.m5{--accent:#aae7b6;--hue:#206347}.mart.m6{--accent:#ffb89e;--hue:#8d3240}
      .mart.zero{border-color:#877a76;background:#19202a}.mart.zero svg,.mart.zero p{opacity:.65}
      .mart svg{height:36px;width:39px}.mart b{font-size:17px}.mart p{font-size:14px;color:#fff1e1;line-height:1.35;font-weight:400}
      .inc{display:flex;align-items:center;justify-content:space-between;width:100%;padding:1px 3px}
      .inc button{padding:0;width:26px;height:29px;background:#120e1fa6;font-size:18px;border-color:#dbcdbd77}
      .inc strong{font:bold 20px Georgia}
      .mstart{border-top:1px solid #bf9e7166;padding-top:12px;justify-content:space-between;color:#e1ddda;font-size:15px;line-height:1.7}
      .mstart b{color:var(--sea)}.mstart button{min-width:232px;font-size:21px}
      .mboard{position:absolute;inset:260px 0 auto;height:184px;text-shadow:0 2px 5px #001519}
      .mnums{display:flex;gap:25px;justify-content:center;align-items:center}
      .mnums.own{margin-top:14px}
      .mnum{width:62px;height:76px;border-radius:7px;background:linear-gradient(140deg,#fffef1,#ebdbbb);position:relative;display:grid;place-items:center;color:#341c26;border:1px solid #fff9df;box-shadow:0 4px 10px #040a1599,inset 0 0 0 3px #fffae3,inset 0 0 0 4px #bd9b72;text-shadow:none;font:bold 33px Georgia;padding:0}
      .own .mnum{width:72px;height:91px;font-size:40px}.own{gap:15px}
      .mnum em,.momentum .mnum small{position:absolute;color:#a43752;font:14px Georgia;top:4px;left:6px}
      .mnum em{top:auto;left:auto;bottom:4px;right:6px}
      .mnum.ace{color:#9b1e47}
      .mnum.back{background:repeating-linear-gradient(45deg,transparent 0 7px,#e5a77540 7px 8px),repeating-linear-gradient(-45deg,#49152f 0 7px,#e5a77544 7px 8px);color:#ffda83;border-color:#d6a262;box-shadow:0 3px 9px #1114,inset 0 0 0 3px #390f27,inset 0 0 0 4px #dba873}
      .mnum i{font:28px Georgia}.momentum .mnum.on{outline:3px solid #ffcb5f;opacity:1;filter:none;box-shadow:0 0 19px #ffc673ab}
      .own .mnum.on{transform:translateY(-5px)}
      .mnums{position:relative}
      .mnums:before{position:absolute;right:calc(50% + 154px);font-size:16px;color:#c1dedb;letter-spacing:2px}
      .mnums.own:before{content:"你"}.mnums.other:before{content:"她"}
      .momentum .mnums .mnum:not(.used):not(.on):disabled{opacity:.88;filter:none}
      .momentum .mstart .primary{color:#351520}
      .mdecide .primary:disabled{opacity:.78}
      .mnum.used{opacity:.28;filter:grayscale(1)}.mnum sup{position:absolute;top:-6px;right:-10px;background:#a02b49;color:white;border-radius:20px;padding:3px;font-size:17px}
      .mguide,.mright{position:absolute;left:82px;top:39px;text-align:left;max-width:295px}
      .mright{left:788px}.mboard small{color:#aed5cb;letter-spacing:1px;font-size:16px}
      .mboard h3{margin:6px 0;font-size:23px}.mboard p{color:#fff5d5;font-size:16px}
      .mdock{position:absolute;inset:auto 0 0;height:174px;background:linear-gradient(#08203177,#0c1221da 30%,#110d20f5);display:grid;grid-template-columns:274px 1fr 218px;gap:16px;padding:9px 28px 13px;align-items:center}
      .mplayer>.quiet{background:transparent!important;padding:5px 0!important;color:#ddcdbe!important;border:none!important}
      .mtags{display:flex;gap:8px;margin:13px 0 3px}.mtags button{font-size:15px;padding:3px 8px;display:grid;flex:auto}.mtags small{font-size:12px;color:var(--sea)}
      .mstation{display:flex;align-items:center;justify-content:center;gap:12px}
      .mart.cast{flex:none;width:127px;height:151px;padding:7px;gap:0}
      .cast small{font-size:13px;padding-top:4px;border-top:1px solid #dbc7ab55;width:100%}
      .mdecide{display:grid;gap:8px;text-align:center}
      .mdecide p{font-size:15px;color:#f9e9ce}
      .mdecide .primary,.mdecide .risk,.mstart .primary{font-size:20px;padding:12px;background:linear-gradient(115deg,#ffefbf,#e1a754);color:#3c1922;border:1px solid #fed994;box-shadow:0 3px 0 #935632}
      .mdecide .risk{background:linear-gradient(115deg,#9f2758,#811138);color:#fff2ba}
      .mfeedback{text-align:center;font-size:17px;line-height:1.6}
      .mfeedback p{font-size:16px;color:#f2e6dd}.mfeedback small{color:#ffe39f;font-size:15px}
      .mfeedback h2{font-size:28px;margin-bottom:5px}
      .momentum .popup{width:836px;padding:22px 28px}
      .momentum .popup p{font-size:16px}
      .mtraits,.mgifts{display:grid;grid-template-columns:1fr 1fr;gap:8px}
      .mtraits button,.mgifts button{text-align:left;padding:9px 15px}
      .mtraits button:disabled{opacity:.78}
      .mgifts{grid-template-columns:repeat(3,1fr);gap:14px;margin:16px 0}
      .mgifts button{height:140px;text-align:center;font-size:21px}
      .mgifts small,.mtraits small{display:block;font-weight:400;font-size:15px;color:#f9eee0;line-height:1.6}
      .mgifts small{margin-top:10px}
      @media(prefers-reduced-motion:no-preference){
        .mgifts{animation:enter .18s ease-out}
      }
      .table .felt{opacity:1}
      .battle.plain:before{content:"";position:absolute;inset:256px 0 0;z-index:-1;border-top:9px ridge #ac7946;background:radial-gradient(ellipse at 50% 0%,#145c61,#07131e 85%)}
      .battle{position:absolute;inset:0;isolation:isolate;background:linear-gradient(180deg,#0f0a15a0,transparent 13%,transparent 64%,#030a13c9);--bright:#ffe4a3;--ink:#160f1b;--rose:#ffb6ab}
      .battle .head{height:60px;gap:13px;background:linear-gradient(90deg,#0b0717a3,transparent 42%,transparent 60%,#0b0717aa);border:0}
      .battle .head .quiet{background:#130f1edb;color:#f4e9db;border:1px solid #ccb18259;border-radius:4px}
      .battle h1{font-size:23px}.battle .head span{font-size:16px;color:#efdec5}
      .salon{position:absolute;inset:0 0 auto;height:256px;overflow:hidden;pointer-events:none;z-index:-1}
      .battle .actor{position:absolute;height:271px;top:-6px;left:50%;filter:drop-shadow(0 3px 12px #0a0113c9) drop-shadow(0 0 2px #ffeddb70)}
      .salon:after{content:"";position:absolute;inset:auto 33% 0;height:15px;background:radial-gradient(ellipse at bottom,#07040a99,transparent 72%)}
      .salon:before{content:"";position:absolute;inset:0;background:linear-gradient(90deg,#0905148c 0%,#09051440 29%,transparent 42%,transparent 58%,#09051444 74%,#0b051288)}
      .phase2 .salon:before{box-shadow:inset 0 0 75px #b3411d77}
      .phase3 .salon:before{background:radial-gradient(ellipse at 50% 65%,#c3214555,transparent 57%);box-shadow:inset 0 0 95px #c4203885}
      .phase3 .actor{filter:drop-shadow(0 0 12px #ef345991)}
      .caption,.playerbank,.intent,.offer,.choices,.station,.playbar,.wager,.shoe,.deal,.starter,.brief{position:absolute}
      .battle .caption{left:24px;top:73px;right:auto;bottom:auto;width:344px;padding:8px 12px;background:linear-gradient(90deg,#0e0816dd,#0e081699 72%,transparent);text-shadow:0 2px 5px #000}
      .caption .row,.playerbank .row{display:flex;gap:14px;align-items:center}
      .battle .caption h2{font-size:25px;max-width:237px;text-overflow:ellipsis;overflow:hidden;white-space:nowrap}
      .phaseTag{color:var(--gold);font-size:15px;white-space:nowrap}.phase3 .phaseTag{color:#ffa8a1}
      .bank{display:flex;gap:16px;align-items:center;font-size:15px;color:#ece1e2;white-space:nowrap;text-shadow:0 1px 4px #000}
      .bank span{display:flex;gap:5px;align-items:center}.bank b{font:bold 21px Georgia}
      .bank svg{width:19px;height:19px}.bank span:first-child{color:var(--gold)}.bank span:nth-child(2){color:#b0deef}.bank span:last-child{color:#ffb6bf}
      .voice{position:absolute;top:166px;right:718px;width:max-content;max-width:337px;padding:11px 16px;font:600 17px/1.55 "Microsoft YaHei",sans-serif;background:linear-gradient(123deg,#fff3d8,#ecd6bd);color:#391f28;box-shadow:0 4px 15px #16081a80;border-radius:12px 0 12px 12px}
      .voice:after{content:"";position:absolute;left:99%;top:0;border:solid transparent;border-width:13px 16px 0 0;border-top-color:#f0dbc1}
      .voice p{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere}
      .intent{right:155px;top:54px;width:172px;height:197px;padding:9px 11px 6px;display:flex;flex-direction:column;align-items:center;background:radial-gradient(ellipse at 50% 4%,#9b294c,transparent 58%),linear-gradient(140deg,#371329,#170e1b);border:1px solid #efba86;border-radius:10px;box-shadow:0 6px 22px #050211ad,inset 0 0 0 3px #240f21,inset 0 0 0 4px #b08b69ac;color:#ffd6ac;text-align:center;text-shadow:0 1px 3px #140616}
      .intent .seal{display:flex;align-items:center;gap:13px;font:14px Georgia;color:#ffd594}
      .intent svg{width:43px;height:43px;filter:drop-shadow(0 1px 3px #07040a9e)}
      .intent b{font-size:18px;letter-spacing:.5px;line-height:25px;color:#ffcdba}
      .intent p{font-size:15px;line-height:1.37;color:#fff4e4;margin:auto 0}
      .intent small{display:block;line-height:27px;border-top:1px solid #e8c77f66;width:96%;font-size:14px;color:#ffe6a3}
      .intent.calm{background:radial-gradient(ellipse at 50% 4%,#245a58,transparent 58%),linear-gradient(120deg,#143735,#14141f);border-color:#9ed2bd}
      .intent.calm b,.intent.calm .seal{color:#a8edcf}
      .battle h3{font-size:20px;color:var(--bright)}
      .brief{inset:275px 0 0;display:flex;align-items:center;flex-direction:column;gap:11px;text-shadow:0 2px 5px #09131d}
      .brief .summary{display:flex;align-items:center;gap:16px;font-size:16px}
      .brief h2{color:#ffe9b5;font-size:26px;letter-spacing:2px}
      .brief .rule{font-size:16px;color:#f8eadb}
      .brief .pick{display:flex;gap:9px;align-items:center}
      .brief .pick button{padding:6px 17px;color:#d1dfdd;background:#0a1c28c9;line-height:1.25;border-color:#8ea9ad7d}
      .brief .pick button.active{color:#ffe5a0;border-color:#e9c181;box-shadow:inset 0 -2px #e9c181}
      .brief .pick button small{font-weight:400;margin-left:9px;color:#e1d9cd}
      .brief .primary{font-size:21px;min-width:256px;margin-top:12px}
      .brief .loadout{display:flex;gap:16px;align-items:center;justify-content:center;margin-top:4px}
      .brief .kit{position:relative}.kit .copies{position:absolute;right:-8px;top:-5px;color:#301820;min-width:30px;padding:2px 6px;text-align:center;background:var(--bright);border:1px solid #fff5c9;border-radius:14px;font:bold 17px Georgia;box-shadow:0 2px 6px #090b18b0;text-shadow:none}
      .brief .kit.unused{opacity:.53}
      .brief .sidebox{width:246px;font-size:16px;line-height:1.65;padding:0 12px}
      .brief .sidebox p{margin:6px 0}.brief .sidebox:last-child{padding-left:14px}
      .brief .sidebox:first-child{text-align:right}.brief .sidebox:first-child p{color:#bbead9}
      .brief .sidebox .primary{min-width:0;width:100%;padding:10px}
      .battle .deal{left:50%;transform:translateX(-50%);display:flex;align-items:center;isolation:isolate}
      .deal.far{top:271px;height:72px;--w:52px;--h:70px;--tilt:24deg;--digit:28px}
      .deal.near{top:350px;height:84px;--w:64px;--h:84px;--tilt:12deg;--digit:36px}
      .deal .cards{width:auto;gap:7px;justify-content:center;transform:perspective(850px) rotateX(var(--tilt));transform-origin:center}
      .battle .card{animation:none;height:var(--h);width:var(--w);padding:0;flex-shrink:0;font-size:var(--digit);line-height:1;border-radius:6px;box-shadow:0 2px 0 #a98864,0 6px 8px #08040c8c,inset 0 0 0 3px #f2e4cd,inset 0 0 0 4px #b69869}
      .battle .card b,.battle .card em{font-size:12px}
      .battle .card.cover{border-color:#eac894;color:#f9d698;box-shadow:0 2px 0 #a98069,0 6px 8px #08040c8c,inset 0 0 0 3px #44132b,inset 0 0 0 4px #d3a773}
      .battle .card.cover strong{height:33px;width:33px;font:22px/32px Georgia}.battle .card.peek{cursor:pointer;box-shadow:0 0 0 2px #ffd36b,0 0 14px #ffc66770,0 5px 6px #09081088}
      .card.peek small{display:block;position:absolute;bottom:3px;left:0;right:0;padding:4px 0;background:#37122eee;color:#ffde95;font:bold 13px/1 sans-serif}
      .card.peek.cover strong{margin-bottom:14px}
      .battle .card.peek{z-index:1}.battle .card.peek:not(.cover){padding-bottom:13px}
      .battle .card.peek:not(.cover) em{display:none}
      .deal .total,.deal .whose{position:absolute;white-space:nowrap;display:flex;gap:8px;align-items:center;text-shadow:0 2px 5px #001112}
      .total{left:100%;margin-left:22px;font:bold 33px/1 Georgia;color:white}.near .total{font-size:38px}
      .total small{font:15px "Microsoft YaHei"}.whose{right:100%;margin-right:20px;font-size:16px;color:#c3dbd6}
      .deal.current .whose,.deal.current .total{color:#ffe19c}.deal.current:before{content:"";position:absolute;inset:-7px -80px;background:radial-gradient(ellipse,#fbb75f45,transparent 72%)}
      .total.warn{color:#ffaaa4}.total.mint{color:#91f6c9}
      .wager,.shoe{top:292px;color:#e8e6d2;font-size:15px;text-align:center;text-shadow:0 2px 4px #001414}
      .wager{left:136px;top:317px;min-width:139px}
      .wager b{color:#ffdf94;font-size:20px}.wager .chiptray{height:53px;display:flex;justify-content:center;gap:3px;align-items:flex-end;margin-bottom:8px}
      .wager .pile{display:block;position:relative;width:45px}
      .pile i{position:absolute;width:44px;height:23px;left:0;border-radius:50%;background:repeating-conic-gradient(var(--paint) 0 28deg,#f6dcac 28deg 39deg);box-shadow:0 2px var(--shade),0 4px 3px #00121f88;bottom:calc(var(--i)*4px)}
      .pile i:after{content:'◆';position:absolute;inset:3px 6px;background:var(--paint);border:1px solid #ffefa2a8;border-radius:50%;font:13px/15px Georgia;color:#fce4b7}
      .shoe{right:164px;top:295px;cursor:pointer;background:none;border:0;font-weight:400;padding:0}
      .shoe .stack{display:grid;place-items:center;color:#eecd86;width:61px;height:77px;font:30px Georgia;border-radius:5px;margin:0 auto 14px;transform:perspective(270px) rotateX(26deg) rotateZ(11deg);border:2px solid #f7d38d;background:repeating-linear-gradient(45deg,transparent 0 7px,#e5a77533 7px 8px),repeating-linear-gradient(-45deg,#431633 0 7px,#e5a77555 7px 8px);box-shadow:inset 0 0 0 3px #431633,inset 0 0 0 4px #cb9458,0 2px #d8bd97,0 4px #866e5c,0 6px #ecd7ad,0 8px #a08773,0 10px #caaf8b,0 16px 11px #00151fb0}
      .playbar{left:0;right:0;bottom:0;height:178px;text-shadow:0 2px 4px #001118;background:linear-gradient(transparent,#03111b69 36%,#080914bc)}
      .playerbank{left:27px;width:257px;top:34px}.playerbank h3{font-size:23px}.playerbank .bank{margin-top:7px}
      .playerbank small{font-size:15px;color:#d1dedb}.playerbank p{font-size:15px;line-height:1.5;margin-top:11px;color:#e7d9ba}
      .station{inset:0 269px;display:flex;align-items:center;justify-content:center;gap:12px}
      .choices{right:28px;top:0;height:100%;width:224px;display:flex;flex-direction:column;justify-content:center;gap:9px;text-align:center}
      .choices p,.choices h3{font-size:16px;color:#f6ead7}
      .choices button{width:100%;min-height:48px;font-size:18px;line-height:1.2;padding:9px 5px;border-radius:5px}
      .choices button:not(.primary):not(.red){background:linear-gradient(120deg,#221421ed,#352032e8);border-color:#ad8a64}
      .choices .primary,.brief .primary{background:linear-gradient(118deg,#fff0c2,#e3ae58);box-shadow:0 3px 0 #8d552e,0 3px 12px #e6a05833;color:#341823;border-color:#ffde93}
      .choices button small{display:block;font-size:14px;margin-top:4px;font-weight:400}
      .choices .red{background:linear-gradient(120deg,#b53244,#741b36)}
      .tactic{--accent:#ffd28a;--tint:#6e3422;--deep:#261221;position:relative;display:flex;flex-direction:column;align-items:center;justify-content:space-between;flex:none;gap:0;width:124px;height:160px;padding:8px 7px 7px;line-height:1.2;text-align:center;font-weight:400;border:1px solid #f4ce88;border-radius:9px;background:radial-gradient(ellipse at 50% 16%,var(--tint),transparent 51%),linear-gradient(145deg,var(--deep),#130f20 80%);box-shadow:inset 0 0 0 3px var(--deep),inset 0 0 0 4px #d0ab689c,0 2px 0 #725535,0 7px 12px #0007;color:#fff4dd;text-shadow:0 1px 2px #070814}
      .s0{--accent:#ffbfba;--tint:#942e55;--deep:#3a122b}
      .s1{--accent:#8ff0ee;--tint:#116276;--deep:#052934}
      .s2{--accent:#cfbaff;--tint:#58438c;--deep:#211937}
      .s3{--accent:#ffd381;--tint:#ab542e;--deep:#381927}
      .tactic:before,.tactic:after{content:'✧';position:absolute;top:11px;color:var(--accent);font-size:15px}
      .tactic:before{left:12px}.tactic:after{right:12px}
      .tactic .sigil{display:block;width:47px;height:47px;color:var(--accent);filter:drop-shadow(0 1px 3px #07040a9e)}
      .tactic strong{font-size:18px;letter-spacing:1px;color:var(--accent)}
      .tactic .effect{height:38px;display:grid;place-items:center;line-height:1.32;font-size:14px;color:#fff8ed}
      .tactic .cost{font-size:13px;color:#f4d8a4;line-height:22px;display:block;width:93%;border-top:1px solid #eacc8e5e;white-space:nowrap}
      .tactic .cost:before{content:"◇";color:var(--accent);padding-right:3px}
      .battle button.tactic:hover:not(:disabled),.battle button.tactic:focus-visible{transform:translateY(-5px);filter:brightness(1.15)}
      .battle button.tactic.selected,.battle button.tactic.selected:hover:not(:disabled){transform:translateY(-9px);border-color:#fff2a0;box-shadow:0 0 0 2px #ffce63,0 0 20px #fdc75277,inset 0 0 0 3px var(--deep),inset 0 0 0 4px #ffdda1}
      .selected .seq{position:absolute;right:-6px;top:-5px;background:#ffda81;color:#2a1623;font-size:15px;font-weight:bold;line-height:24px;min-width:25px;border-radius:15px;text-shadow:none;z-index:2}
      .selected .cost.risk{color:#ffb1a9;font-weight:bold}
      .tactic:disabled{opacity:.72;filter:saturate(.4)}
      .station .readout{text-align:center;width:100%;padding:12px 10px}
      .readout h3{font-size:24px;margin-bottom:9px}
      .readout p{color:#f3efdf;font-size:17px;line-height:1.6}
      .readout small{color:var(--gold);font-size:15px;display:block;margin-top:5px}
      .readout .outcome{font-size:28px}.readout h3.warn{color:#ffa9b0}.readout h3.mint{color:#a7f9da}
      .seer{text-align:center}.seer>.row{gap:14px;margin:7px auto 0;justify-content:center}
      .seer button{background:linear-gradient(135deg,#fff8e9,#ecd4ad);color:#451a2c;display:grid;place-items:center;font:bold 32px Georgia;padding:10px 7px;border:2px solid white;min-width:76px;height:95px;box-shadow:inset 0 0 0 2px #b88a53,0 5px 13px #0007}
      .seer button small{font:14px "Microsoft YaHei",sans-serif}.seer button.active{border-color:#ffcc55;box-shadow:0 0 14px #ffbf64b3,inset 0 0 0 2px #a76c45}
      .battle .popup{max-height:575px;overflow:auto;background:linear-gradient(120deg,#211825,#141020);box-shadow:inset 0 0 0 5px #15101d,inset 0 0 0 6px #cfab6b5e,0 10px 40px #000a}
      .battle .popup p{font-size:17px}.battle .popup .history{max-height:222px}
      .battle .list{max-height:340px}.battle .list button span{overflow-wrap:anywhere;min-width:0}
      .battle .list .thumb{flex-shrink:0}
      .arrange{display:flex;gap:26px;justify-content:center;padding:16px 0}
      .arrange .row{margin-top:16px;gap:12px;justify-content:center;font-size:19px}
      .arrange button{padding:4px 10px;font-size:18px}
      `;
    }
    // 图标和文字跟着牌走。手牌、让局挑牌和配牌共用同一张牌面。
    const emblems = [
      '<path d="M14 29a18 15 0 0 1 31-10M49 25a15 15 0 0 1 1 5c0 9-8 16-18 16h-5l-11 7 2-11M22 28h3m6 0h3m6 0h2"/><path stroke-width="5" d="M11 51 53 11"/>',
      '<path d="M6 32Q32 1 58 32Q32 63 6 32Z"/><circle cx="32" cy="32" r="10"/><path d="M32 4v6m0 44v6M14 12l4 5m28 0 4-5m-36 40 4-5m28 0 4 5"/><path fill="currentColor" d="M32 26l2 4 4 2-4 2-2 4-2-4-4-2 4-2Z"/>',
      '<circle cx="32" cy="14" r="7"/><path d="M18 21h28l10 30H8zM32 27v17m-7-7 7 7 7-7M16 57h32"/>',
      '<path d="M16 39 7 34 23 6l25 14-6 10M17 45l-4-1 11-31 27 10-2 6M27 22l17 5-8 28-17-5Z"/><path d="M32 34v11m-6-6h12M44 42h14m-6-7 7 7-7 7"/>'
    ];
    const effects = [
      '封锁对手本手<br>的出千技能',
      '查看顶部三张<br>重排后先手摸',
      '比较顶部两张<br>大牌放到最前',
      '迫使对手摸一张<br>可打断神抽'
    ];
    function tactic(id,key='',order=0,disabled=false) {
      const tag=key?'button':'div';
      const binding=key?' data-key="'+key+'"'+(key.startsWith('slot')?' aria-pressed="'+(order>0)+'"':'')+(disabled?' disabled':''):'';
      return `<${tag} class="tactic s${id} ${order?'selected':''}"${binding}>
        <svg aria-hidden="true" class="sigil" viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">${emblems[id]}</svg>
        <strong>${skills[id].name}</strong><span class="effect">${effects[id]}</span>
        <span class="cost ${order===2?'risk':''}">消耗 1 张${order===2?' · 过载':''}</span>
        ${order?'<span class="seq">'+order+'</span>':''}</${tag}>`;
    }
    function bank(chips,armor,hp) {
      const shapes=[
        '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><path d="M12 2v4m0 12v4M2 12h4m12 0h4M5 5l3 3m8 8 3 3M5 19l3-3m8-8 3-3"/>',
        '<path d="M12 2 3 6v6c1 5 4 8 9 10 5-2 8-5 9-10V6Z"/><path fill="currentColor" d="M12 6v12c3-2 5-4 5-9Z"/>',
        '<path fill="currentColor" d="M12 21 3 12C-2 4 8 0 12 7c4-7 14-3 9 5Z"/>'
      ];
      return '<div class="bank">'+[chips,armor,hp].map((x,i)=>`<span><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7">${shapes[i]}</svg>${['筹码','护甲','生命'][i]} <b>${x}</b></span>`).join('')+'</div>';
    }
    function bossBrief(s,d) {
      const r=rival(s,d), ready=sum(s.build)===8;
      const sets=decks.map((v,i)=>button('build'+i,v.name,v.hint,v.counts.every((n,j)=>s.build[j]===n)?'active':'')).join('');
      return `<div class="brief">
        <div class="summary"><h2>${esc(r.name)}</h2><span>比她更接近 21 点就赢，超过就爆牌。耗尽筹码，破甲后击败她。</span></div>
        <div class="pick">${sets}${button('custom','自配 '+sum(s.build)+'/8')}</div>
        <div class="loadout"><div class="sidebox"><h3>一场只带 8 张</h3><p>每手补 1 张，最多留 3 张。<br>用两张不同技能，赌注翻倍。</p></div>
          ${s.build.map((n,i)=>'<div class="kit '+(n?'':'unused')+'">'+tactic(i)+'<span class="copies">×'+n+'</span></div>').join('')}
          <div class="sidebox"><h3>起手 ${s.chips} 筹码</h3><p>输扣 ${s.bet} 枚，花 ${s.yieldCost} 枚让局<br>可耗她一招，自己挑牌。</p>
          ${button(ready?'begin':'custom',ready?'开始挑战':'还差 '+(8-sum(s.build))+' 张','','primary')}</div></div>
          <div class="rule">三阶段护甲　${r.phases.map(p=>p.armor).join('　→　')}　　　${tricks[phase(s,d).trick].counter}</div>
      </div>`;
    }
    function bossDock(s,d,exit) {
      const legal=actions(s), own=s.hands[0], t=tricks[s.intent], score=sum(s.player);
      const bar=(note,content,commands)=>`<div class="playbar">
        <div class="playerbank"><div class="row"><h3>你</h3><small>手牌 ${own.length} / 3　牌组剩 ${s.piles[0].length} 张</small></div>
        ${bank(s.chips,s.playerArmor,s.hp)}<p>${esc(note)}</p></div>
        <div class="station">${content}</div><div class="choices">${commands}</div></div>`;
      const info=(title,text,note='',cls='')=>`<div class="readout"><h3 class="${cls}">${esc(title)}</h3>
        <p>${esc(text)}</p>${note?'<small>'+esc(note)+'</small>':''}</div>`;
      const canPick=own.length<3 && s.piles[0].length>0;
      const hint=s.bonus?'破甲追击 · 再赢伤害翻倍':s.peek?'再点暗牌可以盖回去。':'点近处的牌背，偷看自己的暗牌。';
      if(s.stage==='plan'){
        const n=s.selected.length, rich=s.chips>=s.yieldCost;
        const use=own.map((id,i)=>tactic(id,'slot'+i,s.selected.indexOf(i)+1,!legal.includes('slot'+i))).join('');
        const title=n===2?'过载 · 赌注 '+s.bet+' → '+s.bet*2:n===1?(new Set(own).size>1?'再选一张，赌注翻倍':'点选中的牌可取消'):
          !own.length?'技能已用完':s.intent==='rest' && own.includes(0)?'她没出千，禁言可留':'点选技能，或保留手牌';
        return bar(hint,use||info('技能牌已用完','用数字牌决胜，越接近 21 越好。'),
          '<h3>'+title+'</h3>'+button('commit',[own.length?'留牌，直接比点':'开始比点','使用这张技能','过载出击　×2'][n],'',n===2?'red':'primary')+
          button('yield',rich?(canPick?'让局挑牌':'让局留牌')+'　−'+s.yieldCost+' 筹码':'让局需 '+s.yieldCost+' 筹码','','',!rich));
      }
      if(s.stage==='reserve'||s.stage==='yield'){
        const text='保留手牌'+(s.intent==='rest'?'':'，耗掉一次'+t.name)+(s.bonus?'，放弃追击':'');
        return bar(text,canPick ? [...new Set(s.piles[0])].sort().map(id=>tactic(id,'reserve'+id)).join('') :
          info('确认让局？',own.length===3?'手里已有 3 张牌，不能再拿。':'牌组已空，不能再拿。'),
          '<h3>让局花 '+s.yieldCost+' 筹码</h3>'+(canPick?'<p>选一张牌，拿牌并让局</p>':button('pay','确认让局','','primary'))+button('back','返回选牌'));
      }
      if(s.stage==='scry'){
        const first=s.first?'她先抽':'你先抽';
        return bar(first+(s.queue.some(x=>x.id===2)?'，铅块会把前两张中大的移到最前':'，从左往右抽'),
          '<div class="seer"><h3>透视洗牌 · 点一张移到最前</h3><div class="row">'+s.arrangement.map((x,i)=>button('move'+i,x,i?'移到最前':'当前堆顶',i?'':'active')).join('')+'</div></div>',
          button('confirm','按这个顺序打','','primary'));
      }
      if(s.stage==='turn'){
        const forced=s.force[0], known=s.known[0];
        const unknown=numbers.filter(x=>!s.player.includes(x)&&!s.dealer.slice(1).includes(x));
        const safe=unknown.filter(x=>x+score<=21).length;
        const text=known.length?'已知牌序　'+known.join(' → '):!s.peek?'点击你的牌背查看暗牌，再决定是否要牌。':
          '未见的 '+unknown.length+' 张牌中有 '+safe+' 张不会让你爆牌，含她的暗牌。';
        const title=s.turn?'她正在行动':forced?'你必须要一张牌':s.peek&&score>21?'你爆牌了':s.peek&&score===21?'正好 21 点':'要不要再拿一张？';
        const help=s.turn?'她看不到你的暗牌。':forced&&s.forcedMax?t.rules[s.phase]:
          s.peek&&score>21?'她还不知道。如果她也爆牌，这手平局。':s.peek&&score===21?'停牌，等她亮出暗牌。':text;
        const stop=s.peek && score>=16 && !forced;
        return bar(hint,info(title,help,s.log[s.log.length-1]),s.turn?'<p>等待对手…</p>':
          button('hit','要牌　＋1 张','',!stop?'primary':'',s.peek&&!legal.includes('hit'))+
          button('stand',!s.peek?'停牌':score>21?'停牌　等她亮牌':'停牌　保留 '+score+' 点','',stop?'primary':'',forced));
      }
      const result=s.lastRound, over=s.status!=='playing';
      const title=over?(s.status==='won'?'挑战成功':'挑战失败'):result.conceded?'让局成功':
        result.kind==='win'?'你赢了这手':result.kind==='lose'?'你输了这手':'平局';
      const next=s.weakBreakCount>s.phase&&s.weakBreakCount<3;
      const status=s.bonus?'再赢伤害翻倍，平局保留，输掉失效。':over?'':s.charges?'她还剩 '+s.charges+' 次'+t.name+'。':
        rival(s,d).buy&&s.bossChips>=2*s.bet?'下手她会花 '+s.bet+' 筹码续招。':'本阶段出千已耗尽。';
      return bar(s.wins+' 胜　'+s.losses+' 负　'+s.pushes+' 平',
        info(title,result.text,status,'outcome '+(result.conceded||result.kind==='push'?'':result.kind==='win'?'mint':'warn')),over?
        button('again','再战一次','','primary')+(exit?button('leave','结束挑战'):d.dark.rivals.length>1?button('rivals','选择 BOSS'):''):
        button('next',next?'进入第 '+(s.weakBreakCount+1)+' 阶段':'下一手','','primary'));
    }
    const marks={
      draw:'<path d="m14 41-6-23 22-6 2 6M21 45 19 20h17m-9 25 7-32 24 5-8 33Z"/><path fill="currentColor" d="m42 22 2 8 6 4-8 2-4 6-1-8-5-4 7-1Z"/>',
      crown:'<path d="m7 21 13 11 12-19 12 19 13-11-6 25H13Zm7 31h36"/><path fill="currentColor" d="m32 27 4 7-4 6-4-6Z"/><circle cx="32" cy="9" r="3"/>',
      guard:'<path d="M32 6 9 15v15q1 18 23 28 22-10 23-28V15Z M21 27h22M21 36h22"/>',
      trap:'<path d="M10 22V9h44v13M10 36v19h44V36M22 14v13h-9l19 21 19-21h-9V14"/>',
      rest:'<circle cx="32" cy="32" r="23"/><path d="M16 48 48 16 M20 27l6-7 5 6m1 12 6 6 7-7"/>'
    };
    function intentCard(id,title,desc,note,quiet=false) {
      return `<div class="intent ${quiet?'calm':''}">
        <div class="seal">✦<svg aria-hidden="true" viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="3">${marks[quiet?'rest':id]}</svg>✦</div>
        <b>${esc(title)}</b><p>${esc(desc)}</p><small>${esc(note)}</small></div>`;
    }
    function bossBoard(s,d,img,popup,exit) {
      const f=phase(s,d), r=rival(s,d), brief=s.stage==='brief', ended=s.status!=='playing';
      let quote=f.line;
      if (s.lastRound) quote=(s.lastRound.conceded&&r.passLine)||(s.lastRound.kind==='win'?f.loseLine:
        s.lastRound.kind==='lose'?f.winLine:'这一手算平。')||quote;
      else if (s.enemyStood) quote=r.stopLine||'我停牌。';
      else if (s.dealer.length>2) quote=r.takeLine||'再来一张。';
      else if (s.intent==='rest') quote=r.restLine||'接下来就看运气了。';
      else if (s.active==='rest') quote=r.blockLine||'这招被你看穿了。';
      function line(enemy) {
        const hand=enemy?s.dealer:s.player, mask=s.dealerHidden&&(enemy||!s.peek);
        const cards=hand.map((n,i)=>{
          const peek=!i&&!enemy&&s.dealerHidden;
          const tag=peek?'button':'div';
          const label=peek?(mask?'查看自己的暗牌':'盖回自己的暗牌'):!i&&mask?'对手暗牌':'';
          const attrs=peek?' data-key="peek" aria-pressed="'+!mask+'"':'';
          const face=!i&&mask?'<strong>?</strong>':'<b>'+n+'</b>'+n+'<em>◆</em>';
          return `<${tag} class="card${!i&&mask?' cover':''}${peek?' peek':''}"${attrs}${label?' aria-label="'+label+'"':''}
            style="margin-left:${i&&hand.length>4?-Math.ceil((hand.length-4)*(enemy?59:73)/(hand.length-1)):0}px">
            ${face}${peek?'<small>'+(mask?'点击查看':'盖回去')+'</small>':''}</${tag}>`;
        }).join('');
        const points=mask?sum(hand.slice(1))+' + ?':enemy?s.lastRound?.dealer??sum(hand):sum(hand);
        const stood=enemy?s.enemyStood:s.playerStood;
        const current=s.stage==='turn'&&s.turn===Number(enemy);
        const who=(enemy?'对手':'你')+(s.lastRound?'':stood?' · 停牌':current?' · 行动中':'');
        const added=enemy&&!mask&&points>sum(hand)?'<small>已加 '+(points-sum(hand))+' 点</small>':'';
        return `<div class="deal ${enemy?'far':'near'} ${current?'current':''}">
          <span class="whose">${who}</span><div class="cards">${cards}</div>
          <div class="total ${points>21?'warn':points===21?'mint':''}">${points}${added}</div></div>`;
      }
      function warning(){
        if (s.stage==='roundOver' && s.weakBreakCount===s.phase+1 && s.phase<2) {
          const next=r.phases[s.phase+1], upgraded=tricks[next.trick];
          return intentCard(next.trick,'下阶段 · '+upgraded.name,upgraded.rules[s.phase+1],
            '护甲 '+next.armor+'　出千 '+next.charges+' 次');
        }
        const id=brief?f.trick:s.intent, t=tricks[id], calm=id==='rest', stopped=!calm && s.active==='rest';
        const note=brief?(r.buy?'续招消耗 '+s.bet+' 筹码':'首阶段 '+f.charges+' 次'):calm?'剩余 0 次':
          s.bought?'花 '+s.bet+' 筹码续招':s.spent?'剩余 '+s.charges+' 次':'含本手剩 '+s.charges+' 次';
        const title=calm?t.name:stopped?t.name+'已被打断':'出千 · '+t.name;
        const desc=stopped?'这手她只能正常抽牌。':s.active==='trap'&&s.locked[0].includes(1)?
          '透视挡住了大牌。仍须先摸排好的第一张。':t.rules[s.phase];
        return intentCard(id,title,desc,note,calm||stopped);
      }
      function tableItems(){
        const double=(s.stage==='plan'?s.selected:s.locked[0]).length===2;
        const pile=(n,paint,shade)=>'<div class="pile" style="--paint:'+paint+';--shade:'+shade+'">'+
          Array.from({length:n},(_,i)=>'<i style="--i:'+i+'"></i>').join('')+'</div>';
        return `<div class="wager"><div class="chiptray">${pile(3,'#b43350','#5f1124')+pile(double?8:5,'#d89437','#8a4b19')}</div>
          ${double?'过载':'赌注'}　<b>${s.bet*(double?2:1)}</b></div>
          <button class="shoe" data-key="shoe"><span class="stack">♛</span>余牌 ${s.deck.length} 张</button>`;
      }
      return `<div class="battle phase${s.phase+1}${d.background?'':' plain'}">
        <div class="salon">${f.portrait?'<img class="actor" data-asset="'+esc(f.portrait)+'" alt="'+esc(f.name)+'" src="'+esc(img(f.portrait))+'">':'<div class="noart">♛</div>'}</div>
        <div class="head"><div class="brand">♛</div><h1>${esc(d.title||d.name)}</h1>
          ${brief?'':'<span>第 '+(s.roundsPlayed+(s.lastRound?0:1))+' 手</span>'}<div class="sp"></div>
          ${brief&&d.dark.momentum?button('momentum','蓄势对决','','quiet'):''}
          ${(brief||ended)&&d.dark.rivals.length>1?button('rivals','选择 BOSS','','quiet'):''}
          ${brief?'':button('log','余牌与记录','','quiet')}${button('help','玩法','','quiet')}
          ${exit||!brief?button(ended?'leave':'quit',exit?'退出':'重开','','quiet'):''}</div>
        <div class="caption"><div class="row"><h2>${esc(f.name)}</h2><span class="phaseTag">阶段 ${s.phase+1} / 3</span></div>
          ${bank(s.bossChips,s.weakBreakCount>s.phase?0:s.armor,s.bossHp)}</div>
        ${quote?'<div class="voice"><p>'+esc(quote)+'</p></div>':''}${warning()}
        ${brief?bossBrief(s,d):tableItems()+line(true)+line(false)+bossDock(s,d,exit)}
        ${modal(popup,s,d,img,exit)}</div>`;
    }
    function battleHelp(s,d) {
      const r=rival(s,d);
      return `<p><b>① 比点</b>　双方各发一明一暗。点近处牌背私下看牌，再点盖回。共用 1～11 各一张，轮流要牌或停牌。最接近 21 点的赢，超过就爆牌，同点或双爆平局。</p>
        <p><b>② 看出千，再选技能</b>　共 8 张，用掉不补回。每手抽 1 张，最多存 3 张。可留牌或用 1 张，用 2 张不同的牌会让双方赌注翻倍。通常她先摸，透视让你先摸，强制续牌让她先摸，强塞大牌优先。</p>
        <p><b>③ 让局</b>　花 ${s.yieldCost} 筹码，保留手牌、消耗她这手的出千。有空位且牌组有牌时，可额外挑一张技能。${r.buy?'她有至少 '+s.bet*2+' 筹码时，能花 '+s.bet+' 枚再买一次出千。':''}</p>
        <p><b>④ 同一个 BOSS 连打三阶段</b>　输家先扣 ${s.bet} 筹码，付不起时每欠一份扣 1 格护甲，没甲才扣命。破甲后再赢伤害翻倍，平局保留，输或让局失效。生命归零落败。</p>
        ${r.phases.map((f,i)=>'<div><b>阶段 '+(i+1)+'　'+tricks[f.trick].name+' × '+f.charges+'</b>　'+tricks[f.trick].rules[i]+'</div>').join('')}`;
    }
    function styles() {
      return `
      :host{display:block;background:#100d19;overflow:hidden;color:#fbf3e7;user-select:none;touch-action:manipulation;color-scheme:dark}
      *{box-sizing:border-box}
      .table{position:absolute;left:50%;top:50%;transform-origin:0 0;width:1104px;height:621px;overflow:hidden;isolation:isolate;
        background:radial-gradient(ellipse at 22% 26%,#573048 0%,#241629 38%,#16101f 77%);font:16px/1.45 "Microsoft YaHei","PingFang SC",sans-serif;--gold:#f4d392;--pale:#cebfcf;--edge:#ae8a604f}
      .felt{position:absolute;inset:0;z-index:-1;width:100%;height:100%;object-fit:cover;opacity:.58}
      .table:after{content:"";position:absolute;inset:7px;pointer-events:none;border:1px solid #ecbd733c;z-index:5}
      .head,.row,.line,.actions,.choice,.label,.health,.track,.info,.tools{display:flex;align-items:center}
      .head{height:62px;padding:0 24px;gap:18px;background:#120e1be8;border-bottom:1px solid var(--edge)}
      h1,h2,h3,p{margin:0}h1,h2,.serif{font-family:"Songti SC","STSong","SimSun",serif}
      h1{font-size:24px;letter-spacing:2px;color:var(--gold);white-space:nowrap;max-width:345px;overflow:hidden;text-overflow:ellipsis}
      .brand{font-family:Georgia;font-size:29px;color:var(--gold)}.head small{font:13px Georgia;letter-spacing:3px;color:#c9a678}
      .head span{border-left:1px solid var(--edge);padding-left:17px}.sp{flex:1}
      button{font:inherit;font-weight:600;border:1px solid #8f7458;background:linear-gradient(#3d3044,#231a30);color:#ffe6b0;padding:9px 17px;cursor:pointer;border-radius:6px;line-height:1.45;transition:filter .14s,transform .14s}
      button:hover:not(:disabled),button:focus-visible{border-color:#ffe6b7;filter:brightness(1.25);transform:translateY(-2px);outline:none}
      button:active{transform:translateY(1px)}button:disabled{filter:saturate(.25);opacity:.55;cursor:default}
      button.primary{background:linear-gradient(110deg,#ffe9b5,#e8bb75);color:#311d28;border-color:#f4daa3}
      button.red{background:#81233c;color:#fff0e6;border-color:#ed8291}
      button.quiet{font-size:15px;font-weight:400;color:#efdcbd;padding:6px 12px;background:#201723;border-color:#7e654c80}
      .portrait{position:absolute;left:8px;top:62px;width:411px;height:397px;overflow:hidden;background:linear-gradient(110deg,#1f122a22,#341e3e55),radial-gradient(ellipse at 50% 45%,#ab65856b,transparent 70%)}
      .halo{position:absolute;width:343px;height:343px;border-radius:50%;border:1px solid #e6ba7b80;box-shadow:0 0 0 7px #edb95c12,0 0 0 13px #edb95c10;left:34px;top:20px}
      .actor{position:absolute;top:1px;left:50%;height:413px;max-width:none;transform:translateX(-50%);filter:drop-shadow(0 6px 9px #08000b6e)}
      .noart{position:absolute;top:48px;left:0;width:100%;font:180px Georgia;text-align:center;color:#e0c396}
      .caption{position:absolute;bottom:0;left:0;right:0;padding:60px 22px 15px;background:linear-gradient(transparent,#160e1edb 40%,#15101f)}
      h2{font-size:28px;color:#fff0d0;letter-spacing:1px}.caption .row{gap:13px}.caption p{font-size:16px;margin-top:5px;line-height:1.55}
      .badge{font-size:14px;color:#ffdfa9;padding:2px 9px;background:#311a31;border:1px solid #b78666;border-radius:3px}
      .board{position:absolute;left:419px;top:62px;right:8px;height:397px;padding:0 22px;background:linear-gradient(113deg,#21172beb,#15111fee);border-left:1px solid var(--edge)}
      .line{height:134px;gap:12px}.info{width:135px;flex-shrink:0;flex-direction:column;align-items:start;gap:4px}
      .label{gap:8px;color:var(--pale);font-size:15px}.big{font:bold 33px Georgia;color:white;line-height:1.16}
      .health{font-size:15px;gap:11px;color:var(--gold);white-space:nowrap}.hp,.warn{color:#ffa0aa}.mint{color:#90e7cc}
      .ribbon{display:flex;gap:5px;align-items:center;color:#e4ca9a;font-size:15px}.ribbon i{display:inline-block;width:23px;height:7px;transform:skewX(-20deg);background:#5b4559}
      .ribbon i.on{background:#ecc389;box-shadow:0 0 8px #e6b35e26}.ribbon i.done{background:#a83b61}
      .cards{display:flex;width:354px;align-items:center;gap:9px}
      .card{flex:none;position:relative;background:linear-gradient(140deg,#fffdf0,#f2e3c9);color:#351f30;height:101px;width:72px;border-radius:8px;border:2px solid #fff3db;box-shadow:0 5px 13px #04000958,inset 0 0 0 3px #f2e4cd,inset 0 0 0 4px #b69869;display:grid;place-items:center;font:bold 41px Georgia}
      .card:nth-child(even){color:#9d284a}.card b{font:14px Georgia;position:absolute;top:5px;left:7px}.card em{position:absolute;font:14px Georgia;right:7px;bottom:5px}
      .card.cover{background:repeating-linear-gradient(45deg,transparent 0 7px,#ddb16b50 7px 8px),repeating-linear-gradient(-45deg,#592141 0 7px,#ddb16b 7px 8px);color:#fce0a7;border-color:#cd995a;box-shadow:inset 0 0 0 4px #44132b,inset 0 0 0 5px #d3a773}
      .cover strong{height:46px;width:43px;border:1px solid var(--gold);border-radius:50%;background:#421732;text-align:center;font:30px/44px Georgia}
      .card small{font:12px "Microsoft YaHei";position:absolute;bottom:5px;left:6px;color:#744321}
      .side{flex:1;text-align:right;font-size:15px;color:var(--pale);line-height:1.8}.side strong{display:block;font-size:17px;color:var(--gold)}
      .ledger{padding:13px 0 10px;border-block:1px solid var(--edge);height:124px;color:var(--pale)}
      .track{gap:7px;margin-bottom:8px}.track span{width:30px;height:29px;text-align:center;font:bold 19px/29px Georgia;background:#46354a;border-radius:4px;color:#ffdfa3}
      .track .out{background:#282031;color:#807181;text-decoration:line-through}.track small{font-size:14px;white-space:nowrap}
      .news{font-size:15px;line-height:1.85;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .dock{position:absolute;bottom:8px;left:8px;right:8px;height:154px;background:linear-gradient(108deg,#28172d,#191221 67%);border-top:1px solid #a48059;padding:14px 23px}
      .dock h3,.popup h3{font-size:21px;color:#fbe1aa;letter-spacing:1px}.dock .row{gap:18px}
      .dock .row span{font-size:15px;color:#d9ccde}.actions{margin-top:12px;gap:12px;justify-content:flex-start}
      .actions button{height:78px;min-width:157px;font-size:20px;flex:1;padding:7px 10px}
      .actions button small{display:block;font-size:14px;font-weight:400;line-height:1.7;white-space:nowrap}
      .actions button.active{border:2px solid #ffdfa6;color:#ffebba;background:#644266;box-shadow:0 0 13px #efbe7033}
      .choice{font-size:16px;color:#d9ccde;gap:9px;min-width:220px;flex:1.2}
      .modal{position:absolute;inset:0;z-index:6;background:#100816c9;display:grid;place-items:center;backdrop-filter:blur(5px)}
      .popup{width:778px;padding:28px;border:1px solid #cfa473;background:linear-gradient(145deg,#35213d,#150f1e);border-radius:11px;box-shadow:0 15px 75px #0008}
      .popup h3{font-size:24px}.popup p{margin:12px 0;color:#eee3e7;line-height:1.7}.popup b,.gold{color:var(--gold)}
      .popup .tools{justify-content:flex-end;gap:15px;margin-top:16px}.list{display:grid;grid-template-columns:1fr 1fr;gap:10px;max-height:370px;overflow:auto;padding:6px}
      .list button{text-align:left;display:flex;align-items:center;gap:12px;font-size:18px;padding:7px}
      .list small{display:block;font-weight:400;color:#e6d2d8;font-size:14px}.thumb{width:77px;height:78px;object-fit:cover;object-position:50% 10%;background:#251426;border-radius:5px}
      .history{max-height:334px;overflow:auto;font-size:17px}.history div{padding:6px 0;border-bottom:1px solid #ffffff14}
      @keyframes enter{from{opacity:.35;transform:translateY(-10px)}}.cards .card:last-child,.actions{animation:enter .17s ease-out}
      @media (prefers-reduced-motion:reduce){*{animation:none!important}}
      `;
    }
    const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const button = (key, text, note = '', cls = '', disabled = false) =>
      `<button data-key="${key}" class="${cls}" ${disabled ? 'disabled' : ''}>${esc(text)}${note ? '<small>' + esc(note) + '</small>' : ''}</button>`;
    function controls(s,d,exit) {
      const fee = d.rules.bet, own = s.hands[0], selected = s.selected;
      const skill = (id, key, active = false) => button(key, (active ? '✓ ' : '') + skills[id].name + ' · ' + skills[id].p,
        skills[id].text, active ? 'active' : '', !actions(s).includes(key));
      const prompt = (title, note, buttons) =>
        `<div class="row"><h3>${esc(title)}</h3><span>${esc(note)}</span></div><div class="actions">${buttons}</div>`;
      const held = '<div class="choice">留牌　' + (own.map(k=>skills[k].name).join('、') || '无') + '</div>';
      if (s.stage === 'order') return prompt('选择行动顺序', '双方各补一张技能。先手可二选一，后手能先看对方的行动。',
        held + button('first','我先手','技能看二留一','primary') + button('second','我后手','对手先要牌或停牌'));
      if (s.stage === 'pick') return prompt('选择一张技能', '另一张将进入弃牌堆。' + (own.length === 3 ? '槽位已满，稍后需弃一张。' : ''),
        held + s.choices.map((id,i) => skill(id,'pick'+i)).join(''));
      if (s.stage === 'discard') return prompt('弃掉一张技能', '手牌最多保留三张，点选要弃掉的一张。', own.map((id,i) => skill(id,'drop'+i)).join(''));
      if (s.stage === 'plan') return prompt('暗选技能　' + selected.length + ' / 2',
        selected.length === 2 ? '过载！本局输掉将支付 ' + fee*2 + ' 筹码，即使被禁言也要付。' : '点选或取消，同名限一张。数字大的先发动，第二张触发过载。',
        own.map((id,i) => skill(id,'slot'+i, selected.includes(i))).join('') +
        button('commit', ['不出牌','锁定并揭示','押命过载'][selected.length], selected.length ? '对方已暗选' : '保留手牌', selected.length === 2 ? 'red' : 'primary'));
      if (s.stage === 'scry') return prompt('透视洗牌', '从左到右依次摸牌。点击任意数字移到最前，后续技能仍可能改变顺序。',
        s.arrangement.map((x,i) => button('move'+i,x,i ? '移至最前' : '下一张')).join('') + button('confirm','确定牌序','','primary'));
      if (s.stage === 'turn') {
        if (s.turn) return prompt('对手行动中', '要牌与停牌都不公开暗牌。', '<div class="choice">◆　等待对手决定…</div>');
        const total = sum(s.player), forced = s.force[0];
        const unseen = numbers.filter(n=>!s.player.includes(n) && !s.dealer.slice(1).includes(n));
        const hint = s.known[0].length ? '已知堆顶　' + s.known[0].join(' → ') :
          '未见牌中有 ' + unseen.filter(x=>x + total <= 21).length + ' 张安全，包含对方暗牌在内共 ' + unseen.length + ' 张。';
        return prompt(forced ? '必须续牌' : total > 21 ? '你已爆牌' : total === 21 ? '正好 21 点' : '轮到你了',
          forced ? '强制续牌生效，必须先摸一张。' : total > 21 ? '对手还不知道。若对方也爆牌，这局就能保平。' : hint,
          held + button('hit','要牌','从公共堆抽一张','primary',!actions(s).includes('hit'))+
          button('stand','停牌','本局不再要牌',total >= 21 ? 'primary' : '', forced));
      }
      const over = s.status !== 'playing', result = s.lastRound;
      const title = over ? s.status === 'won' ? '挑战成功' : '挑战失败' :
        result.kind === 'win' ? '本局获胜' : result.kind === 'lose' ? '本局落败' : result.player > 21 ? '双爆平局' : '平局';
      const next = !over && s.phase < s.weakBreakCount && s.weakBreakCount < 3 ? rival(s,d).phases[s.weakBreakCount].name + ' 登场' : '';
      const finish = exit ? button('leave','结束挑战','','primary') :
        d.dark.rivals.length > 1 ? button('rivals','换对手','','primary') : button('log','本局记录');
      return prompt(title, result.text, `<div class="choice">你 ${result.player} 点　/　对手 ${result.dealer} 点</div>` +
        (over ? button('again','再来一场') + finish :
          button('next', '下一局', next || (s.bonus ? '下次胜出伤害翻倍 · 对手不能过载' : '保留技能，重新洗牌'), 'primary')));
    }
    function modal(key,s,d,img,exit) {
      if (!key) return '';
      let title, body, extra = '';
      const atStart = !s.roundsPlayed && ['order','brief'].includes(s.stage);
      if (key==='custom') {
        const legal=actions(s);
        title='自配技能　'+sum(s.build)+' / 8';
        body='<p>先减后加，配满 8 张才能开战。禁言令最多两张，其余每种最多四张。</p><div class="arrange">'+
          skills.map((skill,i)=>'<div>'+tactic(i)+'<div class="row">'+
            button('minus'+i,'−','','',!legal.includes('minus'+i))+s.build[i]+button('plus'+i,'＋','','',!legal.includes('plus'+i))+'</div></div>').join('')+'</div>';
      } else if (key==='help' && s.battle) {
        title='怎样打赢这场挑战';
        body=battleHelp(s,d);
      } else if (key==='log' && s.battle) {
        title='本手记录与剩余牌';
        const covered=s.dealerHidden&&!s.peek;
        const seen=s.player.slice(covered?1:0).concat(s.dealer.slice(s.dealerHidden?1:0));
        body='<p><b>未见数字</b>　'+(numbers.filter(x=>!seen.includes(x)).join('　')||'无')+(covered?'　含双方暗牌':s.dealerHidden?'　含她的暗牌':'')+'</p>'+
          '<p><b>手里</b>　'+(s.hands[0].map(x=>skills[x].name).join('、')||'无')+'</p>'+
          '<p><b>牌组剩 '+s.piles[0].length+' 张</b>　'+skills.map((x,i)=>x.name+' × '+s.piles[0].filter(id=>id===i).length).join('　')+'</p>'+
          '<div class="history">'+s.log.map(v=>'<div>'+esc(v)+'</div>').join('')+'</div>';
      } else if (key === 'help') {
        title = '暗牌对决 · 玩法';
        body = `<p><b>比点</b>　共用 1～11 各一张，每局洗牌。各发一明一暗，你知道自己的暗牌。轮流要牌或永久停牌，双方停后揭晓。越接近 21 越好，超出算爆牌，同点或双爆平局。</p>
          <p><b>暗选</b>　技能最多存三张，每局同时打出 0～2 张。同级先手先执行。出两张叫过载，输时付 ${2*d.rules.bet} 枚筹码，平局双方不扣。</p>
          <p>${skills.map(k=>' <b>'+k.p+' '+k.name+'</b>　'+k.text).join('<br>')}<br>铅块只动公共堆，先摸的人会拿到它。</p>
          <p><b>胜负</b>　每局底注 ${d.rules.bet}。每欠 ${d.rules.bet} 枚扣一格，不足也算一格。打空对手的三段心防再扣生命，生命为零者败。击破后对手禁止过载，下一次胜出伤害翻倍，平局保留、输掉失效。</p>`;
      } else if (key === 'rivals' && s.battle) {
        title='选择一位 BOSS';
        body='<p>一场只打一个人。每破一层护甲，她的出千就会升级，第三阶段击败她即获胜。</p><div class="list">'+
          d.dark.rivals.map((r,i)=>{
            const f=r.phases[0];
            const photo=f.portrait?'<img class="thumb" data-asset="'+esc(f.portrait)+'" src="'+esc(img(f.portrait))+'">':'';
            return '<button data-key="rival'+i+'">'+photo+'<span>'+esc(f.name)+'<small>'+tricks[f.trick].name+(r.buy?' · 花钱续招':'')+'</small><small>筹码 '+r.chips+'　护甲 '+r.phases.map(p=>p.armor).join(' / ')+'</small></span></button>';
          }).join('')+'</div>';
      } else if (key === 'rivals') {
        title = '选择挑战';
        body = `<p>${atStart || s.status !== 'playing' ? '选中对手，开始新的一场。' : '切换将放弃当前进度并重新开局。'}</p><div class="list">` +
          d.dark.rivals.map((r,i) => `<button data-key="rival${i}">${r.phases[0].portrait ? '<img class="thumb" data-asset="'+esc(r.phases[0].portrait)+'" src="'+esc(img(r.phases[0].portrait))+'">' : ''}<span>${esc(r.name)}<small>筹码 ${r.chips}　心防 ${r.phases.map(f=>f.armor).join(' / ')}　生命 ${r.hp}</small><small>${esc(r.phases.map(f=>f.trait).join(' · '))}</small></span></button>`).join('') + '</div>';
      } else if (key === 'log') {
        title = '本局记录';
        body = '<p>技能按优先级从高到低发动。对手暗牌在结算前保密。</p><div class="history">' +
          (s.log.length ? s.log.map(line=>'<div>'+esc(line)+'</div>').join('') : '还没有翻开技能牌。') + '</div>';
      } else {
        title = exit ? '退出这场对决？' : '重新开始？';
        body = '<p>本场进度将清空。' + (exit ? '这次挑战会记为中途退出。' : '') + '</p>';
        extra = button(exit ? 'forfeit' : 'again',exit ? '退出对决' : '重新开始','','red');
      }
      return `<div class="modal"><div role="dialog" aria-modal="true" class="popup"><h3>${title}</h3>${body}<div class="tools">${extra}${button('close','返回牌桌','','primary')}</div></div></div>`;
    }
    function board(s, d, img, popup, exit, prefs) {
      if (s.momentum) return momentumBoard(s,d,img,popup,exit,prefs);
      if (s.battle) return bossBoard(s,d,img,popup,exit);
      const f = phase(s,d), r = rival(s,d), hide = s.dealerHidden;
      const quote = (s.lastRound?.kind === 'win' ? f.loseLine : s.lastRound?.kind === 'lose' ? f.winLine : '') || f.line;
      const row = enemy => {
        const hand = enemy ? s.dealer : s.player, mask = enemy && hide;
        const cards = hand.map((n,i) => !i && mask ? '<div class="card cover" aria-label="暗牌"><strong>?</strong></div>' :
          `<div class="card" style="margin-right:${hand.length>4 ? Math.floor((342-hand.length*81)/(hand.length-1)) : 0}px">
           <b>${n}</b>${n}<em>◆</em>${i ? '' : '<small>暗</small>'}</div>`).join('');
        const stood = enemy ? s.enemyStood : s.playerStood;
        const risk = ['turn','scry','roundOver'].includes(s.stage) && s.locked[Number(enemy)].length === 2;
        const value = mask ? sum(hand.slice(1)) + ' + ?' : sum(hand);
        const face = s.stage === 'roundOver' ? '已开牌' : stood ? '已停牌' : s.stage === 'turn' && s.turn === Number(enemy) ? '行动中' : s.first === -1 ? '等待择序' : s.first === Number(enemy) ? '先手' : '后手';
        return `<div class="line"><div class="info"><div class="label">${enemy ? '对手' : '你'}　${face}</div>
          <div class="big ${!mask && value>21?'warn':''}">${value}</div>
          <div class="health"><span>筹码 ${enemy?s.bossChips:s.chips}</span><span class="hp">♥ ${enemy?s.bossHp:s.hp}</span></div></div>
          <div class="cards">${cards}</div><div class="side">${risk?'<span class="warn">过载 ×2</span>':(enemy?'心防':'技能槽')}
          ${enemy ? '<strong>' + (s.weakBroken ? '已击破' : s.armor + ' / ' + r.phases[Math.min(s.weakBreakCount,2)].armor) + '</strong>' : '<strong>' + (s.hands[0].length>3?'待弃牌':s.hands[0].length+' / 3') + '</strong>'}
          ${enemy ? '<div class="ribbon">'+r.phases.map((_,i)=>'<i class="'+(i<s.weakBreakCount?'done':i===s.weakBreakCount?'on':'')+'"></i>').join('')+'</div>' : '底注 '+d.rules.bet}</div></div>`;
      };
      const seen = s.player.concat(s.dealer.slice(hide ? 1 : 0));
      const track = numbers.map(n=>'<span class="'+(seen.includes(n)?'out':'')+'">'+n+'</span>').join('');
      const news = s.log.length ? [s.log.slice(0,2).join('　/　'), s.log.slice(2).slice(-3).join('　') || '技能已揭示，按优先级结算。'] :
        [s.bought ? '对手花 ' + d.rules.bet + ' 枚筹码补了一张技能，留意过载。' : '每个数字仅一张，划去的是你已见过的牌。', '接近 21 点获胜。爆牌暂时保密，同点或双爆算平局。'];
      return `<div class="head"><div class="brand">♛</div><h1>${esc(d.title || d.name)}</h1><small>XXI</small><span>第 ${s.roundsPlayed+(s.lastRound?0:1)} 局</span>
        <span>${s.wins} 胜　${s.losses} 负　${s.pushes} 平</span><div class="sp"></div>
        ${d.dark.rivals.length>1?button('rivals','换对手','','quiet'):''}${button('log','记录','','quiet')}${button('help','玩法','','quiet')}
        ${button(s.status==='playing'?'quit':'leave',exit?'退出':'重开','','quiet')}</div>
        <div class="portrait"><div class="halo"></div>${f.portrait ? '<img class="actor" data-asset="'+esc(f.portrait)+'" alt="'+esc(f.name)+'" src="'+esc(img(f.portrait))+'">' : '<div class="noart">♛</div>'}
          <div class="caption"><div class="row"><h2>${esc(f.name)}</h2><span class="badge">${['Ⅰ','Ⅱ','Ⅲ'][s.phase]} · ${esc(f.trait)}</span></div>
          <p>${esc(quote)}</p></div></div>
        <div class="board">${row(true)}<div class="ledger"><div class="track"><small>未见牌</small>${track}<div class="sp"></div><small>牌堆 ${s.deck.length} 张</small></div>
        <div class="news">${esc(news[0])}</div><div class="news gold">${s.bonus ? '◆ 破防双倍　' : ''}${esc(news[1])}</div></div>${row(false)}</div>
        <div class="dock">${controls(s,d,exit)}</div>${modal(popup,s,d,img,exit)}`;
    }
    // 只给实际变化的牌加动作。复用屏幕上的位置，桌面被缩放时仍从牌堆发出。
    function perform(table,s,key,previous) {
      if (!key || !table.animate || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
      const one=q=>table.querySelector(q);
      const tween=(node,frames,duration,delay=0)=>node?.animate(frames,{duration,delay,fill:'backwards',easing:'cubic-bezier(.18,.78,.27,1)'});
      const deal=key==='next'||key==='begin';
      const result=s.stage==='roundOver' && previous.stage!=='roundOver';
      const scale=table.getBoundingClientRect().width/1104||1;
      const origin=one('.shoe .stack')?.getBoundingClientRect();
      function slide(card,delay){
        if (!card || !origin) return;
        const box=card.getBoundingClientRect(), x=(origin.x-box.x)/scale, y=(origin.y-box.y)/scale;
        tween(card,[
          {transform:`translate(${x}px,${y}px) rotate(12deg) scale(.86)`,opacity:.1},
          {transform:`translate(${x*.42}px,${y*.44-18}px) rotate(6deg)`,opacity:1,offset:.43},
          {transform:'none',opacity:1}
        ],330,delay);
      }
      function turn(card,delay=0){
        tween(card,[{transform:'perspective(360px) rotateY(-88deg)',filter:'brightness(.6)'},
          {transform:'perspective(360px) rotateY(0)',filter:'brightness(1)'}],210,delay);
      }
      if (deal) {
        ['.far .card:first-child','.near .card:first-child','.far .card:last-child','.near .card:last-child'].forEach((q,i)=>slide(one(q),i*92));
        table.querySelectorAll('.total,.whose').forEach(n=>tween(n,[{opacity:0},{opacity:1}],180,410));
        table.querySelectorAll('.station .tactic').forEach((n,i)=>tween(n,[{opacity:0,transform:'translateY(40px)'},{opacity:1,transform:'none'}],200,310+i*45));
      } else if (key==='hit'||key==='respond') {
        const enemy=key==='respond', side=enemy?'.far':'.near';
        if (s[enemy?'dealer':'player'].length>previous.count) {
          slide(one(side+' .card:last-child'),0);
          tween(one(side+' .total'),[{opacity:0},{opacity:1}],160,215);
        }
      } else if (key==='peek') turn(one('.near .card:first-child'));
      if (key==='commit' && s.locked[0].length) {
        // 打出的技能从原先手牌位置飞向实际目标，再交还操作。
        for (const [i,old] of previous.chosen.entries()) {
          const id=s.locked[0][i], target=one(id===0?'.intent':id===3?'.far':'.shoe');
          if (!target) continue;
          const rect=target.getBoundingClientRect(), board=table.getBoundingClientRect();
          const dx=(rect.left+rect.width/2-old.box.left-old.box.width/2)/scale;
          const dy=(rect.top+rect.height/2-old.box.top-old.box.height/2)/scale;
          const ghost=old.node.cloneNode(true);
          ghost.removeAttribute('data-key');ghost.disabled=true;ghost.tabIndex=-1;
          ghost.setAttribute('aria-hidden','true');
          ghost.style.cssText=`position:absolute;left:${(old.box.left-board.left)/scale}px;top:${(old.box.top-board.top)/scale}px;pointer-events:none;z-index:4;filter:none`;
          one('.battle').append(ghost);
          const anim=tween(ghost,[{transform:'none',opacity:1},
            {transform:`translate(${dx}px,${dy}px) scale(.4)`,opacity:0}],390,75*i);
          anim.onfinish=()=>ghost.remove();
        }
      }
      if (result) {
        turn(one('.far .card:first-child'),80);
        if (!s.peek) turn(one('.near .card:first-child'),110);
        tween(one('.station'),[{opacity:0,transform:'translateY(12px)'},{opacity:1,transform:'none'}],230,180);
        if(s.lastRound.kind!=='push'){
          const away=s.lastRound.kind==='lose';
          tween(one('.chiptray'),[{transform:'none'},{transform:'translateY('+(away?'-42':'45')+'px) scale('+(away?'.79':'1.12')+')',opacity:.1},{transform:'none',opacity:1}],570,200);
          tween(one(away?'.playerbank .bank':'.caption .bank'),[{filter:'brightness(2)'},{filter:'none'}],475,230);
        }
      }
      if (deal || result || key==='commit' || key==='respond') {
        if (previous.line!==one('.voice p')?.textContent)
          tween(one('.voice'),[{opacity:0,transform:'translateX(12px)'},{opacity:1,transform:'none'}],230);
        if (deal || key==='commit' || result)
          tween(one('.intent'),[{filter:'brightness(1.55)'},{filter:'none'}],450,100);
        if (deal && previous.phase!==s.phase)
          tween(one('.salon'),[{filter:'brightness(1.8)'},{filter:'none'}],550);
      }
    }
    function mount(root, d, { image, exit, seed, index = 0 } = {}) {
      const shadow = root.attachShadow({mode:'open'});
      shadow.innerHTML = '<style>' + styles() + (d.dark.battle?bossStyles()+momentumStyles():'') + '</style><div class="table"></div>';
      const table = shadow.querySelector('.table');
      let s = d.dark.battle && d.dark.momentum && !index ? momentum.start(d,seed) : start(d,seed,index);
      const prefs={sound:true,speed:window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches?0:1,hints:true};
      const show=createMomentumShow(table,prefs);
      let popup = '', timer, closed = false, savedBuild, trainingSetup;
      function resize() {
        table.style.transform = 'scale(' + Math.min(root.clientWidth/1104, root.clientHeight/621) + ') translate(-50%,-50%)';
      }
      const observer = new ResizeObserver(resize);
      observer.observe(root);
      function render(key,previous) {
        // 偷看暗牌不影响对手的行动时钟。
        if (key!=='peek') clearTimeout(timer);
        table.innerHTML = (d.background ? '<img class="felt" data-asset="'+esc(d.background)+'" alt="" src="'+esc(image(d.background))+'">' : '') + board(s,d,image,popup,exit,prefs);
        if (s.momentum && !popup && key) show.enter(s,key,previous);
        else if (!s.momentum && s.battle && !popup) perform(table,s,key,previous);
        if (key!=='peek' && !popup && s.stage === 'turn' && s.turn === 1 && s.status === 'playing') timer = setTimeout(() => choose('respond'), 740);
      }
      function choose(key) {
        if (closed) return;
        if (key==='momentum' && !s.momentum && d.dark.momentum && s.stage==='brief'){
          s=momentum.start(d,undefined,savedBuild);popup='';render();return;
        }
        if (s.momentum) {
          if (show.busy()) {show.finish();return;}
          show.finish();
          const previous=show.capture(s,key);
          if(key==='sound')prefs.sound=!prefs.sound;
          if(key==='hints')prefs.hints=!prefs.hints;
          if(key==='speed')prefs.speed=(prefs.speed+1)%3;
          show.unlock();
          if(key==='replaySwap'&&s.stage==='result'&&s.lastRound?.exchange){
            show.enter(s,key,previous);return;
          }
          if(['hints','sound','speed'].includes(key)){render(key,previous);return;}
          if(key==='practice'&&(s.stage==='setup'||s.practice)){
            if(!s.practice)trainingSetup=s;
            s=momentum.practice(d);popup='';render(key,previous);return;
          }
          if(key==='backPractice'&&s.practice){
            s=trainingSetup;trainingSetup=null;popup='';render();return;
          }
          if (key==='classic'&&s.stage==='setup'){
            savedBuild=s;s=start(d,undefined,0);popup='';render();return;
          }
          if (['help','traits','log','quit','load'].includes(key)) popup=key;
          else if (key==='close') popup='';
          else if (key==='leave'||key==='forfeit'){
            if(key==='forfeit')momentum.play(s,key);
            closed=true;show.destroy();exit?.(s);return;
          } else if (key==='retry'||key==='prepare') {
            s=momentum.start(d,undefined,s);popup='';
            if(key==='retry')momentum.play(s,'fight');
          } else if(!momentum.play(s,key).ok) return;
          render(key,previous);return;
        }
        if (key==='shoe') key='log';
        // 牌面盖住时不通过按钮状态泄露是否已经 21 点。不能再要牌时先翻开自己的牌。
        if (key==='hit' && s.battle && !s.peek && !actions(s).includes('hit')) key='peek';
        const previous=s.battle && {
          stage:s.stage, phase:s.phase, count:(key==='respond'?s.dealer:s.player).length,
          line:table.querySelector('.voice p')?.textContent,
          chosen:key==='commit'?s.selected.map(i=>{
            const node=table.querySelector('[data-key="slot'+i+'"]');
            return {node,box:node.getBoundingClientRect()};
          }):[]
        };
        if (key==='peek' && s.battle && s.dealerHidden) {
          s.peek=!s.peek;
        } else if (['help','quit','rivals','log','custom'].includes(key)) popup = key;
        else if (key === 'close') popup = '';
        else if (key === 'again' || key.startsWith('rival') || (!exit && key === 'leave')) {
          const build=s.build;
          s = start(d, undefined, key.startsWith('rival') ? Number(key.slice(5)) : s.rival);
          if (build && !key.startsWith('rival')) s.build=build;
          popup = '';
        } else {
          const result = play(s,d,key);
          if (!result.ok) return;
          if (result.exit) { closed = true; clearTimeout(timer); exit?.(s); return; }
        }
        render(key,previous);
      }
      shadow.addEventListener('click', event => {
        if(show.busy()){show.finish();return;}
        const btn = event.target.closest('button');
        if (btn && !btn.disabled && (!table.querySelector('.modal') || btn.closest('.modal'))) choose(btn.dataset.key);
      });
      function keydown(e) {
        if (closed || e.repeat || e.ctrlKey || e.altKey || e.metaKey) return;
        if(s.momentum&&!popup){
          if(show.busy()&&['Enter',' ','Escape','1','2','3'].includes(e.key)){
            e.preventDefault();e.stopPropagation();show.finish();return;
          }
          if(s.practice&&e.key==='Escape'){e.preventDefault();e.stopPropagation();choose('backPractice');return;}
          if(s.stage==='upgrade')return;
          const action=s.stage==='play'&&/^[1-3]$/.test(e.key)?'num'+(Number(e.key)-1):
            e.key==='Enter'&&s.status==='playing'?({play:'reveal',result:'continue'})[s.stage]:'';
          if(action&&!shadow.activeElement?.matches('button:focus-visible')){
            e.preventDefault();e.stopPropagation();choose(action);return;
          }
          if(e.key==='Escape'&&s.status!=='playing'&&!exit){e.preventDefault();choose('prepare');return;}
        }
        if (e.key === 'Escape') {
          e.stopPropagation(); e.preventDefault();
          choose(popup ? 'close' : s.status === 'playing' ? 'quit' : 'leave');
        }
      }
      document.addEventListener('keydown',keydown,true);
      resize(); render();
      return { destroy() {
        closed = true;
        show.destroy();clearTimeout(timer); observer.disconnect(); document.removeEventListener('keydown',keydown,true); root.remove();
      } };
    }

    function standalone(d, assets) {
      // 图片只解码一次，翻牌时避免重建几 MB 的 data URL。
      const urls = new Map();
      mount(document.querySelector('main'), d, { image(name) {
        if (!urls.has(name)) {
          const data = assets[name], comma = data.indexOf(',');
          const bytes = Uint8Array.from(atob(data.slice(comma + 1)), c => c.charCodeAt(0));
          const blob = new Blob([bytes], {type: data.slice(5, data.indexOf(';'))});
          urls.set(name, URL.createObjectURL(blob));
        }
        return urls.get(name);
      } });
    }
    // 仅嵌入方案实际引用的图片，所有文本作为 JSON 数据传入。可直接用浏览器打开。
    function portable(d, images) {
      const data = JSON.stringify([pack(d),images]).replace(/</g, '\\u003c');
      return '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
        '<title>' + esc(d.title || d.name) + '</title><style>body{margin:0;background:#100d19}main{position:fixed;inset:0}</style>' +
        '<main></main><script>const [d,assets]=' + data + ';(' + createHiddenTable.toString() +
        ')().standalone(d,assets);<\/script></html>';
    }
    return { defaults, check, pack, unpack, skills, tricks, decks, reactions, start, actions, play, view, wantsCard, think, mount, portable, standalone, momentum };
  }
  const hidden21 = createHiddenTable();

  const ACTIONS = [
    { id: 'hit', names: ['要牌'], desc: '你抽一张；轮流行动时随后轮到对手行动，同步模式则对手也抽一张；超过 21 点本轮失败' },
    { id: 'stand', names: ['停牌'], desc: '至少抽过 1 张后才能停牌；你选择不要牌了，轮流行动时对手继续行动到停牌/爆牌后结算，同步模式则对手继续补牌' },
    { id: 'double', names: ['加倍'], desc: '抽到第一张牌后可加倍：下注翻倍，再抽一张并自动停牌，随后对手继续行动' },
    { id: 'next', names: ['下一轮'], desc: '本轮结算后开始下一轮' },
    { id: 'forfeit', names: ['中途离开'], desc: '中途认输离开，结果记为「中途退出」' },
    { id: 'leave', names: ['离开牌局'], desc: '牌局结束后离开，回到事件' },
  ];
  const SLOTS = [
    { id: 'playerTurn', names: ['玩家回合'], desc: '牌局进行中，等待玩家操作' },
    { id: 'roundWin', names: ['本轮获胜'], desc: '一轮结算且玩家赢（含黑杰克）' },
    { id: 'roundLose', names: ['本轮失败'], desc: '一轮结算且玩家输（含爆牌）' },
    { id: 'roundPush', names: ['本轮平局'], desc: '一轮结算且平局' },
    { id: 'victory', names: ['整局胜利'], desc: '满足胜利条件，整局结束' },
    { id: 'defeat', names: ['整局失败'], desc: '失败结束' },
    { id: 'draw', names: ['整局平局'], desc: '平局结束' },
    { id: 'abort', names: ['中途退出'], desc: '玩家中途离开' },
  ];
  const QUERIES = [
    { id: 'victory', names: ['胜利'], type: 'bool', standard: true, desc: '最终获胜' },
    { id: 'defeat', names: ['失败'], type: 'bool', standard: true, desc: '规则判负（中途退出不算）' },
    { id: 'draw', names: ['平局'], type: 'bool', standard: true, desc: '最终平局' },
    { id: 'complete', names: ['完成'], type: 'bool', standard: true, desc: '正常结束（胜/负/平）' },
    { id: 'aborted', names: ['中途退出'], type: 'bool', standard: true, desc: '玩家中途退出' },
    { id: 'chips', names: ['筹码'], type: 'int', desc: '结算后的筹码' },
    { id: 'net', names: ['净胜'], type: 'int', desc: '结算后筹码 - 起始筹码' },
    { id: 'roundsPlayed', names: ['已玩轮数', '轮数'], type: 'int', desc: '已完成的轮数' },
    { id: 'currentRound', names: ['当前轮次', '第几轮', '当前轮数'], type: 'int', desc: '从第 1 轮开始，结算时仍为本轮' },
    { id: 'wins', names: ['胜局'], type: 'int', desc: '获胜轮数（含黑杰克）' },
    { id: 'losses', names: ['负局'], type: 'int', desc: '失败轮数' },
    { id: 'pushes', names: ['平局数'], type: 'int', desc: '平局轮数' },
    { id: 'blackjacks', names: ['黑杰克数'], type: 'int', desc: '玩家拿到天然黑杰克的次数' },
    { id: 'playedBlackjack', names: ['出过黑杰克'], type: 'bool', desc: '本局是否拿过天然黑杰克' },
    { id: 'weakExposed', names: ['弱点暴露', '信心归零待击破'], type: 'bool', desc: '对手信心已归零，尚未击破' },
    { id: 'handSize', names: ['主角手牌数', '手牌数'], type: 'int', desc: '本轮主角持有的牌数' },
    { id: 'enemyHandSize', names: ['对手手牌数', '庄家手牌数'], type: 'int', desc: '本轮对手持有的牌数' },
    { id: 'weakBroken', names: ['弱点击破', '击破弱点'], type: 'bool', desc: '当前是否已击破。每轮重置时，离场后查询整局是否击破过' },
    { id: 'weakBreakCount', names: ['击破数'], type: 'int', desc: '击破对手弱点的次数' },
    { id: 'confidence', names: ['剩余信心', '信心'], type: 'int', desc: '对手剩余信心' },
    { id: 'rivalNumber', names: ['对手编号'], type: 'int', desc: '暗牌对决中选择的挑战顺序，从 1 起' },
    { id: 'bossChips', names: ['对手筹码'], type: 'int', desc: '暗牌对决对手剩余筹码' },
    { id: 'bossHp', names: ['对手生命'], type: 'int', desc: '暗牌对决对手剩余生命' },
    { id: 'playerHp', names: ['主角生命'], type: 'int', desc: '暗牌对决主角剩余生命' },
  ];
  const ROUND_RESULTS = [
    { value: 'lose', label: '失败' }, { value: 'win', label: '胜利' }, { value: 'draw', label: '平局' },
    { value: 'score', label: '按获胜轮数' },
  ];
  const PARAMS = [
    { key: 'rounds', names: ['轮数'], type: 'int', min: 1, max: 30, default: 6, label: '最多轮数', hint: '每轮是一局你与对手轮流抽牌的 21 点' },
    { key: 'startChips', names: ['起始筹码'], type: 'int', min: 1, max: 9999, default: 12, label: '起始筹码' },
    { key: 'bet', names: ['底注'], type: 'int', min: 1, max: 9999, default: 2, label: '底注' },
    { key: 'targetChips', names: ['目标筹码'], type: 'int', min: 0, max: 9999, default: 18, label: '目标筹码', hint: '达到即胜利；0 = 不启用' },
    { key: 'maxLosses', names: ['最多负局'], type: 'int', min: 0, max: 999, default: 4, label: '最多负局', hint: '负局达到即失败；0 = 不启用' },
    { key: 'roundsResult', names: ['打满轮数结果'], type: 'enum', options: ROUND_RESULTS, default: 'lose', label: '打满轮数仍未结束' },
    { key: 'allowDouble', names: ['允许加倍'], type: 'bool', default: true, label: '允许加倍' },
    { key: 'hitSoft17', names: ['对手软17要牌', '庄家软17要牌'], type: 'bool', default: true, label: '对手软 17 要牌', hint: '打开 = 软 17 继续要牌；关闭 = 软 17 停牌' },
    { key: 'decks', names: ['牌副数'], type: 'int', min: 1, max: 8, default: 1, label: '牌副数', hint: '每轮用几副标准牌洗牌' },
    { key: 'turnMode', names: ['行动模式'], type: 'enum', options: [{ value: 'alternate', label: '轮流行动（技能卡）' }, { value: 'classic', label: '同步抽牌（旧）' }], default: 'alternate', label: '行动模式', hint: '轮流行动：双方交替要牌/停牌，每方可以选择停牌；同步抽牌：旧的你抽1张后对手自动抽1张' },
    { key: 'firstActor', names: ['先手'], type: 'enum', options: [{ value: 'enemy', label: '对手先' }, { value: 'player', label: '主角先' }], default: 'enemy', label: '每轮先手', hint: '轮流行动模式下，每轮谁先行动（抽牌顺序）' },
    { key: 'dealSpeed', names: ['发牌动画'], type: 'enum', default: 'normal', label: '发牌动画',
      options: [{ value: 'normal', label: '标准' }, { value: 'fast', label: '快速' }, { value: 'slow', label: '舒缓' }, { value: 'off', label: '关闭' }],
      hint: '控制发牌、翻牌、换牌、停牌、结算和收牌的节奏，不影响牌序和判定' },
  ];
  const MAX_SCHEMES = 20, MAX_SCREENS = 24, MAX_BUTTONS = 32, MAX_LINES = 12;
  const SUITS = [
    { key: 'S', name: '黑桃', glyph: '♠', red: false },
    { key: 'H', name: '红心', glyph: '♥', red: true },
    { key: 'D', name: '方块', glyph: '♦', red: true },
    { key: 'C', name: '梅花', glyph: '♣', red: false },
  ];
  const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

  function isObject(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
  function whole(v, fallback) { const n = Number(v); return Number.isFinite(n) ? Math.round(n) : fallback; }
  function textOf(v, max) { return String(v == null ? '' : v).trim().slice(0, max); }
  function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }
  function actionName(id) { const a = ACTIONS.find(x => x.id === id); return a ? a.names[0] : id; }
  function slotName(id) { const s = SLOTS.find(x => x.id === id); return s ? s.names[0] : id; }
  function queryDef(ref) { return QUERIES.find(q => q.id === ref || q.names.includes(ref)) || null; }
  function paramDef(ref) { return PARAMS.find(p => p.key === ref || p.names.includes(ref)) || null; }

  // ---------- 参数文本 ↔ 值 ----------
  function parseParamValue(key, raw) {
    const def = paramDef(key);
    if (!def) throw new Error('没有参数「' + key + '」');
    let s = String(raw == null ? '' : raw).trim().replace(/^["'“”]|["'“”]$/g, '');
    if (def.type === 'int') {
      if (!/^-?\d+$/.test(s)) throw new Error('「' + def.label + '」要填整数');
      const n = Number(s);
      if (!Number.isSafeInteger(n) || n < def.min || n > def.max) throw new Error('「' + def.label + '」要在 ' + def.min + '～' + def.max + ' 之间');
      return n;
    }
    if (def.type === 'bool') {
      if (['是', '开', 'true', '1', 'yes', 'on'].includes(s.toLowerCase())) return true;
      if (['否', '关', 'false', '0', 'no', 'off'].includes(s.toLowerCase())) return false;
      throw new Error('「' + def.label + '」写 是 / 否');
    }
    if (def.type === 'enum') {
      const hit = def.options.find(o => o.value === s || o.label === s);
      if (!hit) throw new Error('「' + def.label + '」只能写：' + def.options.map(o => o.label).join(' / '));
      return hit.value;
    }
    return s;
  }
  function formatParamValue(key, value) {
    const def = paramDef(key); if (!def) return String(value);
    if (def.type === 'bool') return value ? '是' : '否';
    if (def.type === 'enum') return (def.options.find(o => o.value === value) || { label: String(value) }).label;
    return String(value);
  }
  function parseOverrides(tokens) {
    const out = {};
    for (const token of tokens || []) {
      const m = /^([^=＝]+)[=＝](.*)$/.exec(token);
      if (!m) throw new Error('参数写成「名字=值」，例如 轮数=4；不认识「' + token + '」');
      const def = paramDef(m[1].trim());
      if (!def) throw new Error('没有参数「' + m[1].trim() + '」；可用：' + PARAMS.map(p => p.names[0]).join('、'));
      out[def.key] = parseParamValue(def.key, m[2]);
    }
    return out;
  }
  function overridesToText(overrides) {
    const out = [];
    for (const def of PARAMS) {
      if (!overrides || !Object.hasOwn(overrides, def.key)) continue;
      out.push(def.names[0] + '=' + formatParamValue(def.key, overrides[def.key]));
    }
    return out;
  }

  // ---------- 方案/画面/按钮：归一、校验 ----------
  function defaultRules() {
    return { rounds: 6, startChips: 12, bet: 2, targetChips: 18, maxLosses: 4, roundsResult: 'lose', allowDouble: true, hitSoft17: true, decks: 1, turnMode: 'alternate', firstActor: 'enemy', dealSpeed: 'normal' };
  }
  function brandNewScheme() {
    return {
      id: 1, name: '新方案', title: '小游戏 · 21点', opponent: '对手', rules: defaultRules(),
      outcomes: [], roundRules: [],
      skillCards: [],
      weak: {
        confidenceMax: 3, breakResult: 'normal', after: 'end', items: [], click: { x: 79, y: 46, w: 36, h: 74, item: '' },
        breakTrigger: 'auto', holdMs: 700, clicks: 3, breakEffects: [],
      },
      screens: [{ id: 's1', name: '玩家回合', slot: 'playerTurn', image: '', lines: [], buttons: [] }],
    };
  }
  function imageNameOf(line) {
    const m = /^[#＃]\s*(?:图片|图|显示图片|CG|cg)\s*[:：]?\s*(.+?)\s*$/.exec(String(line == null ? '' : line).trim());
    return m ? m[1].trim() : '';
  }
  // 事件覆盖优先，空串表示主动隐藏，恢复后重新跟随当前画面。
  function tableLayers(scheme, screen, overrides = {}) {
    return {
      background: overrides.background ?? (screen.hideBackground ? '' : imageNameOf(screen.image) || scheme.background || ''),
      portrait: overrides.portrait ?? (screen.hidePortrait ? '' : screen.portrait || scheme.portrait || ''),
    };
  }
  // 轮次条件、弱点击破：方案内的数据字段，均按作者填写的开关/变量实时判断。
  function roundMatches(spec, roundNo) {
    const s = textOf(spec, 60).replace(/\s+/g, '');
    if (!s || s === '*' || s === '每轮') return true;
    return s.split(/[,，]/).some(part => {
      const m = /^(\d+)(?:-(\d+))?$/.exec(part); if (!m) return false;
      const a = Number(m[1]), b = m[2] ? Number(m[2]) : a;
      return roundNo >= a && roundNo <= b;
    });
  }
  function validRoundSpec(spec) {
    const s = textOf(spec, 60).replace(/\s+/g, '');
    if (!s || s === '*' || s === '每轮') return true;
    return s.split(/[,，]/).every(part => {
      const m = /^(\d+)(?:-(\d+))?$/.exec(part); if (!m) return false;
      const a = Number(m[1]), b = m[2] ? Number(m[2]) : a;
      return a >= 1 && b >= a && b <= 999;
    });
  }
  function normalizeOutcome(raw) {
    const o = isObject(raw) ? raw : {};
    const kind = o.kind === 'var' ? 'var' : 'switch';
    const out = {
      kind, target: whole(o.target, 0), rounds: textOf(o.rounds, 60) || '*',
      result: o.result === 'lose' ? 'lose' : 'win', after: o.after === 'continue' ? 'continue' : 'end',
    };
    if (kind === 'switch') out.value = o.value !== false;
    else { out.op = ['>=', '>', '<=', '<', '=', '!='].includes(o.op) ? o.op : '>='; out.amount = whole(o.amount, 0); }
    return out;
  }
  // 每轮抽牌条件：cap=每张不超过、floor=每张不低于、max=本轮最大牌正好是、min=本轮最小牌正好是、
  // exact=指定本轮第 draw 张牌正好是 value。点数 2–10 原值，11=A；J/Q/K 都算 10 点。
  const CARD_COND_KINDS = ['cap', 'floor', 'max', 'min', 'exact'];
  function normalizeCardCond(raw) {
    const c = isObject(raw) ? raw : {};
    const kind = CARD_COND_KINDS.includes(c.kind) ? c.kind : 'cap';
    const out = { kind, value: whole(c.value, 11) };
    if (kind === 'exact') out.draw = whole(c.draw, 1);
    return out;
  }
  function normalizeRoundRule(raw) {
    const r = isObject(raw) ? raw : {};
    return {
      rounds: textOf(r.rounds, 60) || '*',
      player: (Array.isArray(r.player) ? r.player : []).map(normalizeCardCond),
      enemy: (Array.isArray(r.enemy) ? r.enemy : []).map(normalizeCardCond),
    };
  }
  // roundRules 是权威字段；旧的 roundCaps（只有每轮最大牌）自动迁移成 cap 条件。
  function normalizeRoundRules(r) {
    if (Array.isArray(r.roundRules)) return r.roundRules.map(normalizeRoundRule);
    if (!Array.isArray(r.roundCaps)) return [];
    return r.roundCaps.map(c => {
      const rr = isObject(c) ? c : {};
      return {
        rounds: textOf(rr.rounds, 60) || '*',
        player: [{ kind: 'cap', value: whole(rr.playerMax, 11) }],
        enemy: [{ kind: 'cap', value: whole(rr.enemyMax, 11) }],
      };
    });
  }
  function roundRuleFor(scheme, roundNo) {
    const list = scheme && (Array.isArray(scheme.roundRules) ? scheme.roundRules : normalizeRoundRules(scheme));
    for (const r of list || []) if (roundMatches(r.rounds, roundNo)) return r;
    return { rounds: '*', player: [], enemy: [] };
  }
  // 把一方的条件变成可执行的抽牌计划：允许的点数范围 [lower,upper]，以及按抽牌序号强制出的点数。
  function buildDrawPlan(conds, reduceUpper = 0) {
    const list = Array.isArray(conds) ? conds : [];
    let lower = 2, upper = 11, exact = [], maxExact = [], minExact = [];
    for (const c of list) {
      const v = clamp(whole(c.value, 11), 2, 11);
      if (c.kind === 'cap') upper = Math.min(upper, v);
      else if (c.kind === 'max') { upper = Math.min(upper, v); maxExact.push(v); }
      else if (c.kind === 'floor') lower = Math.max(lower, v);
      else if (c.kind === 'min') { lower = Math.max(lower, v); minExact.push(v); }
      else if (c.kind === 'exact') exact.push({ draw: Math.max(1, whole(c.draw, 1)), value: v });
    }
    if (reduceUpper > 0) upper = Math.max(lower, upper - reduceUpper);
    const plan = {};
    for (const c of exact) plan[c.draw] = clamp(c.value, lower, upper);
    const ensure = v => {
      const val = clamp(v, lower, upper);
      if (Object.keys(plan).some(k => plan[k] === val)) return;
      let i = 1; while (plan[i] != null) i++; plan[i] = val;
    };
    for (const v of maxExact) ensure(v);
    for (const v of minExact) ensure(v);
    return { lower, upper, plan };
  }
  function describeCardConds(conds, reduceUpper = 0) {
    const list = Array.isArray(conds) ? conds : [], parts = [];
    for (const c of list) {
      if (c.kind === 'cap') parts.push('每张≤' + c.value);
      else if (c.kind === 'floor') parts.push('每张≥' + c.value);
      else if (c.kind === 'max') parts.push('最大=' + c.value);
      else if (c.kind === 'min') parts.push('最小=' + c.value);
      else if (c.kind === 'exact') parts.push('第' + c.draw + '张=' + c.value);
    }
    if (reduceUpper > 0) parts.push('debuff -' + reduceUpper);
    return parts.join(' ') || '不限';
  }
  function capsForRound(scheme, roundNo) {
    const r = roundRuleFor(scheme, roundNo), p = buildDrawPlan(r.player), e = buildDrawPlan(r.enemy);
    return { playerMin: p.lower, playerMax: p.upper, enemyMin: e.lower, enemyMax: e.upper };
  }
  function normalizeWeak(raw) {
    const w = isObject(raw) ? raw : {};
    const items = (Array.isArray(w.items) ? w.items : []).map((x, i) => {
      const it = isObject(x) ? x : {};
      return { id: textOf(it.id, 32) || 'w' + (i + 1), label: textOf(it.label, 20) || '干扰', damage: whole(it.damage, 1) };
    });
    const click = isObject(w.click) ? w.click : {};
    const legacyDebuff = w.breakResult === 'debuff';
    const effects = (Array.isArray(w.breakEffects) ? w.breakEffects : legacyDebuff ? [{ kind: 'maxDebuff', amount: isObject(w.debuff) ? w.debuff.amount : 2, rounds: isObject(w.debuff) ? w.debuff.rounds : 2 }] : []).map(normalizeBreakEffect);
    return {
      confidenceMax: whole(w.confidenceMax, 3),
      perRound: w.perRound === true,
      breakResult: legacyDebuff ? 'effects' : ['win', 'lose', 'effects'].includes(w.breakResult) ? w.breakResult : 'normal',
      after: w.after === 'continue' ? 'continue' : 'end', items,
      breakTrigger: ['auto', 'keyX', 'holdX', 'clickX'].includes(w.breakTrigger) ? w.breakTrigger : 'auto',
      holdMs: clamp(whole(w.holdMs, 700), 200, 3000),
      clicks: clamp(whole(w.clicks, 3), 1, 9),
      breakEffects: effects,
      click: {
        x: Number.isFinite(Number(click.x)) ? Number(click.x) : 79,
        y: Number.isFinite(Number(click.y)) ? Number(click.y) : 46,
        w: Number.isFinite(Number(click.w)) ? Number(click.w) : 36,
        h: Number.isFinite(Number(click.h)) ? Number(click.h) : 74,
        item: textOf(click.item, 32),
      },
    };
  }
  function normalizeBreakEffect(raw) {
    const e = isObject(raw) ? raw : {};
    if (e.kind !== 'buffTop' && e.kind !== 'scry' && SKILL_EFFECT_KINDS.includes(e.kind)) return normalizeSkillEffect(e);
    return { kind: 'buffTop', count: clamp(whole(e.count, 3), 1, 5), reorder: e.reorder !== false, swap: e.swap !== false };
  }
  // 技能卡：每张卡自带发动时机、顺位与效果列表；效果持续写“回合 / 轮次”。
  const SKILL_EFFECT_KINDS = ['scry', 'silence', 'forceDraw', 'maxDebuff'];
  function normalizeSkillEffect(raw) {
    const e = isObject(raw) ? raw : {}, kind = SKILL_EFFECT_KINDS.includes(e.kind) ? e.kind : 'scry';
    if (kind === 'silence') return { kind, value: clamp(whole(e.value, 1), 1, 9), unit: e.unit === 'turn' ? 'turn' : 'round' };
    if (kind === 'forceDraw') return { kind, op: e.op === 'exact' ? 'exact' : 'atLeast', value: clamp(whole(e.value, 7), 2, 11), count: clamp(whole(e.count, 1), 1, 9) };
    if (kind === 'maxDebuff') return { kind, amount: clamp(whole(e.amount, 2), 1, 9), rounds: clamp(whole(e.rounds, 2), 1, 10) };
    return { kind: 'scry', count: clamp(whole(e.count, 3), 1, 5), reorder: e.reorder !== false, swap: e.swap === true };
  }
  function normalizeSkillCard(raw, i) {
    const s = isObject(raw) ? raw : {};
    return {
      id: textOf(s.id, 32) || 'sk' + (i + 1), name: textOf(s.name, 30) || ('技能 ' + (i + 1)),
      owner: s.owner === 'player' ? 'player' : 'enemy', when: s.when === 'turnStart' ? 'turnStart' : 'roundStart',
      order: clamp(whole(s.order, 100 - i), 0, 999), enabled: s.enabled !== false,
      ...(s.silent === true ? { silent: true } : {}),
      ...(s.pressure === true && s.owner !== 'player' && Array.isArray(s.effects) &&
        s.effects.some(e => e?.kind === 'scry' && e.reorder !== false) ? { pressure: true } : {}),
      ...(s.gate === 'before' || s.gate === 'after' ? { gate: s.gate } : {}),
      effects: (Array.isArray(s.effects) ? s.effects : []).map(normalizeSkillEffect),
    };
  }
  // 方案只负责装配。工具保存校验与实际开局通过同一条路径解析工程内的引用。
  function resolveLoadout(raw, library) {
    if (!Array.isArray(raw?.loadout)) return raw;
    const effects = new Map((library?.effects || []).map(e => [e.id, e]));
    const skills = new Map((library?.skills || []).map(s => [s.id, s]));
    function skill(id) {
      const s = skills.get(id);
      if (!s) throw new Error('方案「' + raw.name + '」引用的技能不存在，请先移除引用');
      return { name: s.name, effects: s.effectIds.map(ref => {
        const e = effects.get(ref);
        if (!e) throw new Error('技能「' + s.name + '」引用的效果不存在');
        return e;
      }) };
    }
    const skillCards = raw.loadout.map(c => ({ ...c, ...skill(c.skillId) }));
    const breakEffects = (raw.weak?.breakSkillIds || []).flatMap(id => skill(id).effects);
    return { ...raw, skillCards, weak: { ...raw.weak, breakEffects } };
  }
  function normalizeScheme(raw) {
    const r = isObject(raw) ? raw : {};
    const rules = defaultRules();
    if (isObject(r.rules)) {
      for (const def of PARAMS) if (r.rules[def.key] !== undefined) {
        if (def.type === 'bool') rules[def.key] = r.rules[def.key] !== false;
        else if (def.type === 'enum') rules[def.key] = r.rules[def.key];
        else rules[def.key] = whole(r.rules[def.key], rules[def.key]);
      }
    }
    const outcomes = (Array.isArray(r.outcomes) ? r.outcomes : []).map(normalizeOutcome);
    const roundRules = normalizeRoundRules(r);
    const skillCards = (Array.isArray(r.skillCards) ? r.skillCards : []).map(normalizeSkillCard);
    const weak = normalizeWeak(r.weak);
    const screens = (Array.isArray(r.screens) ? r.screens : []).map((s, i) => {
      const src = isObject(s) ? s : {};
      const lines = (Array.isArray(src.lines) ? src.lines : String(src.lines == null ? '' : src.lines).split(/\r?\n/))
        .map(x => textOf(x, 220)).filter(Boolean).slice(0, MAX_LINES);
      return {
        id: textOf(src.id, 32) || 's' + (i + 1),
        name: textOf(src.name, 30) || '画面 ' + (i + 1),
        slot: textOf(src.slot, 30) || 'playerTurn',
        image: String(src.image == null ? '' : src.image).trim(),
        ...(src.hideBackground === true ? { hideBackground: true } : {}),
        ...(src.portrait ? { portrait: String(src.portrait).trim() } : {}),
        ...(src.hidePortrait === true ? { hidePortrait: true } : {}),
        lines,
        ...(isObject(src.enter) ? { enter: src.enter } : {}),
        buttons: (Array.isArray(src.buttons) ? src.buttons : []).map((b, j) => {
          const x = isObject(b) ? b : {};
          const bind = isObject(x.bind) ? x.bind : {};
          const type = ['script', 'weak', 'break'].includes(bind.type) ? bind.type : 'rule';
          const showIf = String(x.showIf || '').trim();
          return {
            id: textOf(x.id, 32) || 'b' + (j + 1),
            label: textOf(x.label, 24) || '按钮',
            x: Number.isFinite(Number(x.x)) ? Number(x.x) : 50,
            y: Number.isFinite(Number(x.y)) ? Number(x.y) : 50,
            w: Number.isFinite(Number(x.w)) ? Number(x.w) : 14,
            h: Number.isFinite(Number(x.h)) ? Number(x.h) : 7,
            style: ['hotspot', 'circle', 'portrait'].includes(x.style) ? x.style : 'button',
            ...(x.style === 'portrait' && x.shape === 'circle' ? { shape: 'circle' } : {}),
            ...(x.style === 'portrait' && String(x.icon || '').trim()
              ? { icon: String(x.icon).trim(), iconSize: Number(x.iconSize ?? 80) } : {}),
            ...(x.style === 'portrait' && type === 'script' && ['round', 'game'].includes(x.once) ? { once: x.once } : {}),
            ...(showIf ? { showIf, ...(Array.isArray(x.showGroups) ? { showGroups: x.showGroups } : {}) } : {}),
            bind: type === 'break' ? { type } : type === 'rule'
              ? { type: 'rule', action: textOf(bind.action, 20) || 'hit' }
              : type === 'weak'
                ? { type: 'weak', item: textOf(bind.item, 32) }
                : { type: 'script', text: String(bind.text == null ? '' : bind.text).trim(), ...(Array.isArray(bind.list) ? { list: bind.list.slice() } : {}) },
          };
        }),
      };
    });
    return { id: whole(r.id, 1), name: textOf(r.name, 30), title: textOf(r.title, 60), opponent: textOf(r.opponent, 30), rules, outcomes, roundRules, skillCards, weak, screens,
      ...(r.dark ? { dark: hidden21.check(r.dark) } : {}),
      ...(r.background ? { background: String(r.background).trim() } : {}),
      portrait: String(r.portrait || '').trim(), scripts: isObject(r.scripts) ? r.scripts : {} };
  }
  function validateRules(rules) {
    const bad = msg => { throw new Error(msg); };
    for (const def of PARAMS) {
      // 在旧工程上解析带参数的调用时，方案可能还没经过 normalizeScheme。
      const val = def.key === 'dealSpeed' && rules[def.key] === undefined ? def.default : rules[def.key];
      if (def.type === 'int') {
        if (!Number.isInteger(val) || val < def.min || val > def.max) bad('「' + def.label + '」要在 ' + def.min + '～' + def.max + ' 之间');
      } else if (def.type === 'bool') {
        if (typeof val !== 'boolean') bad('「' + def.label + '」要是或否');
      } else if (def.type === 'enum') {
        if (!def.options.some(o => o.value === val)) bad('「' + def.label + '」选项不正确');
      }
    }
    if (rules.bet > rules.startChips) bad('底注不能大于起始筹码');
    return rules;
  }
  // images（可选 Set）：有就校验画面图片在工程里；运行时保存后的方案不传 images。
  function makeScheme(raw, opts = {}) {
    const bad = msg => { throw new Error(msg); };
    const d = normalizeScheme(resolveLoadout(raw, opts.library));
    function checkPicture(name, label) {
      if (name && (name.includes('..') || /^[\\/]/.test(name) || (opts.images && !opts.images.has(name)))) {
        bad(label + '「' + name + '」不在当前工程 img/pictures 里');
      }
    }
    checkPicture(d.portrait, '对手立绘');
    checkPicture(d.background, '共用背景');
    if (d.dark) for (const r of d.dark.rivals) for (const f of r.phases) checkPicture(f.portrait, '阶段立绘');
    if (!Number.isInteger(d.id) || d.id <= 0) bad('方案编号不正确，请刷新后重试');
    if (!d.name) bad('方案名称不能为空');
    if (!/^[^\s,，=＝]{1,30}$/.test(d.name)) bad('方案名称要在 1～30 个字，不能有空格、逗号或等号');
    if (/^\d+$/.test(d.name)) bad('方案名称不能是纯数字');
    if (d.title.length > 60) bad('标题请在 60 个字以内');
    if (!d.opponent) bad('请填写对手显示名');
    validateRules(d.rules);
    if (d.outcomes.length > 30) bad('轮次结果条件最多 30 条');
    for (const o of d.outcomes) {
      if (!Number.isInteger(o.target) || o.target < 1) bad('轮次结果条件要选择一个开关或变量');
      if (!validRoundSpec(o.rounds)) bad('轮次结果条件的「生效轮次」要写 *（每轮）、1、1,3 或 2-4 这样的轮次');
      if (o.kind === 'var' && !Number.isSafeInteger(o.amount)) bad('轮次结果条件的比较值不正确');
      if (!['win', 'lose'].includes(o.result)) bad('轮次结果条件的结果只能是必赢或必输');
      if (!['continue', 'end'].includes(o.after)) bad('轮次结果条件要选「继续游戏」或「结束整局」');
    }
    if (d.roundRules.length > 30) bad('每轮抽牌条件最多 30 条');
    d.roundRules.forEach((rr, ri) => {
      const where = '第 ' + (ri + 1) + ' 条抽牌条件';
      if (!validRoundSpec(rr.rounds)) bad(where + '的「生效轮次」要写 *（每轮）、1、1,3 或 2-4 这样的轮次');
      for (const side of ['player', 'enemy']) {
        const label = where + (side === 'player' ? '的主角' : '的敌人'), conds = rr[side];
        if (conds.length > 12) bad(label + '条件最多 12 个');
        let lower = 2, upper = 11; const exactDraws = new Map();
        for (const c of conds) {
          if (!CARD_COND_KINDS.includes(c.kind)) bad(label + '条件类型不正确');
          if (!Number.isInteger(c.value) || c.value < 2 || c.value > 11) bad(label + '条件的点数要在 2～11 之间（11 = A）');
          if (c.kind === 'cap') upper = Math.min(upper, c.value);
          else if (c.kind === 'max') upper = Math.min(upper, c.value);
          else if (c.kind === 'floor') lower = Math.max(lower, c.value);
          else if (c.kind === 'min') lower = Math.max(lower, c.value);
          else if (c.kind === 'exact') {
            if (!Number.isInteger(c.draw) || c.draw < 1 || c.draw > 10) bad(label + '的「指定第 N 张」要在 1～10 之间');
            if (exactDraws.has(c.draw) && exactDraws.get(c.draw) !== c.value) bad(label + '的第 ' + c.draw + ' 张同时指定了两个不同点数');
            exactDraws.set(c.draw, c.value);
          }
        }
        if (lower > upper) bad(label + '条件里的最小值大于最大值（最低 ' + lower + ' 点、最高 ' + upper + ' 点）');
        for (const c of conds) if (c.kind === 'exact' && (c.value < lower || c.value > upper)) bad(label + '指定的第 ' + c.draw + ' 张=' + c.value + ' 点超出了该方的最小值/最大值范围');
      }
    });
    if (d.skillCards.length > 20) bad('技能卡最多 20 张');
    {
      const seen = new Set();
      for (const s of d.skillCards) {
        if (!/^[A-Za-z0-9_-]{1,32}$/.test(s.id)) bad('技能卡编号只能用字母、数字、下划线或横线');
        if (seen.has(s.id)) bad('技能卡编号「' + s.id + '」重复了'); seen.add(s.id);
        if (!s.name || [...s.name].length > 30) bad('技能卡名称要填 1～30 个字');
        if (!s.effects.length) bad('技能卡「' + s.name + '」至少要有一个效果');
        if (s.effects.length > 8) bad('每张技能卡效果最多 8 个');
        if (!Number.isInteger(s.order) || s.order < 0 || s.order > 999) bad('技能卡「' + s.name + '」的顺位要在 0～999 之间');
        for (const e of s.effects) {
          if (!SKILL_EFFECT_KINDS.includes(e.kind)) bad('技能卡「' + s.name + '」的效果类型不正确');
          if (e.kind === 'scry' && (e.count < 1 || e.count > 5)) bad('技能卡「' + s.name + '」的观星张数要在 1～5 之间');
          if (e.kind === 'silence' && (e.value < 1 || e.value > 9)) bad('技能卡「' + s.name + '」的沉默持续要在 1～9 之间');
          if (e.kind === 'forceDraw' && (e.value < 2 || e.value > 11 || e.count < 1 || e.count > 9)) bad('技能卡「' + s.name + '」的强制抽牌点数/次数不正确');
          if (e.kind === 'maxDebuff' && (e.amount < 1 || e.amount > 9 || e.rounds < 1 || e.rounds > 10)) bad('技能卡「' + s.name + '」的削弱点数/轮数不正确');
        }
      }
    }
    if (d.weak.confidenceMax < 1 || d.weak.confidenceMax > 99) bad('对手信心上限要在 1～99 之间');
    if (!['auto', 'keyX', 'holdX', 'clickX'].includes(d.weak.breakTrigger)) bad('弱点击破方式不正确');
    if (d.weak.holdMs < 200 || d.weak.holdMs > 3000) bad('长按击破时间要在 200～3000 毫秒之间');
    if (d.weak.clicks < 1 || d.weak.clicks > 9) bad('连续点击击破次数要在 1～9 之间');
    if (d.weak.breakEffects.length > 10) bad('击破后效果最多 10 条');
    for (const e of d.weak.breakEffects) {
      if (e.kind === 'buffTop' && (e.count < 1 || e.count > 5)) bad('牌堆顶操作张数要在 1～5 之间');
      else if (e.kind === 'forceDraw' && (e.value < 2 || e.value > 11 || e.count < 1 || e.count > 9)) bad('强制抽牌的点数要在 2～11、次数要在 1～9 之间');
      else if (e.kind === 'maxDebuff' && (e.amount < 1 || e.amount > 9 || e.rounds < 1 || e.rounds > 10)) bad('最大牌削弱点数要在 1～9、轮数要在 1～10 之间');
      else if (e.kind === 'silence' && (e.value < 1 || e.value > 9)) bad('沉默持续要在 1～9 之间');
    }
    if (d.weak.items.length > 8) bad('干扰项最多 8 个');
    {
      const weakIds = new Set();
      for (const it of d.weak.items) {
        if (!/^[a-z][a-z0-9_-]{0,31}$/.test(it.id)) bad('干扰项的编号只能用小写字母、数字、横线或下划线，并以字母开头');
        if (weakIds.has(it.id)) bad('干扰项编号「' + it.id + '」重复了');
        weakIds.add(it.id);
        if (!it.label || [...it.label].length > 20) bad('干扰项名称要填 1～20 个字');
        if (!Number.isInteger(it.damage) || it.damage < 1 || it.damage > 9) bad('干扰项的伤害要在 1～9 之间');
      }
      const ck = d.weak.click;
      if (ck.item && !weakIds.has(ck.item)) bad('立绘点击干扰绑定的干扰项不存在');
      if (ck.x < 0 || ck.x > 100 || ck.y < 0 || ck.y > 100) bad('立绘点击区中心要在 0～100% 内');
      if (ck.w < 3 || ck.w > 100 || ck.h < 3 || ck.h > 100) bad('立绘点击区的宽高要在 3～100% 内');
      if (ck.x - ck.w / 2 < -0.01 || ck.x + ck.w / 2 > 100.01 || ck.y - ck.h / 2 < -0.01 || ck.y + ck.h / 2 > 100.01) bad('立绘点击区超出了画面，请调小宽高或移到画面内');
    }
    if (d.screens.length < 1 || d.screens.length > MAX_SCREENS) bad('至少要有 1 张画面，最多 ' + MAX_SCREENS + ' 张');
    const screenIds = new Set(), slots = new Set();
    let buttonTotal = 0;
    for (const s of d.screens) {
      const where = '画面「' + s.name + '」';
      if (!/^[A-Za-z0-9_-]{1,32}$/.test(s.id)) bad(where + '的编号只能用字母、数字、下划线或横线');
      if (screenIds.has(s.id)) bad('画面编号「' + s.id + '」重复了');
      screenIds.add(s.id);
      if (!SLOTS.some(x => x.id === s.slot)) bad(where + '的出现时机不正确');
      if (slots.has(s.slot)) bad('「' + slotName(s.slot) + '」时机只能分配给一张画面（可以让其它画面不配、使用回退）');
      slots.add(s.slot);
      checkPicture(s.portrait, where + '的立绘');
      if (s.image) {
        const pic = imageNameOf(s.image);
        if (!pic || !/^#图片/.test(s.image.trim().replace(/^＃/, '#'))) bad(where + '的图片要用 #图片 图片名 写法');
        s.image = '#图片 ' + pic;
        if (s.image.includes('..') || pic.startsWith('/')) bad(where + '的图片名不正确');
        if (opts.images && !opts.images.has(pic)) bad(where + '的图片「' + pic + '」不在当前工程 img/pictures 里');
      }
      if (s.lines.length > MAX_LINES) bad(where + '的台词最多 ' + MAX_LINES + ' 行');
      for (const line of s.lines) if ([...line].length > 200) bad(where + '的单句台词请在 200 个字以内');
      if (s.buttons.length > MAX_BUTTONS) bad(where + '最多 ' + MAX_BUTTONS + ' 个按钮');
      buttonTotal += s.buttons.length;
      const btnIds = new Set();
      for (const b of s.buttons) {
        const region = b.style === 'portrait';
        const w = (region ? '立绘区域' : '按钮') + '「' + b.label + '」';
        if (region && !['script', 'break'].includes(b.bind.type)) bad(w + '请设置点击事件或弱点击破');
        if (region && b.icon) {
          checkPicture(b.icon, w + '的图标');
          if (!Number.isFinite(b.iconSize) || b.iconSize < 10 || b.iconSize > 100) bad(w + '的图标大小要在 10～100% 内');
        }
        if (!/^[a-z][a-z0-9_-]{0,31}$/.test(b.id)) bad(w + '的编号只能用小写字母、数字、横线或下划线，并以字母开头');
        if (btnIds.has(b.id)) bad(where + '里按钮编号「' + b.id + '」重复了');
        btnIds.add(b.id);
        if (!b.label) bad(where + '有按钮没有文字');
        if ([...b.label].length > 20) bad(w + '的文字请在 20 个字以内');
        if (!Number.isFinite(b.x) || !Number.isFinite(b.y) || b.x < 0 || b.x > 100 || b.y < 0 || b.y > 100) bad(w + '的位置要在画面 0～100% 内');
        const minSize = region ? 1 : 3;
        if (!Number.isFinite(b.w) || !Number.isFinite(b.h) || b.w < minSize || b.w > 100 || b.h < minSize || b.h > 100) bad(w + '的宽高要在 ' + minSize + '～100% 内');
        if (b.showIf && (b.showIf.length > 500 || /[\r\n]/.test(b.showIf))) bad(w + '的显示条件请写成一行，最多 500 字');
        // 圆圈的直径按短边百分比计算，按工程分辨率验证圆边界。
        if (b.style === 'circle') b.w = b.h;
        const sw = opts.screen?.width || 100, sh = opts.screen?.height || 100;
        const edge = buttonRects({ buttons: [b] }, sw, sh)[0];
        if ((b.style !== 'circle' || opts.screen) && (edge.x < -sw / 10000 || edge.x + edge.w > sw * 1.0001 || edge.y < -sh / 10000 || edge.y + edge.h > sh * 1.0001)) bad(w + '超出了画面，请把它移到画面内');
        if (b.bind.type === 'weak') {
          if (!d.weak.items.some(it => it.id === b.bind.item)) bad(w + '绑定的干扰项不存在');
        } else if (b.bind.type === 'rule') {
          if (!ACTIONS.some(a => a.id === b.bind.action)) bad(w + '绑定的规则动作不存在');
        } else if (b.bind.type === 'script') {
          if (!b.bind.text) bad(w + '绑定的语法事件是空的');
          if (b.bind.text.length > 2000) bad(w + '的语法事件太长（最多 2000 字）');
        }
      }
    }
    if (buttonTotal > 100) bad('一套方案最多 100 个按钮');
    return d;
  }
  function stripCompiled(raw) {
    const d = JSON.parse(JSON.stringify(raw));
    for (const script of Object.values(d.scripts || {})) if (isObject(script)) delete script.list;
    for (const screen of d.screens || []) {
      if (screen.enter) delete screen.enter.list;
      for (const button of screen.buttons || []) {
        delete button.showGroups;
        if (button.bind) delete button.bind.list;
      }
    }
    return d;
  }

  // ---------- 标准牌 / 手牌点数 ----------
  function makeDeck(decks) {
    const n = clamp(whole(decks, 1), 1, 8), out = [];
    for (let d = 0; d < n; d++) for (const s of SUITS) for (const r of RANKS) out.push(s.key + '-' + r);
    return out;
  }
  function cardInfo(id) {
    const m = /^([SHDC])-(10|[2-9AJQK])$/.exec(String(id || ''));
    if (!m) return { id, rank: '?', suit: null, glyph: '?', red: false, name: String(id || '?'), value: 0 };
    const suit = SUITS.find(s => s.key === m[1]), rank = m[2];
    return { id, rank, suit, glyph: suit.glyph, red: suit.red, name: suit.name + ' ' + rank, value: rank === 'A' ? 11 : ['J', 'Q', 'K'].includes(rank) ? 10 : Number(rank) };
  }
  function handValue(cards) {
    let total = 0, aces = 0;
    for (const id of cards || []) {
      const c = cardInfo(id); if (!c.suit) continue;
      if (c.rank === 'A') { aces++; total += 11; } else total += c.value;
    }
    while (total > 21 && aces > 0) { total -= 10; aces--; }
    return { total, soft: aces > 0 && total <= 21 };
  }
  function isNatural(cards) { return cards.length === 2 && handValue(cards).total === 21; }

  // ---------- 规则：纯函数（可用 fixed seed 复现） ----------
  function seedOf(seed) { const n = Number(seed); return Number.isFinite(n) && n !== 0 ? (n >>> 0) : (((Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0) || 1); }
  function nextRng(state) {
    let t = state.rngState = (state.rngState + 0x6D2B79F5) >>> 0;
    t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function shuffle(state, list) {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(nextRng(state) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  // 轮流抽牌：双方各有自己的牌堆；按每轮条件筛出允许的点数范围，再按抽牌序号套用「指定第 N 张」等计划。
  function makeDeckForRange(state, scheme, lower, upper) {
    const all = makeDeck(scheme.rules.decks);
    const allowed = all.filter(id => { const v = cardInfo(id).value; return v >= lower && v <= upper; });
    return shuffle(state, allowed.length ? allowed : all);
  }
  function takePlannedCard(state, scheme, side, value) {
    const key = side === 'enemy' ? 'enemyDeck' : 'playerDeck';
    if (!Array.isArray(state[key])) state[key] = [];
    const i = state[key].findIndex(id => cardInfo(id).value === value);
    if (i >= 0) return state[key].splice(i, 1)[0];
    const index = side === 'enemy' ? state.dealer.length : state.player.length;
    return valueCardId(value, index);
  }
  function drawCard(state, scheme, side = 'player') {
    const key = side === 'enemy' ? 'enemyDeck' : 'playerDeck';
    // 强制抽牌 Debuff：不走牌堆、不消耗牌堆顶。NPC 在约束内选对自己最优点数；主角随机满足约束。
    const forcedList = side === 'enemy' ? state.pendingForcedDraws : state.playerForcedDraws;
    if (Array.isArray(forcedList) && forcedList.length) {
      const p = forcedList[0];
      const v = p.op === 'exact' ? p.value : side === 'enemy'
        ? bestForcedValue(state.dealer, p.value)
        : Math.min(11, p.value + Math.floor(nextRng(state) * (12 - p.value)));
      p.count--; if (p.count <= 0) forcedList.shift();
      return valueCardId(v, side === 'enemy' ? state.dealer.length : state.player.length);
    }
    const index = (side === 'enemy' ? state.dealer.length : state.player.length) + 1;
    const plan = state.sidePlans && state.sidePlans[side];
    if (plan && plan.plan && plan.plan[index] != null) return takePlannedCard(state, scheme, side, plan.plan[index]);
    if (!Array.isArray(state[key])) state[key] = [];
    if (!state[key].length) {
      const bounds = plan || { lower: 2, upper: 11 };
      state[key] = makeDeckForRange(state, scheme, bounds.lower, bounds.upper);
    }
    // 观星仅在发动时重排。实际抽牌总是从牌顶拿，只记住当时看过的余牌。
    const drawn = state[key].pop();
    if (side === 'enemy' && state.npcScrySet) {
      const seen = state.npcScrySet.cards;
      if (seen.shift() !== drawn || !seen.length) state.npcScrySet = null;
    }
    return drawn;
  }
  // ---------- 击破后的 Buff：下一轮「牌堆顶操作」（查看 / 重排 / 用一张手牌替换顶牌） ----------
  function playerPlanLocked(state) {
    return sidePlanLocked(state, 'player');
  }
  function sidePlanLocked(state, side) {
    const p = state && state.sidePlans && state.sidePlans[side];
    const n = (side === 'enemy' ? state.dealer : state.player || []).length;
    return !!(p && Object.keys(p.plan || {}).some(k => Number(k) > n));
  }
  function canUseRoundBuff(state) {
    return !!(state && state.roundBuff && state.status === 'playing' && state.stage === 'player' && !playerPlanLocked(state));
  }
  function topCardsOf(state, count) {
    const n = clamp(whole(count, 3), 1, 10), deck = Array.isArray(state && state.playerDeck) ? state.playerDeck : [];
    return deck.slice(-n).reverse();
  }
  function topCardsOfSide(state, side, count) {
    const n = clamp(whole(count, 3), 1, 10), deck = Array.isArray(state && (side === 'enemy' ? state.enemyDeck : state.playerDeck)) ? state[side === 'enemy' ? 'enemyDeck' : 'playerDeck'] : [];
    return deck.slice(-n).reverse();
  }
  function handScore(hand) {
    const v = handValue(hand);
    if (v.total > 21) return -v.total;
    return v.total === 21 ? 1000 : v.total;
  }
  // 只整理看见的 1～5 张。按位置取牌，多副牌里相同花色点数也不会串到窗口外。
  // 自己选最高的安全点数，同分少抽，优先两张黑杰克。压制时假设主角能在任意一步停牌，
  // 尽量压低这些停牌点中的最高分，下一张就爆牌时主角没有新的停牌点。
  function orderVisibleCards(hand, top, pressure = false) {
    const candidates = top.slice().sort((a, b) => (pressure ? 1 : -1) * (cardInfo(a).value - cardInfo(b).value));
    let best = null;
    function visit(path, rest, peak) {
      for (let i = 0; i < rest.length; i++) {
        const next = path.concat(rest[i]), left = rest.slice();
        left.splice(i, 1);
        const total = handValue(hand.concat(next)).total, bust = total > 21;
        const score = bust ? 0 : total === 21 && hand.length + next.length === 2 ? 22 : total;
        const high = Math.max(peak, score);
        if (pressure) {
          if (total < 21 && left.length) { visit(next, left, high); continue; }
          if (!best || high < best.score || (high === best.score && next.length < best.length))
            best = { score: high, length: next.length, order: next.concat(left) };
        } else {
          if (bust) continue;
          if (!best || score > best.score || (score === best.score && next.length < best.length))
            best = { score, length: next.length, order: next.concat(left) };
          if (total < 21 && left.length) visit(next, left, high);
        }
      }
    }
    visit([], candidates, 0);
    return best ? best.order : top;
  }
  function reorderVisible(state, side, count) {
    const deck = side === 'enemy' ? state.enemyDeck : state.playerDeck;
    const top = topCardsOfSide(state, side, count);
    if (!top.length) return top;
    const order = orderVisibleCards(side === 'enemy' ? state.dealer : state.player, top, side === 'player');
    deck.splice(-top.length, top.length, ...order.slice().reverse());
    return order;
  }
  function scryShouldHit(state, rules) {
    const current = handValue(state.dealer).total;
    if (current >= 21) return false;
    const hand = state.dealer.slice();
    for (const card of state.npcScrySet.cards) {
      hand.push(card);
      const total = handValue(hand).total;
      if (total > 21) break;
      if (total > current) return true;
    }
    // 软牌的 A 降为 1 后可能暂时掉分。已能赢下停牌的主角时不冒险。
    const player = handValue(state.player).total;
    if (state.playerStood && current >= player) return false;
    return (current < player || dealerShouldHit(state.dealer, rules)) &&
      handValue(state.dealer.concat(state.npcScrySet.cards[0])).total <= 21;
  }
  function bestCardIndex(cards, hand) {
    let best = 0, score = -1e9;
    for (let i = 0; i < cards.length; i++) {
      const s = handScore(hand.concat([cards[i]]));
      if (s > score) { score = s; best = i; }
    }
    return best;
  }
  function bestForcedValue(hand, min) {
    let best = min, score = -1e9;
    for (let v = min; v <= 11; v++) {
      const s = handScore(hand.concat([valueCardId(v, 0)]));
      if (s > score) { score = s; best = v; }
    }
    return best;
  }
  function reorderPlayerTop(state, order) {
    if (!Array.isArray(order) || !order.length || playerPlanLocked(state)) return { ok: false, error: '本轮有指定牌点条件，暂时不能调整牌堆顶。' };
    const want = topCardsOf(state, order.length);
    if (want.length !== order.length || topCardsOf(state, order.length).slice().sort().join('|') !== order.slice().sort().join('|')) return { ok: false, error: '牌堆顶的牌已经变化，请重新查看。' };
    state.playerDeck = state.playerDeck.slice(0, -order.length).concat(order.slice().reverse());
    return { ok: true, order: order.slice(), cards: topCardsOf(state, order.length) };
  }
  function swapHandWithTop(state, handIndex, topIndex) {
    if (!state || state.status !== 'playing' || state.stage !== 'player' || playerPlanLocked(state)) return { ok: false, error: '现在不能交换手牌与牌堆顶。' };
    const hi = whole(handIndex, -1), ti = whole(topIndex, -1), hand = state.player || [];
    if (hi < 0 || hi >= hand.length || ti < 0 || ti >= topCardsOf(state, 10).length) return { ok: false, error: '请选择一张手牌和一张牌堆顶的牌。' };
    const di = state.playerDeck.length - 1 - ti;
    const oldHand = state.player[hi], oldTop = state.playerDeck[di];
    state.player[hi] = oldTop; state.playerDeck[di] = oldHand;
    return { ok: true, hand: oldTop, top: oldHand, handIndex: hi, topIndex: ti, cards: topCardsOf(state, 10) };
  }
  function buffLabel(buff) {
    if (!buff) return '';
    const n = Number(buff.count) || 3;
    if (buff.reorder && buff.swap) return '牌堆顶·观星改牌';
    if (buff.reorder) return '牌堆顶·重排';
    if (buff.swap) return '牌堆顶·换牌';
    return '牌堆顶·透视';
  }
  function cue(state, scheme, key) {
    if (!scheme.scripts?.[key]?.list?.length) return false;
    state.cues.push(key);
    return true;
  }
  // 只在真实拿牌时暂停。场景播完事件再恢复同一次行动，后续技能、补牌和胜负判定都读取更新后的状态。
  function* takeCard(state, scheme, side) {
    const card = drawCard(state, scheme, side);
    if (side === 'enemy') {
      state.dealer.push(card);
      state.dealerHidden = false;
    } else state.player.push(card);
    if (cue(state, scheme, side + 'Draw')) yield side + 'Draw';
    return card;
  }
  // 纯规则调用保持同步，场景则逐步执行同一套规则。
  function finishSteps(steps) {
    let step = steps.next();
    while (!step.done) step = steps.next();
    return step.value;
  }
  function matchesGroup(groups, state, scheme, env = runtimeEnv()) {
    const queries = computeQueries(state, scheme);
    return groups.some(group => group.every(([kind, ref, flag, value, op]) => {
      if (kind === 0) return env.switchValue(ref) === (flag === 0);
      const actual = kind === 'query' ? queries[ref] : env.varValue(ref);
      return compareOutcomeVar(actual, ['=', '>=', '<=', '>', '<', '!='][op], value);
    }));
  }
  function initialState(scheme, seed) {
    const rules = scheme.rules;
    const state = {
      cues: [], learnedSkills: [], rngState: seedOf(seed), status: 'playing', stage: 'player', startChips: rules.startChips, chips: rules.startChips,
      bet: rules.bet, wager: rules.bet, roundsPlayed: 0, wins: 0, losses: 0, pushes: 0, blackjacks: 0,
      playerDeck: [], enemyDeck: [], caps: { playerMin: 2, playerMax: 11, enemyMin: 2, enemyMax: 11 }, enemyStood: false,
      sidePlans: null, sideRuleText: { player: '不限', enemy: '不限' }, debuffRounds: 0, debuffAmount: 0, debuffActive: null,
      nextRoundBuff: null, roundBuff: null, pendingForcedDraws: [],
      turn: 'player', playerStood: false, turnCount: 0, lastTurnLog: '',
      silenceRounds: { player: 0, enemy: 0 }, silenceTurns: { player: 0, enemy: 0 }, npcScrySet: null,
      playerDebuffRounds: 0, playerDebuffAmount: 0, playerDebuffActive: null, playerForcedDraws: [],
      player: [], dealer: [], dealerHidden: true, lastRound: null, gaveUp: false, endReason: '',
      confidence: scheme.weak ? scheme.weak.confidenceMax : 0, weakBroken: false, weakExposed: false, weakBreakClicks: 0, weakBreakCount: 0,
    };
    cue(state, scheme, 'opening');
    return state;
  }
  function createState(scheme, seed) {
    if (scheme.dark?.battle && scheme.dark.momentum) return hidden21.momentum.start(scheme, seed);
    if (scheme.dark) return hidden21.start(scheme, seed);
    const state = initialState(scheme, seed);
    finishSteps(dealRound(state, scheme));
    return state;
  }
  function* dealRound(state, scheme) {
    if (scheme.weak?.perRound) {
      state.confidence = scheme.weak.confidenceMax;
      state.weakBroken = state.weakExposed = false;
      state.weakBreakClicks = 0;
    }
    cue(state, scheme, 'roundStart');
    const rules = scheme.rules;
    state.stage = 'player'; state.player = []; state.dealer = []; state.dealerHidden = true; state.lastRound = null; state.wager = rules.bet;
    state.enemyStood = false; state.playerStood = false; state.turnCount = 0; state.lastTurnLog = ''; state.npcScrySet = null;
    const conds = roundRuleFor(scheme, state.roundsPlayed + 1), reduce = state.debuffRounds > 0 ? state.debuffAmount : 0;
    const reducePlayer = state.playerDebuffRounds > 0 ? state.playerDebuffAmount : 0;
    const pp = buildDrawPlan(conds.player, reducePlayer), ep = buildDrawPlan(conds.enemy, reduce);
    state.sidePlans = { player: pp, enemy: ep };
    state.caps = { playerMin: pp.lower, playerMax: pp.upper, enemyMin: ep.lower, enemyMax: ep.upper };
    state.sideRuleText = { player: describeCardConds(conds.player, reducePlayer), enemy: describeCardConds(conds.enemy, reduce) };
    state.debuffActive = reduce > 0 ? { amount: reduce, rounds: state.debuffRounds } : null;
    state.playerDebuffActive = reducePlayer > 0 ? { amount: reducePlayer, rounds: state.playerDebuffRounds } : null;
    if (reduce > 0) state.debuffRounds--;
    if (reducePlayer > 0) state.playerDebuffRounds--;
    // 上一轮击破后获得的 Buff 在“下一轮”可用；未使用则随这一轮结束过期。
    state.roundBuff = state.nextRoundBuff; state.nextRoundBuff = null;
    state.playerDeck = makeDeckForRange(state, scheme, pp.lower, pp.upper);
    state.enemyDeck = makeDeckForRange(state, scheme, ep.lower, ep.upper);
    state.turn = rules.firstActor === 'player' ? 'player' : 'enemy';
    if (rules.turnMode === 'alternate') {
      let log = runSkillWindow(state, scheme, 'roundStart');
      if (state.status === 'playing' && state.stage === 'player') {
        if (state.turn === 'player') log += runSkillWindow(state, scheme, 'turnStart', 'player');
        else { const adv = yield* advanceAlternateSteps(state, scheme); log += adv.text; }
      }
      state.lastTurnLog = log;
    } else if (state.learnedSkills.length) state.lastTurnLog = runSkillWindow(state, scheme, 'roundStart');
  }
  function finishGame(state, status, reason) { state.status = status; state.endReason = reason || ''; state.dealerHidden = false; }
  function checkGameEnd(state, scheme) {
    const r = scheme.rules;
    if (r.targetChips > 0 && state.chips >= r.targetChips) finishGame(state, 'won', 'target');
    else if (state.chips < r.bet) finishGame(state, 'lost', 'bankrupt');
    else if (r.maxLosses > 0 && state.losses >= r.maxLosses) finishGame(state, 'lost', 'loss_limit');
    else if (state.roundsPlayed >= r.rounds) {
      const map = { win: 'won', lose: 'lost', draw: 'draw',
        score: state.wins === state.losses ? 'draw' : state.wins > state.losses ? 'won' : 'lost' };
      finishGame(state, map[r.roundsResult] || 'lost', 'rounds');
    }
  }
  // ---------- 剧情结果条件与弱点击破 ----------
  // 运行时读取工程开关/变量；纯函数测试可以传入自己的 env（switchValue / varValue）。
  function runtimeEnv() {
    const g = typeof globalThis !== 'undefined' ? globalThis : {};
    const sw = g.$gameSwitches || null, vars = g.$gameVariables || null;
    return {
      switchValue: id => !!(sw && typeof sw.value === 'function' ? sw.value(Number(id)) : false),
      varValue: id => Number(vars && typeof vars.value === 'function' ? vars.value(Number(id)) : 0) || 0,
    };
  }
  function compareOutcomeVar(cur, op, amount) {
    if (op === '>') return cur > amount; if (op === '<') return cur < amount;
    if (op === '<=') return cur <= amount; if (op === '=') return cur === amount; if (op === '!=') return cur !== amount;
    return cur >= amount;
  }
  function outcomeConditionMet(o, env) {
    if (o.kind === 'switch') return !!env.switchValue(o.target) === (o.value !== false);
    return compareOutcomeVar(Number(env.varValue(o.target)) || 0, o.op || '>=', Number(o.amount) || 0);
  }
  function findForcedOutcome(state, scheme, env) {
    if (!Array.isArray(scheme.outcomes) || !scheme.outcomes.length) return null;
    const roundNo = state.roundsPlayed + 1, e = env || runtimeEnv();
    for (const o of scheme.outcomes) if (roundMatches(o.rounds, roundNo) && outcomeConditionMet(o, e)) return o;
    return null;
  }
  // 剧情杀的改写牌面也要遵守本轮抽牌条件：在双方允许的点数范围 [min,max] 内找最接近 21 的必胜/必负组合。
  // 尽量用最少的牌数，优先 21 对 20；范围很低/很窄时会自动退到仍能成立的较低点数。
  function scriptedValueHand(minValue, maxValue, target) {
    const lo = clamp(whole(minValue, 2), 2, 11), hi = clamp(whole(maxValue, 11), 2, 11);
    const vals = []; for (let v = hi; v >= lo; v--) vals.push(v);
    const dp = Array.from({ length: target + 1 }, () => null); dp[0] = [];
    for (let t = 1; t <= target; t++) {
      for (const v of vals) {
        if (t < v || !dp[t - v]) continue;
        const cand = [v, ...dp[t - v]];
        if (!dp[t] || cand.length < dp[t].length || (cand.length === dp[t].length && cand.join(',') > dp[t].join(','))) dp[t] = cand;
      }
    }
    return dp[target];
  }
  function scriptedHandsForCaps(caps, result) {
    const wantWin = result !== 'lose';
    const c = {
      playerMin: clamp(whole(caps && caps.playerMin, 2), 2, 11), playerMax: clamp(whole(caps && caps.playerMax, 11), 2, 11),
      enemyMin: clamp(whole(caps && caps.enemyMin, 2), 2, 11), enemyMax: clamp(whole(caps && caps.enemyMax, 11), 2, 11),
    };
    const winnerLo = wantWin ? c.playerMin : c.enemyMin, winnerHi = wantWin ? c.playerMax : c.enemyMax;
    const loserLo = wantWin ? c.enemyMin : c.playerMin, loserHi = wantWin ? c.enemyMax : c.playerMax;
    for (let winTotal = 21; winTotal >= 2; winTotal--) {
      const wv = scriptedValueHand(winnerLo, winnerHi, winTotal); if (!wv || wv.length > 5) continue;
      for (let loseTotal = winTotal - 1; loseTotal >= 2; loseTotal--) {
        const lv = scriptedValueHand(loserLo, loserHi, loseTotal); if (!lv || lv.length > 5) continue;
        return wantWin ? { player: wv, dealer: lv } : { player: lv, dealer: wv };
      }
    }
    // 理论上 2..11 的任一上限都能凑出至少 2 对 1，这里只是保险。
    return { player: [7, 7, 4], dealer: [10, 9] };
  }
  function plannedValueHand(sidePlan, target) {
    if (!sidePlan) return null;
    const forced = sidePlan.plan || {}, maxIdx = Math.max(0, ...Object.keys(forced).map(Number));
    const maxLen = Math.min(10, Math.max(5, maxIdx));
    const vals = []; for (let v = sidePlan.upper; v >= sidePlan.lower; v--) vals.push(v);
    for (let len = Math.max(1, maxIdx); len <= maxLen; len++) {
      let states = new Map([[0, []]]);
      for (let pos = 1; pos <= len; pos++) {
        const next = new Map(), choices = forced[pos] != null ? [forced[pos]] : vals;
        for (const [sum, arr] of states) for (const v of choices) {
          const ns = sum + v;
          if (ns <= target && ns <= 21 && !next.has(ns)) next.set(ns, arr.concat(v));
        }
        states = next;
      }
      if (states.has(target)) return states.get(target);
    }
    return null;
  }
  // 剧情杀改写也遵守本轮全部“具体牌点”条件：指定第 N 张、最大/最小正好是、范围。
  function scriptedHandsForPlans(playerPlan, enemyPlan, result) {
    const wantWin = result !== 'lose';
    const wp = wantWin ? playerPlan : enemyPlan, lp = wantWin ? enemyPlan : playerPlan;
    if (!wp || !lp) return null;
    for (let wt = 21; wt >= 2; wt--) {
      const wh = plannedValueHand(wp, wt); if (!wh) continue;
      for (let lt = wt - 1; lt >= 2; lt--) {
        const lh = plannedValueHand(lp, lt); if (!lh) continue;
        return wantWin ? { player: wh, dealer: lh } : { player: lh, dealer: wh };
      }
    }
    return null;
  }
  function valueCardId(value, index) {
    const suits = ['S', 'H', 'D', 'C'];
    if (value === 10) { const ranks = ['10', 'J', 'Q', 'K']; return suits[index % 4] + '-' + ranks[Math.floor(index / 4) % ranks.length]; }
    if (value === 11) return suits[index % 4] + '-A';
    return suits[index % 4] + '-' + value;
  }
  function scriptedHandCards(values) { return values.map((v, i) => valueCardId(v, i)); }
  function applyScriptedHands(state, result, scheme) {
    const caps = state.caps || capsForRound(scheme, state.roundsPlayed + 1);
    const hands = (state.sidePlans && scriptedHandsForPlans(state.sidePlans.player, state.sidePlans.enemy, result)) || scriptedHandsForCaps(caps, result);
    state.player = scriptedHandCards(hands.player); state.dealer = scriptedHandCards(hands.dealer);
    state.dealerHidden = false;
  }
  function hasBreakButton(state, scheme) {
    return !!currentScreen(state, scheme)?.buttons?.some(b => b.bind.type === 'break');
  }
  function buttonVisible(button, state, scheme, env) {
    if (button.style === 'portrait') {
      const screen = currentScreen(state, scheme);
      // 结算借用玩家画面时，不能再触发上一轮的人物事件。
      if (!screen || (screen.slot === 'playerTurn' && slotForState(state) !== 'playerTurn')) return false;
      const last = state.regionUses?.[screen.id + '/' + button.id];
      if (last && (button.once === 'game' || (button.once === 'round' && last === currentRound(state, scheme)))) return false;
    }
    if (button.bind.type === 'break' && (state.status !== 'playing' || state.stage !== 'player' || state.weakBroken)) return false;
    return !button.showIf || (Array.isArray(button.showGroups) && matchesGroup(button.showGroups, state, scheme, env));
  }
  // 图标和点击共用同一套像素坐标。圆形取框选范围的内切圆，换图后仍保持正圆。
  function regionBox(b, bounds) {
    let w = bounds.w * b.w / 100, h = bounds.h * b.h / 100;
    if (b.shape === 'circle') w = h = Math.min(w, h);
    return { cx: bounds.x + bounds.w * b.x / 100, cy: bounds.y + bounds.h * b.y / 100, w, h };
  }
  // 使用当前位图的真实显示范围，排除等比缩放产生的留白。重叠区域以后放的为准。
  function hitRegion(regions, bounds, x, y) {
    if (!bounds || !bounds.w || !bounds.h || !inRect(bounds, x, y)) return null;
    for (let i = regions.length - 1; i >= 0; i--) {
      const b = regions[i], { cx, cy, w, h } = regionBox(b, bounds);
      const dx = Math.abs(x - cx), dy = Math.abs(y - cy);
      if (b.shape === 'circle' ? Math.hypot(dx, dy) <= w / 2 : dx <= w / 2 && dy <= h / 2) return b;
    }
    return null;
  }
  function useRegion(button, state, scheme, env) {
    const screen = currentScreen(state, scheme);
    if (button?.style !== 'portrait' || !screen?.buttons.includes(button) || !buttonVisible(button, state, scheme, env)) return false;
    if (button.once) {
      state.regionUses ||= {};
      state.regionUses[screen.id + '/' + button.id] = currentRound(state, scheme);
    }
    return true;
  }
  function breakByButton(state, scheme, button, env) {
    if (!button || button.bind.type !== 'break' || !currentScreen(state, scheme)?.buttons.includes(button) || !buttonVisible(button, state, scheme, env)) {
      return { ok: false, error: '现在无法点击这个弱点。' };
    }
    state.confidence = 0;
    state.weakExposed = true;
    return finishWeakBreak(state, scheme);
  }
  function interferenceAvailable(state, scheme, itemId) {
    if (!state || state.status !== 'playing' || state.stage !== 'player' || state.weakBroken || state.weakExposed) return false;
    const weak = scheme.weak;
    return !!(weak && Array.isArray(weak.items) && weak.items.some(it => it.id === itemId));
  }
  // 点击对手立绘的点击区（中心 x/y + 宽高 w/h，均为画面百分比）。
  function portraitRect(scheme, width, height, exposed = false) {
    const ck = scheme && scheme.weak && scheme.weak.click; if (!ck || (!ck.item && !exposed)) return null;
    return { x: Math.round((ck.x - ck.w / 2) / 100 * width), y: Math.round((ck.y - ck.h / 2) / 100 * height), w: Math.round(ck.w / 100 * width), h: Math.round(ck.h / 100 * height) };
  }
  function inRect(rect, x, y) { return !!rect && x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h; }
  function portraitInterferenceAvailable(state, scheme) {
    const ck = scheme && scheme.weak && scheme.weak.click;
    return !!(ck && ck.item && interferenceAvailable(state, scheme, ck.item));
  }
  function weakTriggerPrompt(weak) {
    if (weak.breakTrigger === 'keyX') return '按 X 键击破';
    if (weak.breakTrigger === 'holdX') return '长按 X 键击破';
    if (weak.breakTrigger === 'clickX') return '连续点击立绘/弱点 X ' + weak.clicks + ' 次击破';
    return '';
  }
  function stateDebuffText(state) {
    if (!state || !(state.debuffRounds > 0) && !state.debuffActive) return '';
    const amount = state.debuffActive ? state.debuffActive.amount : state.debuffAmount;
    const rounds = state.debuffActive ? state.debuffActive.rounds : state.debuffRounds;
    return '对手 debuff -' + amount + '点（' + rounds + ' 轮）';
  }
  function applyBreakEffects(state, effects) {
    const msgs = [];
    for (const e of Array.isArray(effects) ? effects : []) {
      if (e.kind === 'buffTop') {
        const cur = state.nextRoundBuff || { count: 0, reorder: false, swap: false };
        state.nextRoundBuff = { count: Math.max(cur.count, e.count), reorder: !!(cur.reorder || e.reorder), swap: !!(cur.swap || e.swap) };
        msgs.push('下一轮获得【牌堆顶操作】：可查看顶 ' + e.count + ' 张' + (e.reorder ? '、点两张交换重排' : '') + (e.swap ? '、用一张手牌替换其中一张' : '') + '。');
      } else {
        const applied = applySkillEffect(state, { owner: 'player' }, e);
        msgs.push(skillEffectText('player', e, applied));
      }
    }
    return msgs.join('');
  }
  // ---------- 技能卡：每张卡自包含“发动时机 + 顺位 + 效果列表”；按统一顺位结算，沉默即时影响后面的技能 ----------
  function otherSide(side) { return side === 'player' ? 'enemy' : 'player'; }
  function skillEffectText(owner, e, applied) {
    const target = otherSide(owner);
    if (e.kind === 'scry' && owner === 'enemy') {
      const own = applied.count ? '对手查看牌堆顶 ' + applied.count + ' 张' + (e.reorder ? '并调整顺序' : '') + '。' : '';
      return own + (applied.pressure ? '对手重排了你的牌堆顶 ' + applied.pressure + ' 张。' : '');
    }
    if (e.kind === 'scry') return '你获得【牌堆顶操作】：查看顶 ' + e.count + ' 张' + (e.reorder ? '、可点两张交换重排' : '') + (e.swap ? '、可用一张手牌替换其中一张' : '') + '。';
    if (e.kind === 'silence') return (target === 'enemy' ? '对手' : '你') + ' ' + e.value + (e.unit === 'turn' ? ' 回合' : ' 轮次') + '内被沉默，无法发动技能卡。';
    if (e.kind === 'forceDraw') return (target === 'enemy' ? '对手' : '你') + '接下来的 ' + e.count + ' 次抽牌强制' + (e.op === 'exact' ? '为 ' : '不小于 ') + e.value + ' 点（不走牌堆）。';
    if (e.kind === 'maxDebuff') return (target === 'enemy' ? '对手' : '你') + '之后 ' + e.rounds + ' 轮每张最大牌 -' + e.amount + ' 点。';
    return '';
  }
  function applySkillEffect(state, card, e) {
    const owner = card.owner;
    const target = otherSide(owner);
    if (e.kind === 'scry') {
      if (owner === 'enemy') {
        const cards = sidePlanLocked(state, 'enemy') ? [] : e.reorder
          ? reorderVisible(state, 'enemy', e.count) : topCardsOfSide(state, 'enemy', e.count);
        if (cards.length) state.npcScrySet = { cards, when: card.when, gate: card.gate };
        const pressure = card.pressure && e.reorder && !state.playerStood &&
          !playerPlanLocked(state) && !state.playerForcedDraws.length
          ? reorderVisible(state, 'player', e.count).length : 0;
        return { count: cards.length, pressure };
      }
      // 主角的观星：本轮出现「牌堆顶操作」按钮（也可只查看）；需要精确牌序抽完才显示。
      const cur = state.roundBuff || { count: 0, reorder: false, swap: false };
      state.roundBuff = { count: Math.max(cur.count, e.count), reorder: !!(cur.reorder || e.reorder), swap: !!(cur.swap || e.swap) };
      return e.count;
    }
    if (e.kind === 'silence') {
      if (e.unit === 'turn') state.silenceTurns[target] = Math.max(state.silenceTurns[target] || 0, e.value);
      else state.silenceRounds[target] = Math.max(state.silenceRounds[target] || 0, e.value);
    } else if (e.kind === 'forceDraw') {
      const q = target === 'enemy' ? state.pendingForcedDraws : state.playerForcedDraws;
      q.push({ op: e.op === 'exact' ? 'exact' : 'atLeast', value: e.value, count: e.count });
    } else if (e.kind === 'maxDebuff') {
      if (target === 'enemy') { state.debuffAmount = e.amount; state.debuffRounds = Math.max(state.debuffRounds || 0, e.rounds); }
      else { state.playerDebuffAmount = e.amount; state.playerDebuffRounds = Math.max(state.playerDebuffRounds || 0, e.rounds); }
    }
    return 0;
  }
  // 剧本按引用查当前工程的技能。获得的技能随本局状态释放，不修改方案、演员或存档。
  function eventSkill(state, scheme, cmd, library) {
    const single = cmd.source === 'effects';
    const source = (single ? library.effects : library.skills).find(item => item.id === cmd.id);
    if (!source) return '无法找到原技能，请检查技能库。';
    const effects = (single ? [source] : source.effectIds.map(id => library.effects.find(e => e.id === id))).map(normalizeSkillEffect);
    const card = { name: source.name, owner: 'player', effects, enabled: true, order: 100, when: 'roundStart' };
    if (cmd.mode === 'learn') {
      const key = cmd.source + '/' + source.id;
      if (state.learnedSkills.some(c => c.key === key)) return '本局已获得【' + source.name + '】。';
      state.learnedSkills.push({ ...card, key });
      return '获得【' + source.name + '】，从下一轮开始自动发动。';
    }
    // 击破时沿用原有的观星规则，下一轮可操作牌堆。其他时机直接作用于本轮。
    if (cmd.hook === 'broken') return '【' + source.name + '】' + applyBreakEffects(state, effects.map(e => e.kind === 'scry' ? { ...e, kind: 'buffTop' } : e));
    return resolveSkillEffects(state, scheme, card);
  }
  function applySkillCard(state, scheme, card) {
    cue(state, scheme, card.owner === 'enemy' ? 'enemySkill' : 'playerSkill');
    return resolveSkillEffects(state, scheme, card);
  }
  function resolveSkillEffects(state, scheme, card) {
    let text = '【' + card.name + '】';
    for (const e of card.effects) { const applied = applySkillEffect(state, card, e); text += skillEffectText(card.owner, e, applied); }
    return text;
  }
  // 发动窗口：roundStart = 每轮技能窗口（双方混排）；turnStart = 某一方回合开始。同一按 order 从大到小；沉默立即影响本窗口后续技能。
  function runSkillWindow(state, scheme, when, sideOnly) {
    if (!scheme?.rules) return '';
    const equipped = scheme.rules.turnMode === 'alternate' ? scheme.skillCards || [] : [];
    const cards = equipped.concat(state.learnedSkills || []).filter(c => c.enabled && c.when === when && (!sideOnly || c.owner === sideOnly)
      && (c.gate === 'before' ? !state.weakBroken : c.gate === 'after' ? state.weakBroken : true)).sort((a, b) => b.order - a.order);
    let text = '';
    const startSilenced = new Set(), newSkipped = new Set();
    if (when === 'roundStart') {
      // 消耗一次轮次计数，并记下本轮被沉默的对象，后面的行动窗口仍然受限。
      state.silencedThisRound = { player: false, enemy: false };
      for (const owner of ['player', 'enemy']) if ((state.silenceRounds[owner] || 0) > 0) { startSilenced.add(owner); state.silencedThisRound[owner] = true; state.silenceRounds[owner]--; }
    }
    for (const card of cards) {
      const owner = card.owner;
      if (card.key && cards.some(c => !c.key && c.owner === owner && c.name === card.name)) continue;
      if (state.silencedThisRound?.[owner] || (state.silenceRounds[owner] || 0) > 0 || (state.silenceTurns[owner] || 0) > 0) {
        if (!card.silent) text += '【' + card.name + '】被沉默，无法发动。';
        if (when === 'roundStart' && !startSilenced.has(owner)) newSkipped.add(owner);
        continue;
      }
      const result = applySkillCard(state, scheme, card);
      if (!card.silent) text += result;
    }
    if (when === 'roundStart') {
      for (const owner of newSkipped) if (state.silenceRounds[owner] > 0) {
        state.silencedThisRound[owner] = true;
        state.silenceRounds[owner]--;
      }
    } else if (when === 'turnStart' && sideOnly) {
      if ((state.silenceTurns[sideOnly] || 0) > 0) state.silenceTurns[sideOnly]--;
    }
    return text;
  }

  // ---------- 轮流行动：每轮先按 firstActor 定先手，再双方交替行动；每方在自己的回合可选择要牌或停牌 ----------
  function alternateShowdown(state, scheme) {
    const pd = handValue(state.player).total, dd = handValue(state.dealer).total;
    const pNat = state.player.length === 2 && pd === 21, dNat = state.dealer.length === 2 && dd === 21;
    let kind = 'push', reason = 'showdown';
    if (pNat && dNat) { kind = 'push'; reason = 'both_natural'; }
    else if (pNat) { kind = 'blackjack'; reason = 'player_natural'; }
    else if (dNat) { kind = 'lose'; reason = 'dealer_natural'; }
    else if (dd > 21) { kind = 'win'; reason = 'dealer_bust'; }
    else if (pd > dd) kind = 'win';
    else if (pd < dd) kind = 'lose';
    return settleRound(state, scheme, kind, { reason, doubled: state.wager > state.bet });
  }
  function advanceAlternate(state, scheme) {
    return finishSteps(advanceAlternateSteps(state, scheme));
  }
  function* advanceAlternateSteps(state, scheme) {
    let text = '', drew = [], guard = 0;
    const rules = scheme.rules;
    while (state.status === 'playing' && state.stage === 'player' && state.turn === 'enemy' && guard++ < 30) {
      if (state.enemyStood) { state.turn = 'player'; break; }
      state.turnCount++;
      // 行动前技能必须本次成功发动。轮初观星只保留当时看过的牌，不补看新牌。
      const seen = state.npcScrySet;
      if (seen && (seen.when === 'turnStart' || (seen.gate === 'before' && state.weakBroken))) state.npcScrySet = null;
      text += runSkillWindow(state, scheme, 'turnStart', 'enemy');
      const watching = state.npcScrySet && !state.pendingForcedDraws.length && !sidePlanLocked(state, 'enemy');
      const hit = watching ? scryShouldHit(state, rules) : dealerShouldHit(state.dealer, rules);
      if (!hit) {
        state.enemyStood = true; state.turn = 'player';
        text += ' 对手停牌，共 ' + handValue(state.dealer).total + ' 点。'; break;
      }
      const card = yield* takeCard(state, scheme, 'enemy'); drew.push(card);
      const dv = handValue(state.dealer);
      if (dv.total > 21) {
        const t = settleRound(state, scheme, 'win', { reason: 'dealer_bust', doubled: state.wager > state.bet });
        text += ' 对手抽到 ' + cardInfo(card).name + '，' + dv.total + ' 点，爆牌了！' + t; state.turn = 'player'; break;
      }
      // 持有观星时，17～20 点仍可在下次行动看牌后决定。21 点立即停。
      if (dv.total === 21 || (!watching && !dealerShouldHit(state.dealer, rules))) state.enemyStood = true;
      const bj = state.dealer.length === 2 && dv.total === 21;
      text += ' 对手抽到 ' + cardInfo(card).name + '，' + (bj ? '黑杰克 21 点，停牌！' : state.enemyStood ? '停牌，共 ' + dv.total + ' 点。' : '当前 ' + dv.total + ' 点。');
      if (state.playerStood) {
        if (state.enemyStood) { state.turn = 'player'; break; }
        continue; // 玩家已停牌，对手继续自己的回合直到停牌/爆牌
      }
      state.turn = 'player';
      text += runSkillWindow(state, scheme, 'turnStart', 'player');
      break;
    }
    if (state.status === 'playing' && state.stage === 'player' && state.playerStood && state.enemyStood) {
      state.dealerHidden = false; text += alternateShowdown(state, scheme);
    }
    return { text, drew };
  }
  function actAlternate(state, scheme, action) {
    return finishSteps(actAlternateSteps(state, scheme, action));
  }
  function* actAlternateSteps(state, scheme, action) {
    const rules = scheme.rules;
    if (state.stage !== 'player' || state.turn !== 'player' || state.playerStood) return { ok: false, error: '现在轮到对手行动，先稍等。' };
    if (action === 'stand') {
      if (!state.player.length) return { ok: false, error: '还没有抽牌：先点「要牌」抽 1 张，有牌后才能停牌。' };
      state.playerStood = true; state.turn = 'enemy';
      const adv = yield* advanceAlternateSteps(state, scheme);
      return { ok: true, action, enemyDrawn: adv.drew, message: '你选择停牌，共 ' + handValue(state.player).total + ' 点。' + adv.text };
    }
    if (action === 'double') {
      if (!rules.allowDouble) return { ok: false, error: '本局不允许加倍。' };
      if (state.player.length !== 1) return { ok: false, error: '抽到第一张牌后才能加倍。' };
      if (state.chips < state.bet * 2) return { ok: false, error: '筹码不够加倍。' };
      state.wager = state.bet * 2;
      const card = yield* takeCard(state, scheme, 'player');
      const pv = handValue(state.player).total;
      if (pv > 21) {
        state.dealerHidden = false; settleRound(state, scheme, 'lose', { reason: 'double_bust', doubled: true });
        return { ok: true, action, drawn: [card], message: '加倍！你抽到 ' + cardInfo(card).name + '，' + pv + ' 点，爆牌了。' };
      }
      state.playerStood = true; state.turn = 'enemy';
      const adv = yield* advanceAlternateSteps(state, scheme);
      return { ok: true, action, drawn: [card], enemyDrawn: adv.drew, message: '加倍！你抽到 ' + cardInfo(card).name + '，共 ' + pv + ' 点，自动停牌。' + adv.text };
    }
    if (action !== 'hit') return { ok: false, error: '没有这个动作。' };
    const drawNo = state.player.length + 1;
    const card = yield* takeCard(state, scheme, 'player');
    const pv = handValue(state.player);
    if (pv.total > 21) {
      state.dealerHidden = false; settleRound(state, scheme, 'lose', { reason: 'bust' });
      return { ok: true, action, drawn: [card], message: '你的第 ' + drawNo + ' 张：' + cardInfo(card).name + '，' + pv.total + ' 点，爆牌了。' };
    }
    if (pv.total === 21) state.playerStood = true;
    state.turn = 'enemy';
    const adv = yield* advanceAlternateSteps(state, scheme);
    return { ok: true, action, drawn: [card], enemyDrawn: adv.drew, message: '你的第 ' + drawNo + ' 张：' + cardInfo(card).name + '，' + pv.total + ' 点' + (pv.total === 21 ? '，正好 21 点，自动停牌！' : '。') + adv.text };
  }

  // 真正完成弱点击破：normal=继续正常牌局；win/lose=结束本轮次（after=end 则结束整局）；effects=执行击破效果列表（Buff / Debuff）。
  function finishWeakBreak(state, scheme) {
    if (!state || !state.weakExposed || state.status !== 'playing' || state.stage !== 'player') return { ok: false, error: '现在不能击破弱点。' };
    cue(state, scheme, 'broken');
    state.weakExposed = false; state.weakBroken = true; state.weakBreakCount++; state.weakBreakClicks = 0;
    const weak = scheme.weak;
    if (weak.breakResult === 'normal') return { ok: true, broken: true, exposed: false, forced: false, ended: false, message: '弱点击破！' };
    if (weak.breakResult === 'effects') {
      const text = applyBreakEffects(state, weak.breakEffects);
      return { ok: true, broken: true, exposed: false, forced: false, ended: false, effects: weak.breakEffects, message: '弱点击破！' + text };
    }
    const forced = { source: 'weak', result: weak.breakResult === 'lose' ? 'lose' : 'win', after: weak.after === 'continue' ? 'continue' : 'end' };
    const text = settleRound(state, scheme, forced.result, { forced });
    return { ok: true, broken: true, exposed: false, forced: true, result: forced.result, after: forced.after, ended: true, message: '弱点击破！' + text };
  }
  function clickWeakBreak(state, scheme) {
    const weak = scheme.weak;
    if (!state.weakExposed || state.status !== 'playing' || state.stage !== 'player' || weak.breakTrigger !== 'clickX') return { ok: false, error: '现在不能用连续点击击破。' };
    state.weakBreakClicks++;
    if (state.weakBreakClicks >= weak.clicks) return Object.assign(finishWeakBreak(state, scheme), { clicked: weak.clicks });
    return { ok: true, broken: false, exposed: true, clicked: state.weakBreakClicks, clicks: weak.clicks, message: '弱点暴露：已点击 ' + state.weakBreakClicks + ' / ' + weak.clicks + ' 次。' };
  }
  // 干扰按钮：降低对手信心；归零后按 breakTrigger 暴露/击破。normal=按正常牌局/分值继续；win/lose=锁定本轮并按 after 决定是否结束整局。
  function interfere(state, scheme, itemId) {
    if (!interferenceAvailable(state, scheme, itemId)) return { ok: false, error: state.weakBroken ? '弱点已经被击破了。' : state.weakExposed ? '弱点已经暴露，先击破它。' : '现在不能使用这个干扰。' };
    const item = scheme.weak.items.find(it => it.id === itemId);
    state.confidence = Math.max(0, state.confidence - item.damage);
    if (state.confidence > 0) {
      return { ok: true, action: 'interfere', item: item.id, broken: false, message: item.label + '：对手信心 -' + item.damage + '（剩 ' + state.confidence + '）。' };
    }
    const weak = scheme.weak;
    const useButton = hasBreakButton(state, scheme);
    if (weak.breakTrigger === 'auto' && !useButton) {
      state.weakExposed = true;
      const br = finishWeakBreak(state, scheme);
      if (!br.ok) return { ok: false, error: br.error };
      return {
        ok: true, action: 'interfere', item: item.id, broken: true, exposed: false, forced: !!br.forced, ended: !!br.ended,
        result: br.result, after: br.after, debuff: br.debuff, message: item.label + '命中！对手信心归零！' + br.message,
      };
    }
    cue(state, scheme, 'exposed');
    state.weakExposed = true; state.weakBreakClicks = 0;
    return { ok: true, action: 'interfere', item: item.id, broken: false, exposed: true, message: item.label + '命中！对手信心归零，弱点暴露！' + (useButton ? '点击出现的弱点按钮' : weakTriggerPrompt(weak)) + '。' };
  }
  function settleRound(state, scheme, kind, detail = {}) {
    const rules = scheme.rules, before = state.chips;
    let scripted = detail.forced ? {
      source: detail.forced.source || 'condition', result: detail.forced.result === 'lose' ? 'lose' : 'win', after: detail.forced.after === 'continue' ? 'continue' : 'end',
    } : null;
    if (!scripted) {
      const hit = findForcedOutcome(state, scheme);
      if (hit) scripted = { source: 'condition', result: hit.result, after: hit.after, kind: hit.kind, target: hit.target };
    }
    if (scripted) {
      kind = scripted.result === 'win' ? 'win' : 'lose';
      detail = { ...detail, reason: 'scripted' };
      applyScriptedHands(state, scripted.result, scheme);
    }
    let net = 0;
    if (kind === 'blackjack') net = Math.floor(state.wager * 1.5);
    else if (kind === 'win') net = state.wager;
    else if (kind === 'lose') net = -state.wager;
    state.chips += net;
    if (kind === 'blackjack') { state.wins++; state.blackjacks++; }
    else if (kind === 'win') state.wins++;
    else if (kind === 'lose') state.losses++;
    else state.pushes++;
    state.roundsPlayed++;
    state.stage = 'roundOver'; state.dealerHidden = false;
    const pv = handValue(state.player).total, dv = handValue(state.dealer).total;
    const reason = detail.reason || '';
    let text = '';
    if (kind === 'blackjack') text = '黑杰克！你赢了 ' + net + ' 枚筹码。';
    else if (kind === 'push') text = reason === 'both_natural' ? '双方都是黑杰克，平局，这一轮不输不赢。' : '平局，这一轮不输不赢。';
    else if (kind === 'win') text = (reason === 'dealer_bust' ? '对手爆牌，你赢了 ' : '你赢了 ') + net + ' 枚筹码。';
    else text = (reason === 'bust' || reason === 'double_bust' ? '你爆牌了，输掉 ' : reason === 'dealer_natural' ? '对手黑杰克，你输了 ' : '你输了 ') + (-net) + ' 枚筹码。';
    if (scripted) text = '【剧情杀】' + text + (scripted.after === 'end' ? ' 本轮后整局结束。' : ' 本轮按牌局规则继续。');
    state.lastRound = { kind: kind === 'blackjack' ? 'win' : kind, result: kind, net, wager: state.wager, chipsBefore: before, chipsAfter: state.chips, playerTotal: pv, dealerTotal: dv, reason, text, scripted };
    state.endReason = '';
    cue(state, scheme, slotForState(state));
    checkGameEnd(state, scheme);
    if (scripted && scripted.after === 'end') finishGame(state, scripted.result === 'win' ? 'won' : 'lost', 'scripted');
    if (state.status !== 'playing') cue(state, scheme, slotForState(state));
    return text;
  }
  function dealerShouldHit(cards, rules) {
    const v = handValue(cards);
    if (v.total < 17) return true;
    if (v.total === 17 && v.soft && rules.hitSoft17) return true;
    return false;
  }
  function* resolveDealer(state, scheme) {
    const rules = scheme.rules;
    state.dealerHidden = false;
    if (!state.enemyStood) {
      while (dealerShouldHit(state.dealer, rules)) yield* takeCard(state, scheme, 'enemy');
      state.enemyStood = !dealerShouldHit(state.dealer, rules);
    }
    const pd = handValue(state.player).total, dd = handValue(state.dealer).total;
    const pNat = state.player.length === 2 && pd === 21, dNat = state.dealer.length === 2 && dd === 21;
    let kind = 'push', reason = 'showdown';
    if (pNat && dNat) { kind = 'push'; reason = 'both_natural'; }
    else if (pNat) { kind = 'blackjack'; reason = 'player_natural'; }
    else if (dNat) { kind = 'lose'; reason = 'dealer_natural'; }
    else if (dd > 21) { kind = 'win'; reason = 'dealer_bust'; }
    else if (pd > dd) kind = 'win';
    else if (pd < dd) kind = 'lose';
    return settleRound(state, scheme, kind, { reason, doubled: state.wager > state.bet });
  }
  // 轮流抽牌：你每抽 1 张后，对手的回合就抽 1 张；对手到 17 点（软 17 按规则）停牌；停牌后不再抽。
  function enemyOneTurn(state, scheme) {
    return finishSteps(enemyOneTurnSteps(state, scheme));
  }
  function* enemyOneTurnSteps(state, scheme) {
    const rules = scheme.rules;
    state.dealerHidden = false;
    if (state.enemyStood) return { drew: [], ended: false, text: ' 对手已停牌，共 ' + handValue(state.dealer).total + ' 点。' };
    if (!dealerShouldHit(state.dealer, rules)) {
      state.enemyStood = true;
      return { drew: [], ended: false, text: ' 对手停牌，共 ' + handValue(state.dealer).total + ' 点。' };
    }
    const card = yield* takeCard(state, scheme, 'enemy');
    const dv = handValue(state.dealer);
    if (dv.total > 21) {
      const text = settleRound(state, scheme, 'win', { reason: 'dealer_bust' });
      return { drew: [card], ended: true, text: ' 对手抽到 ' + cardInfo(card).name + '，' + dv.total + ' 点，爆牌了！' + text };
    }
    if (!dealerShouldHit(state.dealer, rules)) state.enemyStood = true;
    const bj = state.dealer.length === 2 && dv.total === 21;
    return { drew: [card], ended: false, text: ' 对手抽到 ' + cardInfo(card).name + '，' + (bj ? '黑杰克 21 点，停牌！' : state.enemyStood ? '停牌，共 ' + dv.total + ' 点。' : '当前 ' + dv.total + ' 点。') };
  }
  function actionAvailable(state, scheme, action) {
    if (scheme.dark) return (state.status === 'playing' && action === 'forfeit') || hidden21.actions(state).includes(action);
    if (action === 'leave') return state.status !== 'playing';
    if (state.status !== 'playing') return false;
    if (action === 'forfeit') return true;
    if (action === 'next') return state.stage === 'roundOver';
    if (scheme.rules.turnMode === 'alternate') {
      if (state.stage !== 'player' || state.turn !== 'player' || state.playerStood) return false;
      if (action === 'hit') return true;
      if (action === 'stand') return state.player.length > 0;
      if (action === 'double') return !!(scheme.rules.allowDouble && state.player.length === 1 && state.chips >= state.bet * 2);
      return false;
    }
    if (action === 'hit') return state.stage === 'player';
    if (action === 'stand') return state.stage === 'player' && state.player.length > 0;
    if (action === 'double') return state.stage === 'player' && scheme.rules.allowDouble && state.player.length === 1 && state.chips >= state.bet * 2;
    return false;
  }
  function act(state, scheme, action) {
    return finishSteps(actionSteps(state, scheme, action));
  }
  function* actionSteps(state, scheme, action) {
    if (scheme.dark) return hidden21.play(state, scheme, action);
    const rules = scheme.rules;
    if (action === 'leave') {
      if (state.status === 'playing') return { ok: false, error: '牌局还没有结束。' };
      return { ok: true, action, exit: true, message: '' };
    }
    if (action === 'forfeit') {
      if (state.status !== 'playing') return { ok: false, error: '牌局已经结束。' };
      state.gaveUp = true; state.stage = 'roundOver'; state.dealerHidden = false;
      finishGame(state, 'aborted', 'forfeit');
      cue(state, scheme, 'abort');
      return { ok: true, action, message: '你决定中途离开。' };
    }
    if (state.status !== 'playing') return { ok: false, error: '牌局已经结束。' };
    if (action === 'next') {
      if (state.stage !== 'roundOver') return { ok: false, error: '这一轮还没有结束。' };
      yield* dealRound(state, scheme);
      if (rules.turnMode === 'alternate') return { ok: true, action, message: '新的一轮开始了。' + (state.lastTurnLog || '') + (state.stage === 'player' ? ' 轮到你行动：要牌或停牌。' : '') };
      return { ok: true, action, message: '新的一轮开始了：点「要牌」抽第 1 张（你一张，对手也一张）。' };
    }
    if (!['hit', 'stand', 'double'].includes(action)) return { ok: false, error: '没有这个动作。' };
    if (rules.turnMode === 'alternate') return yield* actAlternateSteps(state, scheme, action);
    if (state.stage !== 'player') return { ok: false, error: '现在不是要牌的时候。' };
    if (action === 'double') {
      if (!rules.allowDouble) return { ok: false, error: '本局不允许加倍。' };
      if (state.player.length !== 1) return { ok: false, error: '抽到第一张牌后才能加倍。' };
      if (state.chips < state.bet * 2) return { ok: false, error: '筹码不够加倍。' };
      state.wager = state.bet * 2;
      const card = yield* takeCard(state, scheme, 'player');
      const pv = handValue(state.player).total;
      if (pv > 21) {
        state.dealerHidden = false; settleRound(state, scheme, 'lose', { reason: 'double_bust' });
        return { ok: true, action, drawn: [card], message: '加倍！你抽到 ' + cardInfo(card).name + '，' + pv + ' 点，爆牌了。' };
      }
      const before = state.dealer.length;
      const text = yield* resolveDealer(state, scheme);
      const extra = state.dealer.slice(before).map(c => cardInfo(c).name).join('、');
      return { ok: true, action, drawn: [card], message: '加倍！你抽到 ' + cardInfo(card).name + '，共 ' + pv + ' 点。' + (extra ? '对手补牌：' + extra + '。' : '') + text };
    }
    if (action === 'hit') {
      const drawRound = state.player.length + 1;
      const card = yield* takeCard(state, scheme, 'player');
      const pv = handValue(state.player);
      if (pv.total > 21) {
        state.dealerHidden = false; settleRound(state, scheme, 'lose', { reason: 'bust' });
        return { ok: true, action, drawn: [card], message: '第 ' + drawRound + ' 轮抽牌：你抽到 ' + cardInfo(card).name + '，' + pv.total + ' 点，爆牌了。' };
      }
      if (pv.total === 21) {
        const text = yield* resolveDealer(state, scheme);
        return { ok: true, action, drawn: [card], message: '第 ' + drawRound + ' 轮抽牌：你抽到 ' + cardInfo(card).name + '，正好 21 点！' + text };
      }
      const enemy = yield* enemyOneTurnSteps(state, scheme);
      return { ok: true, action, drawn: [card], enemyDrawn: enemy.drew, message: '第 ' + drawRound + ' 轮抽牌：你抽到 ' + cardInfo(card).name + '，当前 ' + pv.total + ' 点。' + enemy.text };
    }
    // stand
    if (!state.player.length) return { ok: false, error: '还没有抽牌，先点「要牌」。' };
    const before = state.dealer.length;
    const text = yield* resolveDealer(state, scheme);
    const extra = state.dealer.slice(before).map(c => cardInfo(c).name).join('、');
    return { ok: true, action, message: '你停牌了，共 ' + handValue(state.player).total + ' 点。' + (extra ? '对手补牌：' + extra + '。' : '') + text };
  }

  function currentRound(state, scheme) {
    if (scheme.dark) return state.roundsPlayed + (state.lastRound ? 0 : 1);
    return Math.min(scheme.rules.rounds, state.roundsPlayed + (state.lastRound ? 0 : 1));
  }
  function computeQueries(state, scheme) {
    return {
      victory: state.status === 'won', defeat: state.status === 'lost', draw: state.status === 'draw',
      complete: ['won', 'lost', 'draw'].includes(state.status), aborted: state.status === 'aborted',
      chips: state.chips, net: state.chips - scheme.rules.startChips, roundsPlayed: state.roundsPlayed,
      wins: state.wins, losses: state.losses, pushes: state.pushes, blackjacks: state.blackjacks, playedBlackjack: state.blackjacks > 0,
      currentRound: currentRound(state, scheme), enemyHandSize: state.dealer?.length || 0,
      weakExposed: !!state.weakExposed && !state.weakBroken, handSize: state.player?.length || 0,
      weakBroken: !!state.weakBroken || (state.status !== 'playing' && state.weakBreakCount > 0),
      weakBreakCount: Number(state.weakBreakCount) || 0, confidence: Number(state.confidence) || 0,
      rivalNumber: scheme.dark ? state.rival + 1 : 0, bossChips: state.bossChips || 0, bossHp: state.bossHp || 0, playerHp: state.hp || 0,
      status: state.status,
    };
  }
  function resultOf(state) { return state.status === 'won' ? 1 : state.status === 'lost' ? -1 : 0; }
  function slotForState(state) {
    if (state.status === 'won') return 'victory';
    if (state.status === 'lost') return 'defeat';
    if (state.status === 'draw') return 'draw';
    if (state.status === 'aborted') return 'abort';
    if (state.stage === 'roundOver' && state.lastRound) return state.lastRound.kind === 'lose' ? 'roundLose' : state.lastRound.kind === 'push' ? 'roundPush' : 'roundWin';
    return 'playerTurn';
  }
  function screenForSlot(scheme, slot) {
    const chain = {
      victory: ['victory', 'roundWin', 'playerTurn'], defeat: ['defeat', 'roundLose', 'playerTurn'], draw: ['draw', 'roundPush', 'playerTurn'],
      abort: ['abort', 'defeat', 'roundLose', 'playerTurn'], roundWin: ['roundWin', 'playerTurn'], roundLose: ['roundLose', 'playerTurn'], roundPush: ['roundPush', 'playerTurn'], playerTurn: ['playerTurn'],
    }[slot] || ['playerTurn'];
    for (const s of chain) { const hit = scheme.screens.find(x => x.slot === s); if (hit) return hit; }
    return scheme.screens[0] || null;
  }
  function currentScreen(state, scheme) { return screenForSlot(scheme, slotForState(state)); }

  // 规则只执行一次。演出根据两次操作之间的手牌快照安排顺序，绝不再抽牌或触发技能。
  function tableSnapshot(state) {
    return { ...state, player: state.player.slice(), dealer: state.dealer.slice() };
  }
  function cardFrames(frames, speed) {
    if (speed === 'off') return 0;
    const factor = speed === 'fast' ? 0.58 : speed === 'slow' ? 1.45 : 1;
    return Math.max(3, Math.round(frames * factor));
  }
  function cardSequence(before, after, action, speed = 'normal') {
    if (speed === 'off') return [];
    const steps = [];
    let shown = before || { ...after, player: [], dealer: [], enemyStood: false };
    const step = (kind, frames, next, side = '') => {
      steps.push({ kind, side, frames: cardFrames(frames, speed), from: shown, to: next });
      shown = next;
    };
    const sides = ['player', 'dealer'];
    // 下一轮和剧情指定胜负都可能替换整手牌。用最终牌面重新发牌，避免展示作废的抽牌。
    const replaced = sides.some(side => shown[side].some((id, i) => after[side][i] !== id));
    if (action === 'next' || replaced) {
      const cleared = { ...(action === 'next' ? after : shown), player: [], dealer: [], enemyStood: false, dealerHidden: false };
      if (shown.player.length || shown.dealer.length) step('collect', 16, cleared);
      else shown = cleared;
    }
    if (action === 'stand') step('stand', 15, { ...shown, playerStood: true });
    for (const side of sides) {
      if (side === 'dealer' && shown.dealerHidden && shown.dealer.length &&
          (!after.dealerHidden || after.dealer.length > shown.dealer.length)) {
        step('reveal', 14, { ...shown, dealerHidden: false }, side);
      }
      const start = shown[side].length;
      for (let i = start; i < after[side].length; i++) {
        const next = { ...shown, [side]: after[side].slice(0, i + 1) };
        if (side === 'dealer') {
          next.dealerHidden = after.dealerHidden && i + 1 === after.dealer.length;
          next.enemyStood = after.enemyStood && i + 1 === after.dealer.length;
        }
        step('deal', i === start ? 21 : 16, next, side);
      }
    }
    if (before && after.roundsPlayed > before.roundsPlayed && after.lastRound) {
      step('settle', 25, after);
    }
    return steps;
  }

  const api = {
    hidden21,
    tableSnapshot, cardSequence, actionSteps,
    KEY, GAME_ID, GAME_NAMES, PLUGIN_NAME, ACTIONS, SLOTS, QUERIES, ROUND_RESULTS, PARAMS, MAX_SCHEMES, MAX_SCREENS, MAX_BUTTONS,
    paramDef, queryDef, parseParamValue, formatParamValue, parseOverrides, overridesToText,
    defaultRules, brandNewScheme, imageNameOf, tableLayers, normalizeScheme, normalizeSkillEffect, resolveLoadout, makeScheme, stripCompiled, validateRules,
    makeDeck, cardInfo, handValue, isNatural, createState, act, actionAvailable, computeQueries, resultOf, slotForState, currentScreen, screenForSlot,
    matchesGroup, seedOf, runtimeEnv, roundMatches, validRoundSpec, outcomeConditionMet, findForcedOutcome, roundRuleFor, buildDrawPlan, describeCardConds,
    capsForRound, scriptedValueHand, scriptedHandsForCaps, plannedValueHand, scriptedHandsForPlans, valueCardId, makeDeckForRange,
    playerPlanLocked, canUseRoundBuff, topCardsOf, reorderPlayerTop, swapHandWithTop, buffLabel, applyBreakEffects,
    topCardsOfSide, bestCardIndex, bestForcedValue, handScore, sidePlanLocked, runSkillWindow, applySkillCard, advanceAlternate, actAlternate,
    eventSkill, buttonVisible, buttonRects, hitButton, regionBox, hitRegion, useRegion, breakByButton, hasBreakButton,
    interferenceAvailable, portraitRect, inRect, portraitInterferenceAvailable, weakTriggerPrompt, finishWeakBreak, clickWeakBreak,
    interfere, applyScriptedHands, enemyOneTurn,
  };
  if (typeof Game_Interpreter === 'undefined') {
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    if (typeof window !== 'undefined') window.RpgStudioHidden21 = hidden21;
    return;
  }

  // =====================================================================
  //  MZ 运行时：音效/绘图/宿主 API/场景
  // =====================================================================
  const W = () => Graphics.width;
  const H = () => Graphics.height;
  function setFont(ui, size, color, outline = 3) {
    ui.fontFace = (typeof $gameSystem !== 'undefined' && $gameSystem.mainFontFace && $gameSystem.mainFontFace()) || DEFAULT_FONT;
    ui.fontSize = size; ui.textColor = color || '#f5eee2'; ui.outlineColor = 'rgba(4,2,8,0.72)'; ui.outlineWidth = outline;
  }
  function drawPanel(ctx, x, y, w, h, fill = 'rgba(10,7,16,0.82)', line = 'rgba(218,185,121,0.35)', cut = 10) {
    const c = Math.min(cut, w / 2, h / 2);
    ctx.save(); ctx.beginPath(); ctx.moveTo(x + c, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + h - c); ctx.lineTo(x + w - c, y + h); ctx.lineTo(x, y + h); ctx.lineTo(x, y + c); ctx.closePath();
    ctx.fillStyle = fill; ctx.fill(); ctx.lineWidth = 1; ctx.strokeStyle = line; ctx.stroke(); ctx.restore();
  }
  function roundRect(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2); ctx.beginPath(); ctx.moveTo(x + rr, y); ctx.arcTo(x + w, y, x + w, y + h, rr); ctx.arcTo(x + w, y + h, x, y + h, rr); ctx.arcTo(x, y + h, x, y, rr); ctx.arcTo(x, y, x + w, y, rr); ctx.closePath();
  }
  function wrapText(ui, value, width, maxLines) {
    const text = String(value == null ? '' : value), lines = []; let line = '';
    for (const ch of text) {
      if (ch === '\n') { lines.push(line); line = ''; continue; }
      if (line && ui.measureTextWidth(line + ch) > width) { lines.push(line); line = ch; } else line += ch;
      if (lines.length > maxLines) break;
    }
    if (line && lines.length <= maxLines) lines.push(line);
    return lines.slice(0, maxLines);
  }
  function drawWrapped(ui, value, x, y, width, lineHeight, maxLines) {
    const lines = wrapText(ui, value, width, maxLines);
    for (let i = 0; i < lines.length; i++) ui.drawText(lines[i], x, y + i * lineHeight, width, lineHeight, 'left');
    return lines.length * lineHeight;
  }
  function drawBackdrop(ctx, w, h) {
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#31202f'); bg.addColorStop(0.42, '#1d1326'); bg.addColorStop(1, '#09070e'); ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    const halo = ctx.createRadialGradient(w * 0.58, h * 0.45, 30, w * 0.58, h * 0.45, h * 0.78);
    halo.addColorStop(0, 'rgba(170,67,84,0.28)'); halo.addColorStop(0.5, 'rgba(87,45,97,0.12)'); halo.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = halo; ctx.fillRect(0, 0, w, h);
    ctx.save(); ctx.strokeStyle = 'rgba(226,197,143,0.075)'; ctx.lineWidth = 1;
    for (let i = -h; i < w; i += 82) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + h, h); ctx.stroke(); }
    ctx.restore();
    const floor = ctx.createLinearGradient(0, h * 0.62, 0, h); floor.addColorStop(0, 'rgba(5,3,9,0)'); floor.addColorStop(1, 'rgba(5,3,9,0.86)'); ctx.fillStyle = floor; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(224,190,124,0.25)'; ctx.lineWidth = 1; ctx.strokeRect(10.5, 10.5, w - 21, h - 21);
    ctx.fillStyle = '#a32335'; ctx.fillRect(0, 0, 8, h); ctx.fillStyle = 'rgba(224,190,124,0.6)'; ctx.fillRect(8, 0, 2, h);
  }

  // 按钮命中/排列的通用小工具：按百分比定位
  function buttonRects(screen, w, h) {
    return (screen.buttons || []).map((b, i) => {
      const diameter = Math.min(w, h) * b.h / 100;
      const bw = b.style === 'circle' ? diameter : w * b.w / 100;
      const bh = b.style === 'circle' ? diameter : h * b.h / 100;
      return { ...b, index: i, x: w * b.x / 100 - bw / 2, y: h * b.y / 100 - bh / 2, w: bw, h: bh };
    });
  }
  function hitButton(rects, x, y) {
    for (let i = rects.length - 1; i >= 0; i--) {
      const r = rects[i];
      if (r.style === 'circle') {
        if (Math.hypot(x - r.x - r.w / 2, y - r.y - r.h / 2) <= r.w / 2) return r;
      } else if (inRect(r, x, y)) return r;
    }
    return null;
  }
  function cardMetrics(n, area) {
    const gap = 8, maxW = 104;
    const cw = Math.min(maxW, Math.floor((area.w - Math.max(0, n - 1) * gap) / Math.max(1, n)));
    const ch = Math.min(area.h, Math.round(cw * 1.38));
    const total = n * cw + Math.max(0, n - 1) * gap;
    return { cw, ch, gap, total, start: area.x + Math.max(0, Math.floor((area.w - total) / 2)) };
  }
  function drawPlayingCard(ui, x, y, w, h, card, faceDown = false) {
    const ctx = ui.context;
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; roundRect(ctx, x + 3, y + 4, w, h, 6); ctx.fill();
    if (faceDown) { drawCardBack(ctx, x, y, w, h); ctx.restore(); return; }
    const c = cardInfo(card);
    ctx.fillStyle = '#f5eddc'; roundRect(ctx, x, y, w, h, 6); ctx.fill();
    ctx.strokeStyle = '#bfa77a'; ctx.lineWidth = 1.2; roundRect(ctx, x + 0.6, y + 0.6, w - 1.2, h - 1.2, 6); ctx.stroke();
    ctx.restore();
    const color = c.red ? '#b21f35' : '#241d2b';
    const small = Math.max(13, Math.round(w * 0.22)), big = Math.max(22, Math.round(w * 0.5));
    setFont(ui, small, color, 0);
    ui.drawText(c.rank, x + 6, y + 4, w - 12, Math.round(small * 1.25), 'left');
    ui.drawText(c.glyph, x + 6, y + 4 + Math.round(small * 1.02), w - 12, Math.round(small * 1.15), 'left');
    setFont(ui, big, color, 0);
    ui.drawText(c.glyph, x, y + Math.round(h * 0.35), w, Math.round(big * 1.1), 'center');
  }

  // =====================================================================
  //  21 点玩法自己的场景：屏幕（图片 + 台词） + 按钮 + 牌桌 UI
  // =====================================================================
  const CARD_ROWS = {
    dealer: { x: 306, y: 100, w: 330, h: 118 },
    player: { x: 306, y: 344, w: 356, h: 132 },
  };
  const DECK = { x: 602, y: 286, w: 32, h: 44 };
  const mix = (a, b, p) => a + (b - a) * p;
  const smooth = p => p * p * (3 - 2 * p);
  function handLayout(side, cards) {
    const area = CARD_ROWS[side], { cw, ch, gap, start } = cardMetrics(cards.length, area);
    return cards.map((id, i) => ({
      x: start + i * (cw + gap) + cw / 2, y: area.y + ch / 2, w: cw, h: ch,
    }));
  }
  function drawCardBack(ctx, x, y, w, h) {
    ctx.save();
    ctx.translate(x, y); ctx.scale(w / 80, h / 110);
    const g = ctx.createLinearGradient(0, 0, 80, 110);
    g.addColorStop(0, '#932944'); g.addColorStop(1, '#3b1020');
    ctx.fillStyle = g; roundRect(ctx, 0, 0, 80, 110, 6); ctx.fill();
    ctx.strokeStyle = '#e6c382'; ctx.lineWidth = 1.8;
    roundRect(ctx, 1, 1, 78, 108, 6); ctx.stroke();
    ctx.lineWidth = 1; roundRect(ctx, 6, 6, 68, 98, 4); ctx.stroke();
    ctx.save(); ctx.clip(); ctx.strokeStyle = 'rgba(240,193,118,0.32)';
    for (let k = -90; k < 180; k += 12) {
      ctx.beginPath(); ctx.moveTo(k, 0); ctx.lineTo(k - 80, 110);
      ctx.moveTo(k, 0); ctx.lineTo(k + 80, 110); ctx.stroke();
    }
    ctx.restore(); ctx.translate(40, 55); ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#641930'; ctx.fillRect(-15, -15, 30, 30); ctx.strokeRect(-15, -15, 30, 30);
    ctx.fillStyle = '#ffe1a4'; ctx.fillRect(-6, -6, 12, 12); ctx.restore();
  }
  function drawDeck(ctx) {
    for (let i = 3; i >= 0; i--) {
      const x = DECK.x - DECK.w / 2 + i * 1.6, y = DECK.y - DECK.h / 2 + i;
      if (i === 0) drawCardBack(ctx, x, y, DECK.w, DECK.h);
      else {
        ctx.fillStyle = i % 2 === 0 ? '#dec69a' : '#41222c';
        roundRect(ctx, x, y, DECK.w, DECK.h, 3); ctx.fill();
      }
    }
  }
  // 只为当前动作建立小图。逐帧移动精灵，点数、筹码和按钮只在步骤边界重绘。
  class CardMotion {
    constructor(scene, action, steps) {
      this.scene = scene; this.action = action; this.steps = steps;
      this.sprites = []; this.bitmaps = []; this.tracks = [];
    }
    clear() {
      for (const sprite of this.sprites) { this.scene.removeChild(sprite); sprite.destroy(); }
      for (const bmp of this.bitmaps) bmp.destroy();
      this.sprites = []; this.bitmaps = []; this.tracks = [];
    }
    sprite(bitmap, x, y) {
      const sprite = new Sprite(bitmap);
      sprite.anchor.set(0.5, 0.5); sprite.x = x; sprite.y = y;
      this.sprites.push(sprite); this.scene.addChild(sprite);
      return sprite;
    }
    face(card, size, back) {
      const bmp = new Bitmap(size.w + 6, size.h + 8);
      drawPlayingCard(bmp, 3, 4, size.w, size.h, card, back);
      bmp.baseTexture.update(); this.bitmaps.push(bmp);
      return bmp;
    }
    addRow(side, collecting) {
      const { from, to, kind } = this.step;
      const before = handLayout(side, from[side]), after = handLayout(side, to[side]);
      const cards = collecting ? from[side] : to[side];
      cards.forEach((id, i) => {
        const start = before[i] || DECK, end = after[i] || DECK;
        const size = collecting ? start : end;
        const down = state => side === 'dealer' && state.dealerHidden && i === state.dealer.length - 1;
        const oldBack = !before[i] || down(from), newBack = collecting || down(to);
        const initial = this.face(id, size, oldBack);
        const final = oldBack === newBack ? initial : this.face(id, size, newBack);
        const sprite = this.sprite(initial, start.x, start.y);
        this.tracks.push({ sprite, initial, final, start, end, size, side, arriving: !before[i],
          delay: kind === 'collect' ? 0.18 * (cards.length - 1 - i) / cards.length : 0 });
      });
    }
    next() {
      this.clear();
      this.step = this.steps.shift(); this.frame = 0;
      if (!this.step) return false;
      const { kind, side, to } = this.step;
      if (kind === 'swap') {
        const slots = this.step.slots;
        const center = r => ({ ...r, x: r.x + r.w / 2, y: r.y + r.h / 2 });
        for (const [i, slot] of slots.entries()) {
          const start = center(slot.rect), end = center(slots[1 - i].rect);
          const initial = this.face(slot.card, start, false);
          this.tracks.push({ sprite: this.sprite(initial, start.x, start.y), initial, final: initial,
            start, end, size: start, delay: 0, bow: i ? 1 : -1 });
        }
        return true;
      }
      if (kind === 'collect') {
        this.addRow('dealer', true); this.addRow('player', true);
      } else if (side) this.addRow(side, false);
      let title = '';
      if (kind === 'settle') {
        const { kind: result, net, result: type } = to.lastRound;
        const label = type === 'blackjack' ? '黑杰克' : result === 'win' ? '本轮胜利' : result === 'lose' ? '本轮落败' : '本轮平局';
        title = label + (net ? '   ' + (net > 0 ? '+' : '') + net + ' 筹码' : '');
      } else if (kind === 'stand') title = '你停牌';
      else if (kind === 'collect') title = '收牌';
      else if (kind === 'reveal') title = '对手翻牌';
      else if (side === 'player') title = this.action === 'double' ? '你加倍要牌' : '你要牌';
      else title = this.action === 'stand' || this.action === 'double' || to.playerStood ? '对手补牌' : '对手要牌';
      const tag = new Bitmap(218, 42); this.bitmaps.push(tag);
      const color = kind === 'settle' && to.lastRound.net < 0 ? '#ffaaa3' : '#ffe0a8';
      drawPanel(tag.context, 1, 2, 216, 38, 'rgba(23,12,26,.94)', color, 8);
      setFont(tag, 17, color, 1); tag.drawText(title, 8, 0, 202, 42, 'center');
      this.label = this.sprite(tag, 427, DECK.y);
      this.draw(0); return true;
    }
    draw(progress) {
      const kind = this.step.kind, collecting = kind === 'collect';
      const rise = 1 - (1 - Math.min(1, progress * 3.5)) ** 3;
      if (kind !== 'swap') {
        this.label.y = DECK.y + 6 * (1 - rise);
        this.label.alpha = rise * Math.min(1, (1 - progress) * 6);
        this.label.scale.set(kind === 'settle' ? 0.84 + 0.16 * rise : 1);
      }
      for (const track of this.tracks) {
        const { sprite, initial, final, start, end, size, side, arriving, delay } = track;
        const t = clamp((progress - delay) / (1 - delay), 0, 1);
        if (kind === 'swap') {
          const p = smooth(t), bow = track.bow * Math.sin(Math.PI * p);
          const dx = end.x - start.x, dy = end.y - start.y;
          // 两张顶牌上下错开，手牌与顶牌的交换则左右错开。
          sprite.x = mix(start.x, end.x, p) + (Math.abs(dy) > Math.abs(dx) ? 54 * bow : 0);
          sprite.y = mix(start.y, end.y, p) + (Math.abs(dy) <= Math.abs(dx) ? 29 * bow : 0);
          sprite.rotation = 0.095 * bow;
          sprite.scale.set(mix(start.w, end.w, p) / size.w, mix(start.h, end.h, p) / size.h);
          continue;
        }
        const moving = collecting || arriving;
        const arc = moving ? Math.sin(t * Math.PI) : 0;
        const p = collecting ? t * t : arriving ? 1 - (1 - t) ** 3 : smooth(Math.min(1, t * 1.45));
        const flip = initial === final ? 0 : smooth(clamp((t - (arriving ? 0.22 : 0.08)) / 0.69, 0, 1));
        const width = Math.max(0.018, Math.abs(Math.cos(flip * Math.PI)));
        const lift = Math.sin(flip * Math.PI);
        const bitmap = flip >= 0.5 ? final : initial;
        if (sprite.bitmap !== bitmap) sprite.bitmap = bitmap;
        sprite.x = mix(start.x, end.x, p) + arc * (side === 'player' ? 17 : -14);
        sprite.y = mix(start.y, end.y, p) - 12 * arc - 4 * lift;
        sprite.rotation = (side === 'player' ? -1 : 1) * 0.17 * arc;
        sprite.scale.set(width * mix(start.w, end.w, p) / size.w, (1 + lift * 0.065) * mix(start.h, end.h, p) / size.h);
        sprite.alpha = collecting ? Math.min(1, (1 - t) * 5) : 1;
      }
    }
  }

  class Scene_Blackjack extends Scene_Base {
    prepare(payload) { this._incoming = payload; }
    create() {
      super.create();
      this._host = (this._incoming && this._incoming.host) || (typeof window !== 'undefined' ? window.RpgStudioMiniGames : null);
      this._scheme = this._incoming.scheme;
      if (this._scheme.dark) {
        const element = document.createElement('div');
        element.style.cssText = 'position:fixed;inset:0;z-index:12';
        document.body.appendChild(element);
        const sources = new Map();
        const sourceOf = bitmap => bitmap._image?.src && !bitmap._image.src.startsWith('blob:') ? bitmap._image.src : bitmap.canvas.toDataURL();
        const image = name => {
          if (!sources.has(name)) {
            const bitmap = ImageManager.loadPicture(name);
            if (bitmap.isReady()) sources.set(name, sourceOf(bitmap));
            else {
              sources.set(name, 'data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=');
              bitmap.addLoadListener(() => {
                const url = sourceOf(bitmap);
                sources.set(name, url);
                for (const node of element.shadowRoot.querySelectorAll('img')) {
                  if (node.dataset.asset === name) node.src = url;
                }
              });
            }
          }
          return sources.get(name);
        };
        this._hidden = hidden21.mount(element, this._scheme, { image, exit: state => { this._state = state; this._exit(); } });
        return;
      }
      this._state = initialState(this._scheme);
      this._frames = 0; this._hover = ''; this._toast = ''; this._toastFrames = 0; this._exitLock = 0; this._holdFrames = 0;
      this._buff = null; this._buffRects = {};
      this._screenId = ''; this._lines = []; this._lineIndex = 0; this._lineLock = 0;
      this._rects = { buttons: [], portrait: null };
      this._back = new Bitmap(W(), H()); this._backSprite = new Sprite(this._back); this.addChild(this._backSprite);
      this._imageSprite = new Sprite(); this.addChild(this._imageSprite);
      this._pending = []; this._waiting = 0;
      this._portrait = new Sprite(); this.addChild(this._portrait);
      this._portrait.anchor.set(0.5, 1);
      this._regionIcons = new Sprite(); this.addChild(this._regionIcons);
      this._layerOverrides = {};
      this._pictures = new Sprite(); this.addChild(this._pictures);
      this._ui = new Bitmap(W(), H()); this._uiSprite = new Sprite(this._ui); this.addChild(this._uiSprite);
      const ctx = this._back.context; drawBackdrop(ctx, W(), H());
      this._actionSteps = dealRound(this._state, this._scheme);
      this._continueAction('opening');
    }
    _applyLayers() {
      const names = tableLayers(this._scheme, this._screen, this._layerOverrides);
      for (const [key, sprite] of [['background', this._imageSprite], ['portrait', this._portrait]]) {
        if (sprite._tableName === names[key]) continue;
        sprite._tableName = names[key];
        sprite.bitmap = names[key] ? ImageManager.loadPicture(names[key]) : null;
      }
      this._fitImage();
    }
    _fitImage() {
      const bg = this._imageSprite.bitmap;
      if (bg?.isReady()) this._imageSprite.scale.set(W() / bg.width, H() / bg.height);
      const sprite = this._portrait, bmp = sprite.bitmap;
      if (bmp?.isReady()) {
        const area = this._scheme.weak.click;
        sprite.x = W() * area.x / 100;
        sprite.y = H() * (area.y + area.h / 2) / 100;
        sprite.scale.set(Math.min(W() * area.w / 100 / bmp.width, H() * area.h / 100 / bmp.height));
      }
    }
    _portraitBounds() {
      const s = this._portrait;
      if (!s.visible || !s.bitmap?.isReady()) return null;
      const w = s.bitmap.width * s.scale.x, h = s.bitmap.height * s.scale.y;
      return { x: s.x - w / 2, y: s.y - h, w, h };
    }
    // 图标只提示当前可点击的位置。复用精灵，图片异步载入后再按原比例居中显示。
    _fitRegionIcons() {
      const layer = this._regionIcons;
      layer.visible = false;
      if (!this._iconRegions?.length || this._lines.length || this._waiting || this._motion || this._buff) return;
      const bounds = this._portraitBounds();
      if (!bounds) return;
      layer.visible = true;
      while (layer.children.length < this._iconRegions.length) {
        const sprite = new Sprite();
        sprite.anchor.set(0.5, 0.5);
        layer.addChild(sprite);
      }
      for (let i = 0; i < layer.children.length; i++) {
        const sprite = layer.children[i], b = this._iconRegions[i];
        sprite.visible = false;
        if (!b) continue;
        if (sprite._tableName !== b.icon) {
          sprite._tableName = b.icon;
          sprite.bitmap = ImageManager.loadPicture(b.icon);
        }
        if (!sprite.bitmap.isReady()) continue;
        const { cx, cy, w, h } = regionBox(b, bounds);
        sprite.x = cx; sprite.y = cy;
        sprite.scale.set(Math.min(w / sprite.bitmap.width, h / sprite.bitmap.height) * b.iconSize / 100);
        sprite.visible = true;
      }
    }
    // 汗珠锚点按原始立绘百分比定位，随图缩放，切换画面时仍贴在人物上。
    _fitSweat() {
      const bmp = this._portrait.bitmap, point = this._sweatPoint;
      if (!this._sweat && !point) return;
      if (!this._sweat) {
        const drops = this._sweat = new PIXI.Graphics();
        for (const [x, y, s] of [[0, 0, 1], [14, -6, 0.65]]) {
          drops.lineStyle(1.6, 0x355773, 0.95);
          drops.beginFill(0x91dcff, 0.94).moveTo(x, y)
            .bezierCurveTo(x - 3*s, y + 8*s, x - 11*s, y + 15*s, x, y + 18*s)
            .bezierCurveTo(x + 11*s, y + 15*s, x + 3*s, y + 8*s, x, y).endFill();
          drops.lineStyle(0).beginFill(0xffffff).drawCircle(x - 2*s, y + 12*s, 2*s).endFill();
        }
        this._portrait.addChild(drops);
      }
      this._sweat.visible = !!point && !!bmp?.isReady();
      if (!this._sweat.visible) return;
      this._sweat.scale.set(bmp.height / 510);
      this._sweat.x = bmp.width * (point.x / 100 - 0.5);
      this._sweat.y = bmp.height * (point.y / 100 - 1) + Math.sin(this._frames / 15) * bmp.height * 0.004;
    }
    // 每段只为新拿到的牌播放动画。「停牌」「下一轮」的过渡只在第一段执行一次。
    _continueAction(action = 'resume') {
      const step = this._actionSteps.next();
      if (!step.done) { this._present(action, '', 0); return; }
      this._actionSteps = null;
      const res = step.value;
      if (!res) { this._present(action, this._state.lastTurnLog.trim(), 480); return; }
      if (!res.ok) { this._say(res.error, 150); return; }
      if (res.exit) { this._exit(); return; }
      this._present(action, res.message, 240);
    }
    // 先展示手牌，再切换结果画面并执行积累的事件。旧牌局和关闭动画的方案仍走同一个结算入口。
    _present(action, message, frames = 320) {
      const after = tableSnapshot(this._state);
      const steps = cardSequence(this._presented, after, action, this._scheme.rules.dealSpeed);
      this._presented = after;
      this._toast = message || ''; this._toastFrames = frames;
      if (!steps.length) { this._syncScreen(action === 'opening'); return; }
      this._hover = '';
      this._motion = new CardMotion(this, action, steps);
      this._advanceMotion();
    }
    _advanceMotion() {
      const motion = this._motion;
      if (motion.next()) {
        if (!this._screen || (motion.action === 'next' && motion.step.kind !== 'collect')) {
          this._screen = currentScreen(this._state, this._scheme);
          if (this._screen) this._applyLayers();
        }
        this._paint(motion.step.from);
      } else {
        this._motion = null;
        if (motion.action === 'swap') this._paint();
        else this._syncScreen(motion.action === 'opening');
      }
    }
    terminate() {
      this._hidden?.destroy();
      this._motion?.clear(); this._motion = null;
      super.terminate();
    }
    _syncScreen(force = false) {
      for (const key of this._state.cues.splice(0)) this._pending.push(...this._scheme.scripts[key].list);
      const scr = currentScreen(this._state, this._scheme);
      if (!scr) { this._screen = null; this._resumeScript(); return; }
      if (force || scr.id !== this._screenId) {
        this._screenId = scr.id; this._screen = scr;
        this._applyLayers();
        if (scr.enter?.list?.length) this._pending.push(...scr.enter.list);
        else if (scr.lines?.length) this._pending.push({ code: 401, lines: scr.lines });
        this._lineIndex = 0; this._lineLock = 8;
        this._hover = '';
      } else this._screen = scr;
      this._resumeScript();
    }
    _say(text, frames = 160) { this._toast = String(text || ''); this._toastFrames = frames; this._paint(); }
    // 只处理工具编译过的白名单。图片留在本场景，地图的 $gameScreen 和事件解释器不受影响。
    _resumeScript() {
      while (this._pending.length && !this._lines.length && !this._waiting) {
        const cmd = this._pending.shift(), p = cmd.parameters || [];
        if (cmd.code === 'layer') {
          if (cmd.key === 'background' || cmd.key === 'portrait') {
            this._layerOverrides[cmd.key] = cmd.name;
            this._applyLayers();
          }
        } else if (cmd.code === 'sweat') {
          this._sweatPoint = cmd.point;
          this._fitSweat();
        } else if (cmd.code === 'skill') {
          const msg = eventSkill(this._state, this._scheme, cmd, $dataSystem[KEY].library);
          this._toast = (this._toastFrames > 0 ? this._toast : '') + msg; this._toastFrames = 320;
          if (cmd.mode === 'cast' && cmd.hook !== 'playerSkill') {
            this._pending.unshift(...(this._scheme.scripts.playerSkill?.list || []));
          }
        } else if (cmd.code === 111) {
          const branch = matchesGroup(cmd.groups, this._state, this._scheme) ? cmd.yes : cmd.no;
          this._pending.unshift(...branch);
        } else if (cmd.code === 121 || (cmd.code === 122 && p[3] === 0)) {
          this._interpreter ||= new Game_Interpreter();
          if (cmd.code === 121) this._interpreter.command121(p);
          else this._interpreter.command122(p);
        } else if (cmd.code === 231) {
          const sprite = new Sprite(ImageManager.loadPicture(p[1]));
          sprite._pictureName = p[1]; this._pictures.addChild(sprite);
        } else if (cmd.code === 235) {
          const sprites = this._pictures.children.slice();
          const remove = cmd.order ? [sprites[cmd.order - 1]]
            : cmd.name ? [sprites.reverse().find(s => s._pictureName === cmd.name)] : sprites;
          for (const sprite of remove) if (sprite) {
            this._pictures.removeChild(sprite);
            sprite.destroy();
          }
        } else if (cmd.code === 230) {
          this._waiting = p[0];
        } else if (cmd.code === 401) {
          setFont(this._ui, 18, '#f8eddc', 3);
          this._lines = (cmd.lines || [cmd.text]).flatMap(text => {
            const rows = wrapText(this._ui, text, Math.min(W() - 32, 700) - 48, 200);
            const pages = [];
            for (let i = 0; i < rows.length; i += 3) pages.push(rows.slice(i, i + 3).join('\n'));
            return pages;
          });
          this._lineIndex = 0; this._lineLock = 6;
          if (cmd.voice) AudioManager.playSe({ name: cmd.voice, volume: 90, pitch: 100, pan: 0 });
        }
      }
      if (this._actionSteps && !this._waiting && !this._lines.length) this._continueAction();
      else this._paint();
    }
    _doButton(btn) {
      if (this._motion || this._actionSteps || !btn || !btn.bind) return;
      if (btn.style === 'portrait' && !useRegion(btn, this._state, this._scheme)) return;
      if (btn.bind.type === 'buff') { this._openBuff(); return; }
      if (btn.bind.type === 'rule') {
        this._actionSteps = actionSteps(this._state, this._scheme, btn.bind.action);
        this._continueAction(btn.bind.action);
        return;
      }
      if (btn.bind.type === 'break') {
        const source = this._screen.buttons.find(b => b.id === btn.id);
        const result = breakByButton(this._state, this._scheme, source);
        if (!result.ok) { this._say(result.error); return; }
        this._present('break', result.message);
        return;
      }
      if (btn.bind.type === 'weak') {
        const res = interfere(this._state, this._scheme, btn.bind.item);
        if (!res.ok) { this._say(res.error, 150); return; }
        this._present('weak', res.message);
        return;
      }
      this._pending.push(...(btn.bind.list || []));
      this._resumeScript();
    }
    _openBuff() {
      const st = this._state, b = st.roundBuff;
      if (!b || !canUseRoundBuff(st)) return;
      this._buff = { cards: topCardsOf(st, b.count), selTop: -1, selHand: -1 };
      this._hover = ''; this._paint();
    }
    _swapCards(first, second) {
      const st = this._state, ov = this._buff;
      const slots = [first, second].map(([row, i]) => ({
        row, i, rect: this._buffRects[row][i], card: row === 'hands' ? st.player[i] : ov.cards[i],
      }));
      const res = first[0] === 'hands'
        ? swapHandWithTop(st, first[1], second[1])
        : reorderPlayerTop(st, ov.cards.map((id, i) => i === first[1] ? slots[1].card : i === second[1] ? slots[0].card : id));
      if (!res.ok) { this._say(res.error, 140); return; }
      ov.cards = topCardsOf(st, st.roundBuff.count);
      ov.selTop = -1; ov.selHand = -1;
      const frames = cardFrames(17, this._scheme.rules.dealSpeed);
      const before = this._presented;
      this._presented = tableSnapshot(st);
      if (!frames) { this._paint(); return; }
      this._motion = new CardMotion(this, 'swap', [{ kind: 'swap', frames, slots, from: before }]);
      this._advanceMotion();
    }
    _updateBuff(tx, ty) {
      const st = this._state, b = st.roundBuff, ov = this._buff;
      if (!b || !ov) { this._buff = null; return; }
      if (!TouchInput.isTriggered()) return;
      const r = this._buffRects || {};
      if (r.confirm && inRect(r.confirm, tx, ty)) {
        st.roundBuff = null; this._buff = null;
        this._say('牌堆顶操作完成，消耗了本轮 Buff。', 180); return;
      }
      if (r.close && inRect(r.close, tx, ty)) { this._buff = null; this._paint(); return; }
      const topHit = (r.cards || []).findIndex(x => inRect(x, tx, ty));
      if (topHit >= 0) {
        if (b.swap && ov.selHand >= 0) {
          return this._swapCards(['hands', ov.selHand], ['cards', topHit]);
        }
        if (b.reorder) {
          if (ov.selTop >= 0 && ov.selTop !== topHit && ov.selTop < ov.cards.length) {
            return this._swapCards(['cards', ov.selTop], ['cards', topHit]);
          } else ov.selTop = ov.selTop === topHit ? -1 : topHit;
          this._paint(); return;
        }
        return;
      }
      const handHit = (r.hands || []).findIndex(x => inRect(x, tx, ty));
      if (handHit >= 0 && b.swap) { ov.selHand = ov.selHand === handHit ? -1 : handHit; ov.selTop = -1; this._paint(); return; }
    }
    _drawBuffOverlay(ui) {
      const w = W(), h = H(), st = this._state, b = st.roundBuff, ov = this._buff;
      if (!b || !ov) return;
      const ctx = ui.context, x = 130, y = 58, ww = w - 260, hh = 500;
      ctx.save(); ctx.fillStyle = 'rgba(4,2,8,0.74)'; ctx.fillRect(0, 0, w, h); ctx.restore();
      drawPanel(ctx, x, y, ww, hh, 'rgba(16,9,23,0.985)', 'rgba(237,194,120,0.82)', 14);
      setFont(ui, 22, '#ffe6ac'); ui.drawText('牌 堆 顶 操 作', x + 28, y + 16, ww - 200, 30, 'left');
      setFont(ui, 12, '#c9b8d9'); ui.drawText('击破 Buff · 下一轮可用 ' + ov.cards.length + ' 张', x + ww - 250, y + 22, 222, 20, 'right');
      let desc;
      if (b.reorder && b.swap) desc = '点第一张顶牌、再点第二张顶牌 = 交换位置；点一张手牌、再点一张顶牌 = 用手牌替换它。';
      else if (b.reorder) desc = '点第一张顶牌、再点第二张顶牌 = 交换它们的位置。';
      else if (b.swap) desc = '先点一张手牌，再点一张顶牌 = 用这张手牌替换它。';
      else desc = '查看牌堆顶的牌；它们就是你接下来会抽到的牌。';
      setFont(ui, 13, '#e6cfae'); drawWrapped(ui, desc, x + 28, y + 48, ww - 56, 19, 2);
      const n = ov.cards.length, cw = n > 3 ? 84 : 92, ch = n > 3 ? 104 : 112, gap = 16, total = n * cw + (n - 1) * gap;
      const sx = Math.round((w - total) / 2), ty = y + 92;
      this._buffRects = { cards: [], hands: [], confirm: { x: Math.round(w / 2 + 16), y: y + hh - 66, w: 210, h: 40 }, close: { x: Math.round(w / 2 - 226), y: y + hh - 66, w: 210, h: 40 } };
      for (let i = 0; i < n; i++) {
        const cx = sx + i * (cw + gap);
        setFont(ui, 11, '#d6c5ec'); ui.drawText('牌堆顶 ' + (i + 1), cx, ty - 18, cw, 16, 'center');
        if (!this._motion?.step.slots?.some(slot => slot.row === 'cards' && slot.i === i)) {
          drawPlayingCard(ui, cx, ty, cw, ch, ov.cards[i]);
        }
        if (ov.selTop === i) { ctx.save(); ctx.strokeStyle = '#fff0ad'; ctx.lineWidth = 4; roundRect(ctx, cx - 2, ty - 2, cw + 4, ch + 4, 9); ctx.stroke(); ctx.restore(); }
        this._buffRects.cards.push({ x: cx, y: ty, w: cw, h: ch });
      }
      const hy = ty + ch + 30;
      if (b.swap) {
        const hand = st.player || [];
        setFont(ui, 12, '#cdb7f0'); ui.drawText('你的手牌（点一张手牌，再点顶牌替换）', x + 28, hy, ww - 56, 18, 'left');
        if (!hand.length) {
          setFont(ui, 13, '#ffe0a0'); ui.drawText('现在还没有手牌：可以先返回牌局抽一张，再回来换牌（Buff 会保留）。', x + 28, hy + 24, ww - 56, 22, 'left');
        } else {
          const hcw = hand.length > 6 ? 48 : 62, hch = hand.length > 6 ? 66 : 86, hgap = 10;
          hand.forEach((id, i) => {
            const hx = x + 28 + i * (hcw + hgap), hyy = hy + 24;
            if (!this._motion?.step.slots?.some(slot => slot.row === 'hands' && slot.i === i)) {
              drawPlayingCard(ui, hx, hyy, hcw, hch, id);
            }
            if (ov.selHand === i) { ctx.save(); ctx.strokeStyle = '#fff0ad'; ctx.lineWidth = 3.5; roundRect(ctx, hx - 2, hyy - 2, hcw + 4, hch + 4, 8); ctx.stroke(); ctx.restore(); }
            this._buffRects.hands.push({ x: hx, y: hyy, w: hcw, h: hch });
          });
        }
      } else {
        setFont(ui, 12, '#9f94b5'); ui.drawText('这个 Buff 不包含“手牌替换”；只可查看' + (b.reorder ? '与调整牌序' : '。'), x + 28, hy, ww - 56, 18, 'left');
      }
      setFont(ui, 11, '#9f94b5'); ui.drawText('白色高亮：当前选中的顶牌 / 手牌。完成后消耗本轮 Buff；先返回则保留。', x + 28, y + hh - 92, ww - 56, 18, 'left');
      const cr = this._buffRects.confirm, sr = this._buffRects.close;
      drawPanel(ctx, sr.x, sr.y, sr.w, sr.h, 'rgba(55,37,65,0.92)', 'rgba(210,188,225,0.55)', 8);
      setFont(ui, 13, '#eadcf2', 3); ui.drawText('先返回（Buff 保留）', sr.x + 6, sr.y + 9, sr.w - 12, 22, 'center');
      drawPanel(ctx, cr.x, cr.y, cr.w, cr.h, 'rgba(120,77,24,0.95)', 'rgba(255,220,154,0.8)', 8);
      setFont(ui, 13, '#fff1d2', 3); ui.drawText('完成并消耗 Buff', cr.x + 6, cr.y + 9, cr.w - 12, 22, 'center');
    }
    _exit() {
      if (SceneManager.isSceneChanging()) return;
      // 结果记录、结束监听和关闭场景由宿主统一负责；事件解释器在场景关闭后继续。
      if (this._host && typeof this._host.finish === 'function') { this._host.finish(GAME_ID, this._scheme, this._state); return; }
      SceneManager.pop();
    }
    _drawTop(ui, st) {
      const w = W(), r = this._scheme.rules, s = this._scheme;
      setFont(ui, 21, '#f8eedf'); ui.drawText(s.title || '小游戏 · 21点', 26, 12, 320, 28, 'left');
      setFont(ui, 13, '#d5ad76'); ui.drawText('小 游 戏 · 2 1 点   /   ' + s.opponent + '　·　轮流抽牌', 27, 43, 340, 20, 'left');
      const roundNo = currentRound(st, this._scheme);
      setFont(ui, 17, '#f4e8d4'); ui.drawText('第 ' + roundNo + ' / ' + r.rounds + ' 轮', w - 230, 12, 200, 24, 'right');
      const result = { won: '本局获胜', lost: '本局落败', draw: '本局平局', aborted: '中途离开' }[st.status];
      const limit = !r.targetChips && !r.maxLosses && r.roundsResult === 'score' ? '胜局多的一方获胜，胜局相同则平局'
        : '目标筹码 ' + (r.targetChips > 0 ? '≥ ' + r.targetChips : '无') + '　·　最多负局 ' + (r.maxLosses > 0 ? r.maxLosses : '无');
      setFont(ui, result ? 15 : 12, result ? '#ffe4af' : '#bea987');
      ui.drawText(result || limit, w - 340, 38, 310, 20, 'right');
    }
    _drawSide(ui, st) {
      const r = this._scheme.rules;
      drawPanel(ui.context, 24, 76, 268, 126, 'rgba(10,7,16,0.82)', 'rgba(218,165,121,0.38)', 9);
      setFont(ui, 12, '#d1b489'); ui.drawText('你 的 筹 码', 38, 84, 180, 18, 'left');
      setFont(ui, 34, '#ffe7b1'); ui.drawText(String(st.chips), 38, 101, 128, 42, 'left');
      setFont(ui, 13, '#a99dbb'); ui.drawText('起始 ' + r.startChips + '　底注 ' + r.bet, 132, 120, 156, 20, 'left');
      const ruleLine = '胜 ' + st.wins + '　负 ' + st.losses + '　平 ' + st.pushes;
      setFont(ui, 13, '#e8d7c0'); ui.drawText(ruleLine, 38, 148, 238, 20, 'left');
      drawPanel(ui.context, 38, 174, 238, 1.5, 'rgba(206,167,112,0.28)', 'rgba(0,0,0,0)');
      setFont(ui, 12, '#ac9fb6'); ui.drawText('已玩 ' + st.roundsPlayed + ' / ' + r.rounds + ' 轮', 38, 180, 120, 18, 'left');
      setFont(ui, 12, '#ac9fb6'); ui.drawText(r.allowDouble ? '可加倍' : '不可加倍', 160, 180, 112, 18, 'right');

      // 规则摘要
      drawPanel(ui.context, 24, 214, 268, 92, 'rgba(16,9,19,0.8)', 'rgba(218,165,121,0.25)', 9);
      setFont(ui, 12, '#d1b489'); ui.drawText('本 局 规 则', 38, 222, 180, 18, 'left');
      const lines = [];
      if (r.targetChips > 0) lines.push('筹码达到 ' + r.targetChips + ' 获胜');
      if (r.maxLosses > 0) lines.push('负局达到 ' + r.maxLosses + ' 失败');
      lines.push('筹码不足底注 ' + r.bet + ' 失败');
      lines.push('打满 ' + r.rounds + ' 轮' + (r.roundsResult === 'score' ? '后比较胜局数' : '按「' + (ROUND_RESULTS.find(x => x.value === r.roundsResult) || { label: r.roundsResult }).label + '」'));
      setFont(ui, 12, '#d9c6b0'); drawWrapped(ui, lines.join('\n'), 38, 244, 238, 17, 4);

      // 可选：对手信心 / 弱点击破（有干扰项时才显示）。
      const weak = this._scheme.weak;
      if (weak && Array.isArray(weak.items) && weak.items.length) {
        drawPanel(ui.context, 24, 314, 268, 84, 'rgba(16,9,19,0.84)', 'rgba(162,134,224,0.4)', 9);
        setFont(ui, 12, '#cdb7f0'); ui.drawText('对 手 信 心', 38, 322, 160, 18, 'left');
        setFont(ui, 13, st.weakBroken ? '#ffe5a8' : st.weakExposed ? '#ffe5a8' : '#dfd3f3'); ui.drawText(st.weakBroken ? '已 击 破' : st.weakExposed ? '弱 点 暴 露' : (st.confidence + ' / ' + weak.confidenceMax), 172, 322, 104, 18, 'right');
        const max = Math.max(1, weak.confidenceMax), cur = Math.max(0, Math.min(max, Number(st.confidence) || 0));
        const ctx = ui.context; ctx.save();
        ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(38, 348, 238, 10);
        ctx.fillStyle = st.weakBroken ? '#d4aa51' : '#9a80df'; ctx.fillRect(39, 349, Math.round(236 * cur / max), 8); ctx.restore();
        const clickItem = weak.click && weak.click.item ? weak.items.find(it => it.id === weak.click.item) : null;
        const clickHint = clickItem ? '点击对手立绘·' + clickItem.label + '（信心 -' + clickItem.damage + '）；归零击破' : '点击干扰按钮，降低对手信心；归零即击破';
        setFont(ui, 11, '#a99ec6'); ui.drawText(st.weakBroken ? (stateDebuffText(st) || '弱点已击破') : this._breakReady ? '点击弱点按钮完成击破' : st.weakExposed ? (this._hasBreakButton ? '弱点暴露，等待击破条件' : '弱点暴露！' + weakTriggerPrompt(weak)) : clickHint, 38, 364, 238, 16, 'left');
        const resultText = weak.breakResult === 'win' || weak.breakResult === 'lose'
          ? ((weak.breakResult === 'win' ? '本轮必赢' : '本轮必输') + (weak.after === 'continue' ? '（结束本轮次）' : '（结束整局）'))
          : weak.breakResult === 'effects' ? ('执行 ' + (weak.breakEffects || []).length + ' 条 Buff / Debuff 效果') : this._scheme.scripts.broken?.list?.length ? '执行弱点击破事件' : '按牌局正常输赢';
        setFont(ui, 11, '#8e84a8'); ui.drawText('击破后：' + resultText, 38, 379, 238, 14, 'left');
      }
      // 每轮抽牌条件摘要（含 debuff 生效时的削弱）。
      const pText = (st.sideRuleText && st.sideRuleText.player) || describeCardConds(roundRuleFor(this._scheme, Math.min(r.rounds, st.roundsPlayed + 1)).player);
      const eText = (st.sideRuleText && st.sideRuleText.enemy) || describeCardConds(roundRuleFor(this._scheme, Math.min(r.rounds, st.roundsPlayed + 1)).enemy);
      if (pText !== '不限' || eText !== '不限' || st.debuffActive) {
        drawPanel(ui.context, 24, 406, 268, 94, 'rgba(16,9,19,0.84)', 'rgba(205,172,255,0.35)', 9);
        setFont(ui, 12, '#cdb7f0'); ui.drawText('本 轮 牌 面 条 件', 38, 414, 180, 18, 'left');
        setFont(ui, 11, '#dfd3f3'); drawWrapped(ui, '你：' + pText, 38, 434, 238, 15, 2);
        drawWrapped(ui, '对手：' + eText + (st.debuffActive ? '（debuff 剩 ' + st.debuffActive.rounds + ' 轮）' : ''), 38, 466, 238, 15, 2);
      }
    }
    _drawCardRows(ui, st) {
      const s = this._scheme, alt = s.rules.turnMode === 'alternate';
      const step = this._motion?.step;
      if (s.rules.dealSpeed !== 'off') drawDeck(ui.context);
      for (const side of ['dealer', 'player']) {
        if (step?.kind === 'collect' || step?.side === side) continue;
        handLayout(side, st[side]).forEach(({ x, y, w, h }, i) => {
          const down = side === 'dealer' && st.dealerHidden && i === st.dealer.length - 1;
          drawPlayingCard(ui, x - w / 2, y - h / 2, w, h, st[side][i], down);
        });
      }
      setFont(ui, 13, '#e1b778'); ui.drawText('对手　' + s.opponent + (st.enemyStood ? '（已停牌）' : ''), 310, 77, 300, 20, 'left');
      const dtxt = !st.dealer.length ? '对手尚未抽牌' : st.dealerHidden ? '明牌 ' + handValue(st.dealer.slice(0, -1)).total + ' 点' : '对手 ' + (handValue(st.dealer).total > 21 ? '爆牌 ' : '') + handValue(st.dealer).total + ' 点';
      setFont(ui, 14, '#e9dcc8'); ui.drawText(dtxt, 310, 224, 320, 22, 'left');
      if (!st.dealer.length) { setFont(ui, 11, '#a99dbb'); ui.drawText(alt ? '（等待行动；轮流行动模式下对手后手再抽）' : '（你抽牌后，对手也会抽 1 张）', 310, 246, 320, 16, 'left'); }
      else if (st.dealerHidden) { setFont(ui, 11, '#a99dbb'); ui.drawText('（暗牌未翻开）', 310, 246, 320, 16, 'left'); }

      setFont(ui, 13, '#e9dcc8'); ui.drawText('你', 310, 320, 200, 20, 'left');
      const pv = handValue(st.player), pTxt = !st.player.length ? '0 点 · 尚未抽牌' : (pv.total > 21 ? '爆牌 ' : '') + pv.total + ' 点' + (pv.soft ? '（软）' : '');
      setFont(ui, 14, pv.total > 21 ? '#ff9b9f' : '#f6e9d3'); ui.drawText(pTxt, 310, 479, 320, 22, 'left');
      if (!st.player.length && !step) { setFont(ui, 13, '#c9b8d9'); ui.drawText(alt ? '轮到你：先点「要牌」抽第 1 张（有牌后才能停牌）' : '点「要牌」抽第 1 张：你 1 张 → 对手 1 张', 310, 362, 350, 22, 'left'); }
    }
    _drawToast(ui) {
      if (!this._toast) return;
      const w = W(), h = H();
      setFont(ui, 13, '#ffefd0');
      const tw = 660, long = ui.measureTextWidth(this._toast) + 32 > tw, th = long ? 48 : 27;
      const x = Math.round((w - tw) / 2), y = h - th - 82;
      drawPanel(ui.context, x, y, tw, th, 'rgba(18,10,25,0.94)', 'rgba(237,194,120,0.45)', 5);
      if (long) drawWrapped(ui, this._toast, x + 16, y + 4, tw - 32, 19, 2);
      else ui.drawText(this._toast, x + 16, y + 3, tw - 32, 22, 'center');
    }
    _drawPortraitCue(ui, st) {
      const s = this._scheme;
      if (this._hasBreakButton && (st.weakExposed || this._breakReady)) return;
      const r = portraitRect(s, W(), H(), st.weakExposed); this._rects.portrait = r;
      const exposed = st.weakExposed && st.status === 'playing' && st.stage === 'player';
      const inter = portraitInterferenceAvailable(st, s);
      if (!r || !(exposed || inter)) return;
      const weak = s.weak, item = (weak.items || []).find(it => it.id === weak.click.item) || { label: '干扰' };
      const ctx = ui.context, hot = this._hover === '__portrait';
      ctx.save(); ctx.strokeStyle = exposed ? (hot ? 'rgba(255,226,154,0.95)' : 'rgba(255,208,123,0.68)') : hot ? 'rgba(249,226,255,0.9)' : 'rgba(205,172,255,0.36)'; ctx.lineWidth = hot ? 2 : 1.4;
      ctx.setLineDash([6, 5]); roundRect(ctx, r.x, r.y, r.w, r.h, 10); ctx.stroke(); ctx.restore();
      if (exposed) {
        const label = '弱点暴露 · ' + weakTriggerPrompt(weak) + (weak.breakTrigger === 'clickX' ? '（' + st.weakBreakClicks + ' / ' + weak.clicks + '）' : '');
        setFont(ui, 12, '#ffe6a8', 3); ui.drawText(label, r.x + 10, r.y + 7, r.w - 20, 18, 'left');
        const cx = Math.round(r.x + r.w * 0.5), cy = Math.round(r.y + r.h * 0.36), rad = 27 + (this._frames % 30 < 15 ? 1 : 0);
        ctx.save(); ctx.fillStyle = 'rgba(67,12,20,0.9)'; ctx.beginPath(); ctx.arc(cx, cy, rad, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#ffe1a8'; ctx.lineWidth = 2.4; ctx.stroke(); ctx.restore();
        setFont(ui, 30, '#fff0c8', 3); ui.drawText('X', cx - rad, cy - 21, rad * 2, 38, 'center');
      } else {
        setFont(ui, 11, '#eadcff', 3); ui.drawText('点击立绘 · ' + item.label, r.x + 10, r.y + 7, Math.min(260, r.w - 20), 17, 'left');
      }
    }
    _drawScreenButtons(ui, st) {
      const w = W(), h = H();
      const rawButtons = this._visibleButtons.filter(b => b.style !== 'portrait');
      const fallback = (id, label, action) => ({ id, label, x: 50, y: 91, w: 16, h: 7, style: 'button', bind: { type: 'rule', action } });
      if (st.status === 'playing' && st.stage === 'roundOver' && !rawButtons.some(x => x.bind && x.bind.type === 'rule' && x.bind.action === 'next')) rawButtons.push(fallback('__auto_next', '下一轮', 'next'));
      if (st.status !== 'playing' && !rawButtons.some(x => x.bind && x.bind.type === 'rule' && x.bind.action === 'leave')) rawButtons.push(fallback('__auto_leave', '离开牌局', 'leave'));
      // 击破效果给的 Buff：下一轮的自动技能按钮（点开牌堆顶操作浮层）。
      if (canUseRoundBuff(st)) rawButtons.push({ id: '__buff', label: buffLabel(st.roundBuff) + ' ' + st.roundBuff.count, x: 15, y: 91, w: 14, h: 7, style: 'button', bind: { type: 'buff' } });
      const rects = buttonRects({ buttons: rawButtons }, w, h);
      const ctx = ui.context;
      this._rects.buttons = [];
      rects.forEach(r => {
        const available = ['break', 'script', 'buff'].includes(r.bind.type) ? true : r.bind.type === 'weak' ? interferenceAvailable(st, this._scheme, r.bind.item) : actionAvailable(st, this._scheme, r.bind.action);
        const hover = this._hover === r.id;
        ctx.save();
        if (r.style === 'circle') {
          const radius = r.w / 2, cx = r.x + radius, cy = r.y + radius;
          const active = hover && available;
          ctx.globalAlpha = available ? 1 : 0.42;
          ctx.beginPath(); ctx.arc(cx, cy, Math.max(1, radius - 1.5), 0, Math.PI * 2);
          ctx.fillStyle = active ? '#bc3441' : 'rgba(113, 17, 39, .92)';
          ctx.shadowColor = active ? '#ffd481' : '#3d0412'; ctx.shadowBlur = active ? 12 : 5;
          ctx.fill(); ctx.shadowBlur = 0;
          ctx.lineWidth = active ? 3 : 2; ctx.strokeStyle = active ? '#fff9dc' : '#ffdb91'; ctx.stroke();
          if (radius > 15) {
            ctx.beginPath(); ctx.arc(cx, cy, radius - 5, 0, Math.PI * 2);
            ctx.strokeStyle = 'rgba(255,226,172,.5)'; ctx.lineWidth = 1; ctx.stroke();
          }
          ctx.restore();
          setFont(ui, Math.max(9, Math.min(32, Math.floor(r.h * 0.49))), available ? '#fff6dd' : '#b09598', 2);
          ui.drawText(r.label, r.x + r.w * 0.15, r.y, r.w * 0.7, r.h, 'center');
        } else if (r.style === 'hotspot') {
          ctx.globalAlpha = available ? 1 : 0.42;
          if (hover && available) { ctx.fillStyle = 'rgba(255,221,160,0.12)'; roundRect(ctx, r.x, r.y, r.w, r.h, 8); ctx.fill(); }
          ctx.strokeStyle = hover && available ? '#ffe9b6' : 'rgba(255,220,164,0.62)'; ctx.lineWidth = 1.6; ctx.setLineDash([5, 4]); roundRect(ctx, r.x, r.y, r.w, r.h, 8); ctx.stroke(); ctx.restore();
          setFont(ui, Math.max(12, Math.min(16, Math.floor(r.h * 0.46))), available ? '#ffe9bc' : '#958b99', 3);
          ui.drawText(r.label, r.x, r.y + Math.max(0, Math.round((r.h - 22) / 2)), r.w, 22, 'center');
        } else {
          ctx.globalAlpha = available ? 1 : 0.42;
          const fill = hover && available ? 'rgba(139,28,48,0.96)' : 'rgba(92,20,38,0.9)';
          drawPanel(ctx, r.x, r.y, r.w, r.h, fill, hover && available ? '#ffe9b3' : 'rgba(255,216,150,0.62)', Math.min(9, r.h / 3)); ctx.restore();
          setFont(ui, Math.max(12, Math.min(17, Math.floor(r.h * 0.42))), available ? '#fff1d8' : '#9c8e9d', 3);
          ui.drawText(r.label, r.x + 4, r.y + Math.max(0, Math.round((r.h - 24) / 2)), r.w - 8, 24, 'center');
        }
        if (available) this._rects.buttons.push({ ...r, enabled: true });
      });
    }
    _drawLines(ui) {
      const w = W(), h = H(), text = this._lines[this._lineIndex] || '';
      const ctx = ui.context;
      ctx.save(); ctx.fillStyle = 'rgba(5,3,9,0.38)'; ctx.fillRect(0, 0, w, h); ctx.restore();
      const ww = Math.min(w - 32, 700), x = Math.round((w - ww) / 2), y = h - 206, hh = 154;
      drawPanel(ctx, x, y, ww, hh, 'rgba(15,8,21,0.95)', 'rgba(237,200,135,0.7)', 12);
      setFont(ui, 12, '#d8b47a'); ui.drawText(this._lines.length > 1 ? (this._lineIndex + 1) + ' / ' + this._lines.length : this._scheme.title, x + 22, y + 12, 120, 20, 'left');
      setFont(ui, 18, '#f8eddc', 3); drawWrapped(ui, text, x + 24, y + 40, ww - 48, 27, 3);
      setFont(ui, 12, '#bda887'); ui.drawText('点击 / 按回车继续 ▼', x, y + hh - 28, ww, 20, 'center');
    }
    _paint(st = this._state) {
      const ui = this._ui, ctx = ui.context;
      ui.clear(); ui.fontFace = (typeof $gameSystem !== 'undefined' && $gameSystem.mainFontFace && $gameSystem.mainFontFace()) || DEFAULT_FONT; ui.outlineWidth = 3;
      if ((this._lines.length || this._waiting) && this._pictures.children.length) {
        this._regionIcons.visible = false;
        if (this._lines.length) this._drawLines(ui);
        return;
      }
      const buttons = this._screen?.buttons || [];
      this._visibleButtons = buttons.filter(b => buttonVisible(b, st, this._scheme));
      this._regions = this._visibleButtons.filter(b => b.style === 'portrait');
      this._iconRegions = this._regions.filter(b => b.icon);
      this._fitRegionIcons();
      this._conditional = buttons.filter(b => b.showIf);
      this._hasBreakButton = buttons.some(b => b.bind.type === 'break');
      this._breakReady = this._visibleButtons.some(b => b.bind.type === 'break');
      this._drawTop(ui, st); this._drawSide(ui, st); this._drawCardRows(ui, st);
      this._rects.buttons = []; this._rects.portrait = null;
      this._drawPortraitCue(ui, st);
      if (this._lines.length) this._drawLines(ui);
      else if (st.status !== 'playing' && (!this._screen || !this._screen.buttons || !this._screen.buttons.length)) {
        setFont(ui, 14, '#ffdca0'); ui.drawText('点击任意处 / 按回车，离开小游戏', 0, H() - 46, W(), 24, 'center');
      } else this._drawScreenButtons(ui, st);
      if (!this._motion && !this._lines.length && !this._waiting) this._drawToast(ui);
      if (this._buff) this._drawBuffOverlay(ui);
    }
    _advanceLine() {
      if (!this._lines.length) return;
      this._lineIndex++;
      if (this._lineIndex >= this._lines.length) { this._lines = []; this._lineIndex = 0; this._resumeScript(); }
      else this._paint();
    }
    update() {
      super.update();
      if (this._hidden || !this.isActive() || SceneManager.isSceneChanging()) return;
      this._frames++; this._fitImage(); this._fitSweat(); this._fitRegionIcons();
      if ([this._imageSprite, this._portrait, ...this._pictures.children].some(s => s.bitmap && !s.bitmap.isReady())) return;
      if (this._motion) {
        const m = this._motion;
        if (++m.frame >= m.step.frames) this._advanceMotion();
        else m.draw(m.frame / m.step.frames);
        return;
      }
      if (this._waiting > 0) {
        if (--this._waiting === 0) this._resumeScript();
        return;
      }
      if (!this._lines.length && this._toastFrames > 0) { this._toastFrames--; if (this._toastFrames === 0) { this._toast = ''; this._paint(); } }
      const st = this._state, tx = Math.round(TouchInput.x), ty = Math.round(TouchInput.y);
      if (this._lines.length) {
        if (this._lineLock > 0) { this._lineLock--; return; }
        if (TouchInput.isTriggered() || Input.isTriggered('ok') || Input.isTriggered('cancel')) this._advanceLine();
        return;
      }
      // 脚本、外部插件或开关改变条件时，同一帧更新绘制与点击范围。
      if (this._conditional?.some(b => this._visibleButtons.includes(b) !== buttonVisible(b, st, this._scheme))) this._paint();
      if (st.status !== 'playing' && this._rects.buttons.length === 0) {
        if (this._exitLock > 0) { this._exitLock--; return; }
        if (TouchInput.isTriggered() || Input.isTriggered('ok') || Input.isTriggered('cancel')) this._exit();
        return;
      }
      if (this._buff) { this._updateBuff(tx, ty); return; }
      // 弱点暴露后的击破手势：按 X / 长按 X（连续点击在下面的点击处理里）
      const exposedActive = !this._hasBreakButton && st.weakExposed && st.status === 'playing' && st.stage === 'player';
      const trig = this._scheme.weak.breakTrigger;
      if (exposedActive && trig === 'keyX' && Input.isPressed('cancel')) {
        const res = finishWeakBreak(st, this._scheme);
        if (!res.ok) { this._say(res.error, 150); return; }
        this._present('weak', res.message); return;
      }
      if (exposedActive && trig === 'holdX') {
        if (Input.isPressed('cancel')) {
          this._holdFrames++;
          const need = Math.max(1, Math.ceil(this._scheme.weak.holdMs / 16.67));
          if (this._holdFrames >= need) {
            this._holdFrames = 0;
            const res = finishWeakBreak(st, this._scheme);
            if (!res.ok) { this._say(res.error, 150); return; }
            this._present('weak', res.message); return;
          }
        } else this._holdFrames = 0;
      } else this._holdFrames = 0;
      // hover
      let hit = this._rects.buttons.length ? hitButton(this._rects.buttons, tx, ty) : null;
      if (!hit && this._regions?.length) hit = hitRegion(this._regions, this._portraitBounds(), tx, ty);
      const zoneHit = !hit && st.status === 'playing' && inRect(this._rects.portrait, tx, ty);
      const exposedClick = exposedActive && trig === 'clickX' && zoneHit;
      const portraitReady = !hit && st.status === 'playing' && portraitInterferenceAvailable(st, this._scheme) && zoneHit;
      const hoverId = hit ? hit.id : (exposedClick || portraitReady || (exposedActive && zoneHit)) ? '__portrait' : '';
      if (hoverId !== this._hover) { this._hover = hoverId; this._paint(); }
      if (TouchInput.isTriggered()) {
        if (hit) {
          if (hit.bind.type === 'rule' && !actionAvailable(st, this._scheme, hit.bind.action)) {
            const res = act(st, this._scheme, hit.bind.action); if (res && res.error) this._say(res.error, 140);
            return;
          }
          this._doButton(hit); return;
        }
        if (exposedClick) {
          const res = clickWeakBreak(st, this._scheme);
          if (!res.ok) { this._say(res.error, 150); return; }
          this._present('weak', res.message); return;
        }
        if (portraitReady) {
          const res = interfere(st, this._scheme, this._scheme.weak.click.item);
          if (!res.ok) { this._say(res.error, 150); return; }
          this._present('weak', res.message); return;
        }
        if (st.status !== 'playing') {
          if (this._exitLock > 0) { this._exitLock--; return; }
          this._exit();
        }
      } else if (Input.isTriggered('ok') && st.status !== 'playing') {
        if (this._exitLock > 0) { this._exitLock--; return; }
        this._exit();
      }
    }
  }

  // 只向宿主注册玩法，不自己挂 #小游戏 指令、不自己保存结果/查询。
  const host = (typeof window !== 'undefined' && window.RpgStudioMiniGames) || null;
  if (host && typeof host.registerGame === 'function') {
    host.registerGame({
      id: GAME_ID, names: GAME_NAMES, plugin: PLUGIN_NAME, key: KEY,
      displayName: '小游戏·21点', description: '纸牌 21 点：要牌、停牌、加倍、筹码与轮次。',
      actions: ACTIONS, slots: SLOTS, queries: QUERIES, params: PARAMS,
      makeScheme: raw => makeScheme(raw, { library: typeof $dataSystem !== 'undefined' && $dataSystem[KEY]?.library }),
      computeQueries, resultOf, createState, act, actionAvailable, slotForState, currentScreen, screenForSlot, imageNameOf,
      scene: Scene_Blackjack,
    });
  } else if (typeof console !== 'undefined') {
    console.warn('[rpgStudio] 小游戏·21点 需要先加载宿主插件 RpgStudio_Minigame；请在插件市场重新启用或修复小游戏·21点。');
  }
})();
