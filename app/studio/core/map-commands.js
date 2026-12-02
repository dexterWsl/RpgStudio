'use strict';
const { need } = require('../lib/util');
const Games = require('./games');
const subject = '(主角|本事件|事件[1-9]\\d*)';
const idOf = name => name === '主角' ? -1 : name === '本事件' ? 0 : Number(name.slice(2));
const who = id => id === -1 ? '主角' : id === 0 ? '本事件' : '事件'+id;
function parse(line, project, variable) {
  const cmd = (code,...parameters) => ({ type:'gameplay', commands:[{code,indent:0,parameters}] });
  let m;
  if ((m=/^#游戏\s+(.+?)\s+(通关|不通关\s+GAME OVER)$/i.exec(line))) {
    const g=Games.gameOf(project.sys(),m[1]);
    need(!g.mapId || m[2]!=='通关','判断通关后写分支内容，用 #结束 收尾');
    return cmd(356,'RpgStudio_Games '+g.id+' '+(m[2]==='通关'?'play':'failEnd'));
  }
  if ((m=/^#游戏\s+(.+)$/.exec(line))) {
    const g=Games.gameOf(project.sys(),m[1].trim());
    return cmd(356,'RpgStudio_Games '+g.id+' '+(g.mapId&&!g.converted?'enter':'play'));
  }
  if (/^#游戏(?:\s|$)/.test(line)) throw Error('游戏写法示例 #游戏 一笔画 通关 或 #游戏 一笔画 不通关 GAME OVER');
  if (line==='#游戏结束') return cmd(353);
  if ((m=/^#倒计时\s+(停止|\d+)$/.exec(line))) {
    need(m[1]==='停止'||Number(m[1])<=5999,'倒计时最多 5999 秒'); return cmd(124,m[1]==='停止'?1:0,Number(m[1])||0);
  }
  if ((m=new RegExp('^#读取坐标\\s+'+subject+'\\s+([XY])\\s+(.+)$','i').exec(line)))
    return cmd(122,variable(m[3]),variable(m[3]),0,3,5,idOf(m[1]),m[2].toUpperCase()==='X'?0:1);
  if ((m=/^#读取(区域|事件)\s+(\d+)\s+(\d+)\s+(.+)$/.exec(line)))
    return cmd(285,variable(m[4]),m[1]==='区域'?6:1,0,Number(m[2]),Number(m[3]));
  if ((m=/^#事件归位\s+(本事件|事件[1-9]\d*)\s+(\d+)\s+(\d+)$/.exec(line))) return cmd(203,idOf(m[1]),0,+m[2],+m[3],0);
  return null;
}
function lineOf(c,project,varName) {
  const p=c.parameters||[], match=Games.read(c);
  if (match) {
    const g=Games.games(project.sys()).find(g=>g.id===Number(match[1]));
    return g ? '#游戏 '+g.name+(match[2]==='failEnd'?' 不通关 GAME OVER':g.mapId || match[2]==='enter'?'':' 通关') : '';
  }
  if (c.code===353) return '#游戏结束';
  if (c.code===124) return '#倒计时 '+(p[0]===1?'停止':p[1]);
  if (c.code===285 && [1,6].includes(p[1]) && p[2]===0) return '#读取'+(p[1]===6?'区域':'事件')+' '+p[3]+' '+p[4]+' '+varName(p[0]);
  if (c.code===203 && p[1]===0 && p[4]===0) return '#事件归位 '+who(p[0])+' '+p[2]+' '+p[3];
  if (c.code===122 && p[0]===p[1] && p[2]===0 && p[3]===3 && p[4]===5 && [0,1].includes(p[6]))
    return '#读取坐标 '+who(p[5])+' '+(p[6]?'Y':'X')+' '+varName(p[0]);
  return '';
}
function condition(t,project) {
  let m;
  const scoped = /^地图(\d+)\s+(.+)$/.exec(t);
  if (scoped && !scoped[2].startsWith('地图')) {
    const inner=condition(scoped[2],project);
    if (inner?.[0]===12) return [12,'$gameMap.mapId() === '+Number(scoped[1])+' && '+inner[1]];
  }
  if ((m=/^游戏\s+(.+)\s+(通关|不通关)$/.exec(t))) {
    const g=Games.gameOf(project.sys(),m[1]);
    return [1,(m[2]==='通关' && g.clearVariable)||g.variable,0,m[2]==='通关'?1:-1,0];
  }
  if ((m=/^倒计时\s*(>=|<=)\s*(\d+)$/.exec(t))) return [3,+m[2],m[1]==='>='?0:1];
  if ((m=new RegExp('^'+subject+'\\s+在格\\s+(\\d+)\\s+(\\d+)$').exec(t)))
    return [12,'!!this.character('+idOf(m[1])+') && this.character('+idOf(m[1])+').pos('+Number(m[2])+','+Number(m[3])+')'];
  if ((m=new RegExp('^'+subject+'\\s+在区域\\s+(\\d+)$').exec(t)))
    return [12,'!!this.character('+idOf(m[1])+') && this.character('+idOf(m[1])+').regionId() === '+Number(m[2])];
  return null;
}
module.exports={parse,lineOf,condition};
