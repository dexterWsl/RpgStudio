'use strict';
// 公开源码只需规则数据。开发机上的完整工程另做素材、安装和导出一致性检查。
const fs = require('node:fs');
const path = require('node:path');
const game = require('../web/minigame-blackjack-runtime.js').hidden21;
const dir = path.resolve(__dirname, '../../../examples/card-blackjack-celes');
const local = fs.existsSync(path.join(dir, 'data', 'System.json'));
function fixture() {
  const dark = game.defaults();
  const base = dark.rivals[0];
  dark.momentum = true;
  dark.rivals = [
    ['抽牌', 'draw', 3, [1,2,2], 16, [15,40,70]],
    ['筹码', 'crown', 18, [1,1,1], 16, [95,25,5]],
    ['护甲', 'guard', 0, [2,3,3], 15, [0,0,28]],
    ['陷阱', 'trap', 3, [1,2,3], 16, [45,70,95]]
  ].map(([name,trick,chips,armor,stand,risk]) => ({
    ...base, name, chips, buy: trick === 'crown',
    phases: base.phases.map((p,i) => ({
      ...p, name, trick, armor: armor[i], stand: stand+i, risk: risk[i], portrait: 'test_'+trick
    }))
  }));
  return game.pack({name:'三阶段测试',title:'三阶段测试',background:'test_table',rules:{bet:3,startChips:8},dark});
}
const input = local ? require(path.join(dir,'女王牌局.json')) : fixture();
module.exports = { dir, local, input };
