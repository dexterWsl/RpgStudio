'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { createStudio } = require('../handler');
const { blankData } = require('../core/blank');
const { listZip } = require('../core/zip');
const { rules } = require('../core/games');

async function run() {
  for (const [kind, route] of Object.entries({一笔画:'RRDDLL',推箱子:'R',探索:'DDRRRRUUDDLDR',追逐:'RRRR'})) {
    const board=rules.defaults[kind];
    assert.equal(rules.validate(kind,board),'');
    const state=rules.start({kind,board});
    for (const step of route) rules.move(state,...{R:[1,0],L:[-1,0],D:[0,1],U:[0,-1]}[step]);
    assert.equal(state.result,1,kind);
  }
  const pair=rules.start({kind:'推箱子',board:'######\n#PBT.#\n#..BT#\n######'});
  rules.move(pair,1,0); assert.equal(pair.result,0);
  rules.move(pair,1,0); assert(!pair.boxes.has(pair.goals[0]));
  const retry=rules.start({kind:'推箱子',board:'######\n#PBT.#\n#..BT#\n######'});
  for(const [dx,dy] of [[1,0],[0,1],[1,0]]) rules.move(retry,dx,dy);
  assert.equal(retry.result,1);
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'studio-games-'));
  const docs=blankData({title:'小游戏',locale:'zh_CN',versionId:1});
  for (const folder of ['original','work']) {
    const dir=path.join(root,folder);
    fs.mkdirSync(path.join(dir,'data'),{recursive:true}); fs.mkdirSync(path.join(dir,'js'));
    fs.writeFileSync(path.join(dir,'js/plugins.js'),'var $plugins=[];');
    for (const [file,data] of Object.entries(docs)) fs.writeFileSync(path.join(dir,'data',file),JSON.stringify(data));
  }
  const studio=createStudio({projects:{dir:path.join(root,'registry')}});
  studio.registry.add({id:'copy',name:'游戏测试',mode:'copy',gameDir:path.join(root,'work'),source:path.join(root,'original')});
  const server=http.createServer((req,res)=>studio.handle(req,res));
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  try {
    const base='http://127.0.0.1:'+server.address().port+'/api/studio/';
    const {projectKey}=await (await fetch(base+'project')).json();
    const post=async (route,body)=>{
      const response=await fetch(base+route,{method:'POST',headers:{'content-type':'application/json','x-studio-project':projectKey},body:JSON.stringify(body)});
      const data=await response.json(); assert.equal(response.status,200,JSON.stringify(data));return data;
    };
    const game=await post('game/save',{name:'石板',kind:'一笔画',board:'P.E'});
    assert.equal(game.id,1);
    const passage=await post('map/template',{kind:'passage',map:1,x:1,y:2,gate:1});
    const pages=studio.project.map(1).events[passage.id].pages;
    assert.equal(pages[0].priorityType,1);
    assert(pages[1].conditions.switch1Valid && pages[1].conditions.switch1Id===1 && pages[1].through);
    const event=await post('event/create',{map:1,x:2,y:2,name:'石板机关'});
    const at={type:'map',map:1,ev:event.id,page:0};
    const lines=['#游戏 石板 通关','#游戏 石板 不通关 GAME OVER','#倒计时 8','#事件归位 本事件 2 2','#读取坐标 主角 X 1','#读取区域 2 2 1'];
    await post('text',{at,text:lines.join('\n')});
    const view=await (await fetch(base+'event?map=1&ev='+event.id)).json();
    assert(view.pages[0].script.text.includes(lines[1]));
    await post('text',{at,text:'#游戏 石板 通关 #开关 1 开\n#游戏 石板 不通关 #开关 1 关'});
    const commands=studio.project.map(1).events[event.id].pages[0].list;
    assert.equal(commands.filter(c=>c.code===356).length,1);
    assert.deepEqual(commands.filter(c=>c.code===111).map(c=>c.parameters),[[1,game.variable,0,1,0],[1,game.variable,0,-1,0]]);
    await post('text',{at,text:'#如果 地图1 事件3 在格 4 5 并且 地图1 事件4 在区域 2\n#开关 1 开\n#否则\n#开关 1 关\n#结束'});
    assert(studio.project.map(1).events[event.id].pages[0].list.some(c=>c.code===111 && c.parameters[1].includes('.regionId()')));
    const walk=await post('game/save',{name:'走廊',kind:'一笔画',mapId:1,start:'3,2',end:'4,2',cells:['3,2','4,2']});
    await post('text',{at,text:'#游戏 走廊\n#游戏 走廊 通关\n#开关 1 开\n#否则\n#开关 1 关\n#结束'});
    const lines2=studio.project.map(1).events[event.id].pages[0].list;
    assert.equal(lines2.filter(c=>c.code===356).length,1);
    assert.deepEqual(lines2.find(c=>c.code===111).parameters,[1,walk.clearVariable,0,1,0]);
    const reread=await (await fetch(base+'event?map=1&ev='+event.id)).json();
    assert(reread.pages[0].script.text.includes('#游戏 走廊'));
    assert.equal(walk.fail,'start');
    assert.equal(walk.resetKey,'');
    assert.equal(walk.skippable,false);
    const ruled=await post('game/save',{id:walk.id,name:'走廊',kind:'一笔画',mapId:1,start:'3,2',end:'4,2',cells:['3,2','4,2'],fail:'gameover',resetKey:'X',skippable:true,tiles:{'3,2':{text:'#图 测试图\n#等待 1.5\n#气泡 ：到了'}}});
    assert.equal(ruled.fail,'gameover');
    assert.equal(ruled.resetKey,'X');
    assert.equal(ruled.skippable,true);
    const tile=ruled.tiles['3,2'].list;
    assert(tile.some(c=>c.code===231 && c.parameters[1]==='测试图'));
    assert(tile.some(c=>c.code===230 && c.parameters[0]===90));
    assert(tile.some(c=>c.code===357 && c.parameters[1]==='speech' && c.parameters[3].text==='到了'));
    const response=await fetch(base+'projects/export?id=copy');
    const zip=path.join(root,'out.zip');fs.writeFileSync(zip,Buffer.from(await response.arrayBuffer()));
    assert(listZip(zip).some(e=>e.name.includes('RpgStudio_Games')), '缺少导出插件');
    console.log('四种棋盘、工具保存、剧本分支、原生指令和补丁导出通过');
  } finally {server.close();}
}
run().catch(error=>{console.error(error);process.exitCode=1;});
