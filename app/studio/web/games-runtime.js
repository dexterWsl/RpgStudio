/*:
 * @target MZ
 * @plugindesc rpgStudio 独立棋盘游戏场景
 */
(() => {
  'use strict';
  const defaults = {
    一笔画: 'P..\n##.\nE..',
    推箱子: '######\n#....#\n#PBT.#\n#....#\n######',
    探索: 'P..#T\n.#.#.\n.T...\n###.E',
    追逐: 'P...E\n.##..\nH....'
  };
  function validate(kind, board) {
    if (!Object.hasOwn(defaults, kind)) return '请选择玩法';
    const rows = board.split('\n'), width = rows[0].length;
    if (!width || width > 24 || rows.length > 18 || rows.some(r => r.length !== width)) return '棋盘须为等宽矩形，最大 24 列、18 行';
    const allowed = { 一笔画: '#.PE', 推箱子: '#.PBT', 探索: '#.PET', 追逐: '#.PEH' }[kind];
    if ([...rows.join('')].some(c => !allowed.includes(c))) return '此玩法可用的格子为 ' + allowed;
    const count = c => board.split(c).length - 1;
    if (count('P') !== 1) return '放置一个起点 P';
    if (kind === '推箱子') return count('B') && count('B') === count('T') ? '' : '箱子 B 与压板 T 数量须相同且至少各一个';
    if (count('E') !== 1) return '放置一个出口 E';
    if (kind === '追逐' && count('H') !== 1) return '放置一个追逐者 H';
    return '';
  }
  function start(game) {
    const rows = game.board.split('\n'), cells = rows.join('').split('');
    const all = c => cells.flatMap((v,i) => v === c ? [i] : []);
    const pos = cells.indexOf('P');
    return { rows, cells, w: rows[0].length, pos, visited: new Set([pos]), boxes: new Set(all('B')),
      goals: all('T'), hunter: cells.indexOf('H'), moves: 0, result: 0, kind: game.kind };
  }
  function neighbor(s, pos, dx, dy) {
    const x = pos % s.w + dx, y = Math.floor(pos / s.w) + dy;
    return x >= 0 && x < s.w && y >= 0 && y < s.rows.length && s.rows[y][x] !== '#' ? y*s.w+x : -1;
  }
  const directions = [[0,1],[-1,0],[1,0],[0,-1]];
  function chase(s) {
    const queue = [[s.hunter,s.hunter]], seen = new Set([s.hunter]);
    for (let i=0; i<queue.length; i++) {
      const [at,first] = queue[i];
      if (at === s.pos) return first;
      for (const [dx,dy] of directions) {
        const n = neighbor(s,at,dx,dy);
        if (n < 0 || seen.has(n)) continue;
        seen.add(n); queue.push([n, at === s.hunter ? n : first]);
      }
    }
    return s.hunter;
  }
  function move(s, dx, dy) {
    if (s.result || Math.abs(dx)+Math.abs(dy)!==1) return;
    const n = neighbor(s,s.pos,dx,dy);
    if (n < 0) return;
    if (s.boxes.has(n)) {
      const dest = neighbor(s,n,dx,dy);
      if (dest < 0 || s.boxes.has(dest)) return;
      s.boxes.delete(n); s.boxes.add(dest);
    }
    if (s.kind === '一笔画' && s.visited.has(n)) { s.result = -1; return; }
    s.pos = n; s.visited.add(n); s.moves++;
    if (s.kind === '追逐') {
      if (s.moves % 2 === 0) s.hunter = chase(s);
      if (n === s.hunter) { s.result = -1; return; }
    }
    if (s.kind === '推箱子') s.result = Number(s.goals.every(i => s.boxes.has(i)));
    else if (s.cells[n] === 'E') {
      if (s.kind === '一笔画') s.result = s.visited.size === s.cells.filter(c => c !== '#').length ? 1 : -1;
      else if (s.goals.every(i => s.visited.has(i))) s.result = 1;
    }
  }
  if (typeof Game_Interpreter === 'undefined') {
    if (typeof module !== 'undefined') module.exports = { defaults, validate, start, move };
    return;
  }
  const tips = { 一笔画:'走遍所有地板，最后到达出口。重复踩格即失败。',
    推箱子:'把每个木箱推到压板上。', 探索:'找到全部标记，再前往出口。', 追逐:'避开追逐者到达出口。你每走两步，对方走一步。' };
  class GameBoard extends Scene_Base {
    prepare(game) { this.game = game; }
    create() {
      super.create();
      this.board = start(this.game);
      this.frames = 0;
      this.canvas = new Bitmap(Graphics.width, Graphics.height);
      this.addChild(new Sprite(this.canvas));
      this.paint();
    }
    paint() {
      const b = this.canvas, s = this.board, width = b.width, height = b.height;
      b.fillAll('#16212c'); b.fontSize = 22;
      b.drawText(this.game.name, 16, 8, width-32, 36, 'left');
      b.fontSize = 16; b.drawText(tips[s.kind],16,44,width-32,30,'left');
      const size = Math.max(1, Math.min(56, Math.floor((width-32)/s.w),Math.floor((height-150)/s.rows.length)));
      const left = (width-size*s.w)/2, top = (height-size*s.rows.length)/2+8;
      this.layout = { size,left,top };
      const actor = this.game.actor ? $gameActors.actor(this.game.actor) : $gameParty.leader();
      for (let i=0;i<s.cells.length;i++) {
        const x=i%s.w, y=Math.floor(i/s.w), px=left+x*size, py=top+y*size;
        const hidden = this.game.radius && Math.abs(x-s.pos%s.w)+Math.abs(y-Math.floor(s.pos/s.w))>this.game.radius;
        const tile = s.cells[i];
        b.fillRect(px,py,size-1,size-1,hidden?'#090e13':tile==='#'?'#334454':s.visited.has(i)?'#386f70':'#526577');
        if (hidden) continue;
        const person = i===s.pos ? actor : i===s.hunter && this.game.pursuer ? $gameActors.actor(this.game.pursuer) : null;
        if (person && person.characterName()) {
          const name=person.characterName(), image=ImageManager.loadCharacter(name);
          if (image.isReady()) {
            const big=ImageManager.isBigCharacter(name), index=big?0:person.characterIndex();
            const w=image.width/(big?3:12), h=image.height/(big?4:8);
            const scale=Math.min((size-2)/w,(size-2)/h);
            b.blt(image,(index%4*3+1)*w,Math.floor(index/4)*4*h,w,h,px+(size-w*scale)/2,py+size-h*scale,w*scale,h*scale);
            continue;
          }
        }
        const label = i===s.pos ? (actor?.name()?.slice(0,1)||'我') : s.boxes.has(i)?'箱':i===s.hunter?'追':tile==='E'?'出':tile==='T'?'◇':'';
        b.fontSize = Math.max(10,Math.floor(size*.53)); b.drawText(label,px,py,size,size,'center');
      }
      b.fontSize=16;
      const timer = this.game.seconds ? '　剩余 '+Math.max(0,this.game.seconds-Math.floor(this.frames/60))+' 秒' : '';
      b.drawText('方向键或点相邻格移动　取消键或点此退出'+timer,0,height-44,width,36,'center');
    }
    update() {
      super.update();
      if (!this.isActive() || SceneManager.isSceneChanging()) return;
      this.frames++;
      const s=this.board, d=Input.dir4;
      if (Input.isTriggered('cancel') || TouchInput.isCancelled() || (TouchInput.isTriggered() && TouchInput.y>=this.canvas.height-44)) s.result=-1;
      else if (this.game.seconds && this.frames>=this.game.seconds*60) s.result=-1;
      else if (d && Input.isRepeated({2:'down',4:'left',6:'right',8:'up'}[d])) move(s,...directions[d/2-1]);
      else if (TouchInput.isTriggered()) {
        const {size,left,top}=this.layout;
        move(s,Math.floor((TouchInput.x-left)/size)-s.pos%s.w,Math.floor((TouchInput.y-top)/size)-Math.floor(s.pos/s.w));
      } else if (this.frames%60!==0) return;
      if (s.result) { $gameVariables.setValue(this.game.variable,s.result); SceneManager.pop(); }
      else this.paint();
    }
    terminate() { super.terminate(); this.canvas?.destroy?.(); }
  }
  const original = Game_Interpreter.prototype.pluginCommand;
  Game_Interpreter.prototype.pluginCommand = function(command,args) {
    original.call(this,command,args);
    if (command!=='RpgStudio_Games') return;
    const game=($dataSystem.rpgStudioGames||[]).find(g=>g.id===Number(args[0]));
    if (!game) return;
    if (args[1]==='failEnd') {
      if ($gameVariables.value(game.variable)===-1) SceneManager.goto(Scene_Gameover);
    } else if (args[1]==='play') {
      if ((game.gate && !$gameSwitches.value(game.gate)) || (game.requiredVar && $gameVariables.value(game.requiredVar)<game.minimum)
        || (game.actor && !$gameParty.members().includes($gameActors.actor(game.actor)))) {
        $gameVariables.setValue(game.variable,-1); return;
      }
      $gameVariables.setValue(game.variable,0);
      SceneManager.push(GameBoard); SceneManager.prepareNextScene(game);
      this.wait(1);
    }
  };
})();

/* 地图玩法保留地图解释器的调用栈，归还控制权后从下一条指令继续。 */
(() => {
  'use strict';
  if(typeof Game_Map==='undefined')return;
  const extract=DataManager.extractSaveContents;
  DataManager.extractSaveContents=function(contents){
    extract.call(this,contents);
    for(const game of $dataSystem.rpgStudioGames||[]){
      if(game.converted && $gameVariables.value(game.variable)===1 && !$gameVariables.value(game.clearVariable))
        $gameVariables.setValue(game.clearVariable,1);
    }
  };
  const active=()=> $gameSystem?._studioMapGame;
  const key=(x,y)=>x+','+y;
  const here=()=>key($gamePlayer.x,$gamePlayer.y);
  const xy=k=>k.split(',').map(Number);
  const onMap=s=>s && s.phase==='playing' && $gameMap.mapId()===s.game.mapId;
  function contains(root,child) {
    for(let it=root;it;it=it._childInterpreter)if(it===child)return true;
    return false;
  }
  function ownerOf(it) {
    if(contains($gameMap._interpreter,it)) return {type:'map'};
    for(const ev of $gameMap.events())if(contains(ev._interpreter,it))return {type:'event',id:ev.eventId()};
    for(const ce of $gameMap._commonEvents)if(contains(ce._interpreter,it))return {type:'common',id:ce._commonEventId};
    return null;
  }
  function owner(ref) {
    if(ref.type==='map')return $gameMap;
    if(ref.type==='event')return $gameMap.event(ref.id);
    return $gameMap._commonEvents.find(c=>c._commonEventId===ref.id);
  }
  function restore(s) {
    const host=owner(s.owner);
    if(host)host._interpreter=s.caller;
    $gameSystem._studioMapGame=null;
  }
  function arrive(s) {
    if($gameMap.refreshIfNeeded)$gameMap.refreshIfNeeded();
    s.phase='playing'; s.cursor=null;s.positions={};
    for(const id of [...s.game.boxes,s.game.hunter].filter(Boolean)){
      const ev=$gameMap.event(id);
      if(!ev || !ev.page()){finish(s,false);return;}
      s.positions[id]={x:ev.x,y:ev.y,d:ev.direction()};
    }
  }
  let studioKey='';
  document.addEventListener('keydown',event=>{ if(!event.repeat) studioKey=event.key; });
  function sameKey(got,want) {
    const a=String(got||''), b=String(want||'');
    if(!b) return false;
    if(b==='Space') return a===' '||a==='Space';
    return a.toLowerCase()===b.toLowerCase();
  }
  function rewind(s) {
    s.tileRunning=null; s.pending=false; s.failed=false; s.cursor=null; s.visited={}; s.revision=(s.revision||0)+1;
    if($gameMap.mapId()===s.game.mapId) $gamePlayer.locate(...xy(s.game.start));
    for(const [id,p] of Object.entries(s.positions||{})){
      const ev=$gameMap.mapId()===s.game.mapId && $gameMap.event(Number(id));
      if(ev){ev.locate(p.x,p.y);ev.setDirection(p.d);}
    }
    $gameTemp.clearDestination();
  }
  function finish(s,win) {
    for(const [id,p] of Object.entries(s.positions||{})){
      const ev=$gameMap.mapId()===s.game.mapId && $gameMap.event(Number(id));
      if(ev){ev.locate(p.x,p.y);ev.setDirection(p.d);}
    }
    $gameVariables.setValue(s.game.variable,win?1:-1);
    if(win)$gameVariables.setValue(s.game.clearVariable,1);
    $gameTemp.clearDestination();
    if(!win && s.game.fail==='gameover'){
      if(s.caller && s.caller.terminate) s.caller.terminate();
      restore(s);
      SceneManager.goto(Scene_Gameover);
      return;
    }
    if(s.origin.map===s.game.mapId && $gameMap.mapId()===s.game.mapId){
      if(!win){
        const [x,y]=s.game.local?xy(s.game.start):[s.origin.x,s.origin.y];
        $gamePlayer.locate(x,y);
        if(!s.game.local)$gamePlayer.setDirection(s.origin.dir);
      }
      restore(s);
    }else{
      const [x,y]=s.game.local?xy(s.game.start):[s.origin.x,s.origin.y];
      s.phase='return';$gamePlayer.reserveTransfer(s.origin.map,x,y,s.origin.dir,0);
    }
  }
  const command=Game_Interpreter.prototype.pluginCommand;
  Game_Interpreter.prototype.pluginCommand=function(name,args){
    const game=name==='RpgStudio_Games' && ['enter','play'].includes(args[1]) && ($dataSystem.rpgStudioGames||[]).find(g=>g.id===Number(args[0])&&g.mapId);
    if(!game)return command.call(this,name,args);
    if(active() || (game.local && game.mapId!==$gameMap.mapId())){$gameVariables.setValue(game.variable,-1);return;}
    const ref=ownerOf(this);
    if(!ref){$gameVariables.setValue(game.variable,-1);return;}
    const host=owner(ref),s={game,owner:ref,caller:host._interpreter,origin:{map:$gameMap.mapId(),x:$gamePlayer.x,y:$gamePlayer.y,dir:$gamePlayer.direction()},
      phase:'enter',visited:{},positions:{},cursor:null,revision:0};
    $gameSystem._studioMapGame=s;
    host._interpreter=ref.type==='map'?new Game_Interpreter():null;
    this.setWaitMode('studioMapGame');
    $gameVariables.setValue(game.variable,0);
    $gameTemp.clearDestination();
    if(game.local || $gameMap.mapId()===game.mapId){$gamePlayer.locate(...xy(game.start));arrive(s);}
    else $gamePlayer.reserveTransfer(game.mapId,...xy(game.start),2,0);
  };
  const waiting=Game_Interpreter.prototype.updateWaitMode;
  Game_Interpreter.prototype.updateWaitMode=function(){
    if(this._waitMode==='studioMapGame' && active())return true;
    return waiting.call(this);
  };
  const transfer=Game_Player.prototype.performTransfer;
  Game_Player.prototype.performTransfer=function(){
    const moving=this.isTransferring();transfer.call(this);const s=active();
    if(!moving||!s)return;
    if(s.phase==='enter' && $gameMap.mapId()===s.game.mapId)arrive(s);
    else if(s.phase==='return')restore(s);
    else if(s.phase==='playing' && $gameMap.mapId()!==s.game.mapId)finish(s,false);
  };
  function suspended(type,id){
    const s=active();
    return s && s.origin.map===$gameMap.mapId() && s.owner.type===type && s.owner.id===id;
  }
  const parallel=Game_Event.prototype.updateParallel;
  Game_Event.prototype.updateParallel=function(){if(!suspended('event',this.eventId()))parallel.call(this);};
  const common=Game_CommonEvent.prototype.update;
  Game_CommonEvent.prototype.update=function(){if(!suspended('common',this._commonEventId))common.call(this);};
  const start=Game_Event.prototype.start;
  Game_Event.prototype.start=function(){
    const s=active();
    if(s && s.origin.map===$gameMap.mapId() && s.caller && s.caller.eventId && s.caller.eventId()===this.eventId())return;
    if(onMap(s) && (s.game.boxes.includes(this.eventId()) || s.game.hunter===this.eventId()))return;
    start.call(this);
  };
  const eventCollide=Game_Event.prototype.isCollidedWithEvents;
  Game_Event.prototype.isCollidedWithEvents=function(x,y){
    const s=active();
    if(onMap(s) && (s.game.boxes.includes(this.eventId()) || s.game.hunter===this.eventId())){
      return $gameMap.eventsXyNt(x,y).some(e=>e!==this && (e.isNormalPriority() || s.game.boxes.includes(e.eventId())));
    }
    return eventCollide.call(this,x,y);
  };
  const ordinaryMove=Game_Event.prototype.updateSelfMovement;
  Game_Event.prototype.updateSelfMovement=function(){
    const s=active();if(onMap(s) && s.positions[this.eventId()])return;
    ordinaryMove.call(this);
  };
  const inside=(s,x,y)=>!s.game.cells.length || s.game.cells.includes(key(x,y));
  const pass=Game_Player.prototype.canPass;
  Game_Player.prototype.canPass=function(x,y,d){
    const s=active();
    if(onMap(s)&&!inside(s,$gameMap.roundXWithDirection(x,d),$gameMap.roundYWithDirection(y,d)))return false;
    return pass.call(this,x,y,d);
  };
  const move=Game_Player.prototype.moveStraight;
  Game_Player.prototype.moveStraight=function(d){
    const s=active(),x=$gameMap.roundXWithDirection(this.x,d),y=$gameMap.roundYWithDirection(this.y,d);
    if(onMap(s)&&inside(s,x,y)){
      const event=$gameMap.eventsXy(x,y).find(e=>s.game.boxes.includes(e.eventId()));
      if(event){
        const nx=$gameMap.roundXWithDirection(x,d),ny=$gameMap.roundYWithDirection(y,d);
        if(!inside(s,nx,ny)||!event.canPass(x,y,d)||!this.isMapPassable(this.x,this.y,d))return;
        event.moveStraight(d);
        move.call(this,d);
        if(!this.isMovementSucceeded())event.locate(x,y);
        return;
      }
      if(s.game.hunter && $gameMap.event(s.game.hunter)?.pos(x,y)){finish(s,false);return;}
    }
    move.call(this,d);
  };
  const movable=Game_Player.prototype.canMove;
  Game_Player.prototype.canMove=function(){
    const s=active();
    return (!s || (onMap(s)&&!s.tileRunning && !s.pending)) && movable.call(this);
  };
  function evaluate(s) {
    if(s.failed){finish(s,false);return;}
    if(here()!==s.game.end)return;
    if(s.game.kind==='一笔画' && !s.game.cells.every(k=>s.visited[k])){finish(s,false);return;}
    if(s.game.kind==='推箱子' && !s.game.plates.every(k=>s.game.boxes.some(id=>$gameMap.event(id)?.pos(...xy(k)))))return;
    if(s.game.kind==='探索' && !Object.keys(s.game.tiles).every(k=>s.visited[k]))return;
    finish(s,true);
  }
  function tick(s){
    const pressed=studioKey; studioKey='';
    if(pressed && onMap(s) && sameKey(pressed,s.game.resetKey) && !s.tileRunning && !$gameMap.isEventRunning() && !$gameMessage.isBusy()){rewind(s);return;}
    if(!onMap(s)||$gamePlayer.isMoving()||$gamePlayer.isTransferring())return;
    if(s.tileRunning){
      s.tileRunning.update();if(s.tileRunning.isRunning())return;
      s.tileRunning=null;
    }
    if($gameMap.isEventRunning()||$gameMessage.isBusy())return;
    if(s.pending){s.pending=false;evaluate(s);return;}
    const k=here();if(k===s.cursor)return;
    const moved=s.cursor!==null;
    s.cursor=k;s.failed=s.game.kind==='一笔画' && !!s.visited[k];s.visited[k]=true;s.revision++;
    if(moved && s.game.hunter){
      const hunter=$gameMap.event(s.game.hunter);
      if(hunter){
        const d=hunter.findDirectionTo($gamePlayer.x,$gamePlayer.y);
        if(d && inside(s,$gameMap.roundXWithDirection(hunter.x,d),$gameMap.roundYWithDirection(hunter.y,d))){
          if(hunter.x===$gamePlayer.x && hunter.y===$gamePlayer.y || $gameMap.roundXWithDirection(hunter.x,d)===$gamePlayer.x && $gameMap.roundYWithDirection(hunter.y,d)===$gamePlayer.y && hunter.isMapPassable(hunter.x,hunter.y,d))s.failed=true;
          else hunter.moveStraight(d);
        }
      }
    }
    s.pending=true;
    const tile=s.game.tiles[k];
    if(tile){s.tileRunning=new Game_Interpreter();s.tileRunning.setup(tile.list,$gameMap.eventIdXy($gamePlayer.x,$gamePlayer.y));}
    else {s.pending=false;evaluate(s);}
  }
  const update=Scene_Map.prototype.update;
  Scene_Map.prototype.update=function(){
    update.call(this);const s=active();
    if(s && this.isActive() && !SceneManager.isSceneChanging())tick(s);
    else studioKey='';
  };
  const menu=Scene_Map.prototype.updateCallMenu;
  Scene_Map.prototype.updateCallMenu=function(){
    const s=active();
    if(onMap(s) && this.isMenuCalled() && !$gameMap.isEventRunning() && !$gameMessage.isBusy() && !s.tileRunning){
      const choices=['继续挑战','退出挑战',...(s.game.skippable?['跳过']:[]),'打开菜单'];
      $gameMessage.setChoices(choices,0,0);
      $gameMessage.setChoiceCallback(n=>{
        const pick=choices[n];
        if(pick==='退出挑战')finish(s,false);
        else if(pick==='跳过')finish(s,true);
        else if(pick==='打开菜单')this.callMenu();
      });
      this.menuCalling=false;return;
    }
    menu.call(this);
  };
  const sprites=Spriteset_Map.prototype.update;
  Spriteset_Map.prototype.update=function(){
    sprites.call(this);
    const s=active();
    if(!onMap(s)){
      if(this._gameMarks){this._tilemap.removeChild(this._gameMarks);this._gameMarks.destroy({children:true});this._gameMarks=null;}
      return;
    }
    if(!this._gameMarks){this._gameMarks=new PIXI.Graphics();this._gameMarks.z=1;this._tilemap.addChild(this._gameMarks);}
    const marks=this._gameMarks,w=$gameMap.tileWidth(),h=$gameMap.tileHeight();
    if(marks._revision!==s.revision||marks._game!==s.game.id){
      marks.clear();const draw=(k,color,a)=>{const [x,y]=xy(k);marks.beginFill(color,a);marks.drawRect(x*w+2,y*h+2,w-4,h-4);marks.endFill();};
      s.game.cells.forEach(k=>draw(k,s.visited[k]?0x61bfb4:0x88b8cf,s.visited[k]?0.48:0.18));
      s.game.plates.forEach(k=>draw(k,0xcab15d,0.4));draw(s.game.start,0x61b761,0.4);draw(s.game.end,0xffac61,0.5);
      marks._revision=s.revision;marks._game=s.game.id;
    }
    marks.x=-$gameMap.displayX()*w;marks.y=-$gameMap.displayY()*h;
  };
})();
