'use strict';
const Games = require('../core/games');
const { ensureRuntimePlugin } = require('../core/runtime-plugin');
const { int, need } = require('../lib/util');
module.exports = ctx => {
  const p = ctx.project;
  return { get: { games() {
    return { games: Games.games(p.sys()), maps:p.mapList().filter(m=>m.hasFile), canWrite: !ctx.opts.readOnly };
  } }, post: { 'game/save'(T, b) {
    if (b.mapId) {
      const mapId=int(b.mapId), map=p.map(mapId), id=int(b.id||0);
      need(map && Object.hasOwn(Games.rules.defaults,b.kind),'请选择有效地图与玩法');
      const cell=k=>{
        need(typeof k==='string' && /^(0|[1-9]\d*),(0|[1-9]\d*)$/.test(k),'请在地图上选择格子');
        const [x,y]=k.split(',').map(Number);
        need(x<map.width && y<map.height,'格子超出地图范围'); return k;
      };
      const cells=[...new Set((b.cells||[]).map(cell))], selected=new Set(cells);
      const start=cell(b.start), end=cell(b.end);
      need(start!==end,'起点和终点要选不同的格子');
      need((!cells.length && b.kind!=='一笔画')||(selected.has(start)&&selected.has(end)),'起点和终点都要在所选范围内');
      const boxes=b.kind==='推箱子'?[...new Set((b.boxes||[]).map(v=>int(v)))]:[];
      const plates=b.kind==='推箱子'?[...new Set((b.plates||[]).map(cell))]:[];
      const hunter=b.kind==='追逐'?int(b.hunter):0;
      need(b.kind!=='推箱子'||(boxes.length && boxes.length===plates.length),'每个箱子需要一块压板');
      need([...boxes,...(b.kind==='追逐'?[hunter]:[])].every(v=>v>0 && map.events[v]),'请点选地图上已有的事件');
      const usable=k=>!cells.length||selected.has(k);
      need(plates.every(usable) && [...boxes,...(hunter?[hunter]:[])].every(id=>usable(map.events[id].x+','+map.events[id].y)),'箱子、压板和追逐者要在所选范围内');
      const tiles={};
      for(const [key,value] of Object.entries(b.tiles||{})){
        cell(key); need(usable(key),'到格事件要在所选范围内'); const text=String(value.text||'').trim();
        if(text) tiles[key]={text,list:[...T.script.scriptCommands(T.script.parseScript(text)),{code:0,indent:0,parameters:[]}]};
      }
      const fail=b.fail==='gameover'?'gameover':'start';
      const resetKey=String(b.resetKey||'').replace(/[\u0000-\u001f]/g,'').trim().slice(0,16);
      const skippable=!!b.skippable;
      return T.store.edit(['System.json'],docs=>{
        const sys=docs['System.json'],list=Games.games(sys),old=list.find(g=>g.id===id);
        need(!id||old,'找不到这个玩法');
        const nextId=id||Math.max(0,...list.map(g=>g.id))+1;
        const local=old?.local ?? !!b.local;
        const name=local?(old?.name||b.kind+' · '+nextId):String(b.name||'').trim();
        need(name && name.length<=64 && !/^\d+$|[\r\n]|\s(?:不?通关)$/.test(name) && !list.some(g=>g.id!==id && g.name===name),'请填写唯一的玩法名称');
        ensureRuntimePlugin(ctx,Games);
        const variable=old?.variable||sys.variables.length;
        sys.variables[variable]='游戏结果 '+name;
        const clearVariable=old?.clearVariable||sys.variables.length;
        sys.variables[clearVariable]='曾经通关 '+name;
        const next={id:nextId,name,local,mapId,kind:b.kind,start,end,cells,boxes,plates,hunter,tiles,variable,clearVariable,fail,resetKey,skippable};
        if(old && (!old.mapId || old.converted))next.converted=true;
        sys.rpgStudioGames=old?list.map(g=>g.id===id?next:g):[...list,next];
        return next;
      }).result;
    }
    const id = int(b.id || 0), name = String(b.name || '').trim(), board = String(b.board || '').trim().replace(/\r/g, '');
    need(name.length > 0 && name.length <= 40 && !/^\d+$|[\r\n]/.test(name), '填写 1～40 字的游戏名，不能是纯数字');
    const error = Games.rules.validate(b.kind, board);
    need(!error, error);
    const actor = int(b.actor || 0), gate = int(b.gate || 0), seconds = int(b.seconds || 0), radius = int(b.radius || 0);
    const pursuer = b.kind === '追逐' ? int(b.pursuer || 0) : 0;
    const requiredVar = int(b.requiredVar || 0), minimum = int(b.minimum || 0);
    need(!pursuer || p.has('actor',pursuer), '找不到追逐角色');
    need(!requiredVar || p.has('var',requiredVar), '找不到条件变量');
    need(Number.isSafeInteger(minimum), '变量门槛须为整数');
    need(!actor || p.has('actor', actor), '找不到参与角色');
    need(!gate || p.has('switch', gate), '找不到条件开关');
    need(seconds >= 0 && seconds <= 3600 && radius >= 0 && radius <= 16, '限时为 0～3600 秒，视野为 0～16 格');
    return T.store.edit(['System.json'], docs => {
      const sys = docs['System.json'], list = Games.games(sys), old = list.find(g => g.id === id);
      need(!id || old, '游戏不存在');
      need(!list.some(g => g.id !== id && g.name === name), '游戏名重复');
      ensureRuntimePlugin(ctx, Games);
      const next = { id: id || Math.max(0, ...list.map(g => g.id)) + 1, name, board, kind: b.kind, actor, gate, seconds, radius,
        pursuer, requiredVar, minimum, variable: old?.variable || sys.variables.length };
      sys.variables[next.variable] = '游戏结果 ' + name;
      sys.rpgStudioGames = old ? list.map(g => g.id === id ? next : g) : [...list, next];
      return next;
    }).result;
  } } };
};
