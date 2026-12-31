'use strict';
const mapGameKinds=['一笔画','推箱子','探索','追逐'];
async function gameWritingBlock(mapId) {
  const data=await api('games'), named=data.games.filter(g=>!g.local);
  const mode=await chooseDialog('插入游戏',[...mapGameKinds,...(named.length?['已有游戏']:[])]);
  if (!mode) return '';
  if (mode==='已有游戏') {
    const name=await chooseDialog('选择玩法',named.map(g=>g.name));
    return name?'#游戏 '+name:'';
  }
  const game=await mapGameEditor(data,{mapId,kind:mode,local:true});
  return game?'#游戏 '+game.name:'';
}
async function editGameCall(line) {
  const data=await api('games'), name=line.replace(/^#游戏\s+/,'').trim();
  const g=data.games.find(g=>g.name===name || String(g.id)===name);
  if (!g) return '';
  const saved=await mapGameEditor(data,g);
  return saved?'#游戏 '+saved.name:'';
}
async function insertOrEditGame(ta,mapId,insert) {
  const at=ta.selectionStart, value=ta.value;
  const first=value.lastIndexOf('\n',Math.max(-1,at-1))+1;
  const next=value.indexOf('\n',at), end=next<0?value.length:next;
  const line=value.slice(first,end).trim();
  if(/^#游戏\s+.+/.test(line) && !/\s(?:不?通关)(?:\s|$)/.test(line)){
    const edited=await editGameCall(line);
    if(edited){ta.setRangeText(edited,first,end,'end');ta.dispatchEvent(new Event('input',{bubbles:true}));}
  }else{
    const text=await gameWritingBlock(mapId);if(text)insert(text);
  }
}
async function viewGames(main, selected) {
  const data=await api('games');
  if(route().name!=='games')return;
  const games=data.games.filter(g=>!g.local);
  const pluginDefs = [
    ['RpgStudio_Minigame_Blackjack', '小游戏 · 21点', '#小游戏 21点', '双方技能、共享效果、弱点击破、专属立绘与条件台词'],
    ['RpgStudio_Minigame_Duel', '小游戏 · 打牌', '#小游戏 打牌', '牌组、三幕立绘、弱点坐标；击破弱点换幕'],
  ];
  // 当前工程的状态和方案数直接标在入口上，避免切错工程时以为方案丢了。
  const pluginInfo = await Promise.all([
    api('plugin/minigame-blackjack').catch(() => null),
    api('plugin/minigame-duel').catch(() => null),
  ]);
  const pluginLinks = pluginDefs.map(([id, name, syntax, desc], i) => {
    const info = pluginInfo[i], count = info && Array.isArray(info.schemes) ? info.schemes.length : 0;
    const state = !info ? '读取失败' : `${count} 套方案 · ${count ? (info.enabled ? '已启用' : '未启用') : '当前工程未配置'}`;
    return `<a class="rowlink" href="#/plugins/market/${id}"><span>${name}<span class="dim">　${esc(syntax + ' ' + (info?.schemes?.[0]?.name || '方案名'))}</span></span><span class="r">${state} · 打开方案编辑页 →</span><span class="sub">${desc}</span></a>`;
  }).join('');
  main.innerHTML=`<div class="page"><div class="titlebar"><h1>小游戏</h1><span class="dim">这里分两类：插件小游戏（#小游戏 写法）与地图玩法（#游戏 写法）。</span></div>
    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:4px 0 7px"><b>插件小游戏（方案编辑页）</b><span class="dim">先在上方切换工程；进入对应玩法页新建/配置方案，保存后事件里写 #小游戏 …</span><span style="flex:1"></span><a class="tag" href="#/plugins/market">插件市场</a></div>
    <div class="card rows">${pluginLinks}</div>
    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:16px 0 7px"><b>地图玩法</b><span class="dim">#游戏 写法：地图里的一笔画、推箱子、探索、追逐</span><span style="flex:1"></span>${data.canWrite?'<button class="primary" data-new>新建地图玩法</button>':''}</div>
    <div class="card rows">${games.map(g=>`<button class="rowlink" data-edit="${g.id}">${esc(g.name)}<span class="r">${esc(g.kind)} · ${esc(data.maps.find(m=>m.id===g.mapId)?.name||'旧版棋盘')}</span></button>`).join('')||'<div class="empty">还没有保存地图玩法</div>'}</div></div>`;
  async function edit(g={}) {
    try { if(await mapGameEditor(data,g)) await viewGames(main); } catch(e){toast(e.message,true);}
  }
  if(data.canWrite) {
    $('[data-new]',main).onclick=()=>edit();
    $$('[data-edit]',main).forEach(b=>b.onclick=()=>edit(games.find(g=>g.id===+b.dataset.edit)));
    if(selected==='new') await edit();
    else if(games.some(g=>g.id===Number(selected)))await edit(games.find(g=>g.id===Number(selected)));
  }
}
function mapGameEditor(data,g) {
  const makeState=()=>({start:'',end:'',cells:[],boxes:[],plates:[],hunter:0,tiles:{}});
  let config=Object.assign(makeState(),JSON.parse(JSON.stringify(g))), mapId=Number(g.mapId)||data.maps[0]?.id;
  const fixed=!!(g.local && g.mapId), legacy=g.id&&!g.mapId;
  return openDialog(`<header><h3>${esc(g.local?'当前地图玩法':legacy?'将旧棋盘配置到地图':'地图玩法')}</h3><button data-x>关闭</button></header>
  <div class="dbody"><div class="fgrid">${g.local?'':`<label for="gmName">名称</label><input id="gmName" value="${esc(g.name||'')}">`}
  <label for="gmKind">玩法</label><select id="gmKind">${mapGameKinds.map(k=>`<option ${k===g.kind?'selected':''}>${k}</option>`).join('')}</select>
  <label for="gmMap">地图</label><select id="gmMap" ${fixed?'disabled':''}>${valueOptions(data.maps,mapId)}</select></div>
  <div class="fgrid gm-rules">
    <label>失败时</label><div class="choices">
      <label class="switch"><input type="radio" name="gmFail" value="start" ${g.fail==='gameover'?'':'checked'}><span>回到起点</span></label>
      <label class="switch"><input type="radio" name="gmFail" value="gameover" ${g.fail==='gameover'?'checked':''}><span>游戏结束</span></label>
    </div>
    <label for="gmReset">重置键</label><input id="gmReset" maxlength="16" autocomplete="off" placeholder="点这里后按一个键，留空则不能重置" value="${esc(g.id?g.resetKey||'':g.resetKey!=null?g.resetKey:'X')}">
    <label for="gmSkip">跳过</label><label class="switch"><input type="checkbox" id="gmSkip" ${g.skippable?'checked':''}><span>可以跳过，并直接记为已通关</span></label>
  </div>
  <div class="filters" data-modes></div><div class="dim" data-hint></div><div data-canvas></div>
  <div role="alert" data-error></div></div><footer><span class="sp"></span><button data-x>取消</button><button class="primary" data-ok>${legacy?'确认转换并保存':g.local?'使用这段玩法':'保存游戏'}</button></footer>`,(d,done)=>{
    d.classList.add('dlg-wide');
    const kind=$('#gmKind',d), mapSelect=$('#gmMap',d), area=$('[data-canvas]',d), hints=$('[data-hint]',d),error=$('[data-error]',d),save=$('[data-ok]',d);
    let mode='', generation=0, repaint=()=>{}, ready=false;
    const explain={'选区':'点选或拖动圈出玩法格，再拖一次可擦除。','起点':'点击主角开始的位置。','终点':'点击完成玩法的位置。','箱子':'点选地图上已有的箱子事件。','压板':'点选箱子需要压住的格子。','追逐者':'点击担任追逐者的地图事件。','到达时':'点击格子，用和事件一样的写法写走到这里时的剧情。'};
    const reset=$('#gmReset',d);
    reset.onkeydown=e=>{
      if(e.key==='Tab')return;
      e.preventDefault();
      if(e.key==='Backspace'||e.key==='Delete'){reset.value='';return;}
      if(e.key==='Unidentified'||e.key==='Process')return;
      reset.value=e.key===' '?'Space':e.key.length===1?e.key.toUpperCase():e.key;
    };
    function modes() {
      const choices=['选区','起点','终点',...(kind.value==='推箱子'?['箱子','压板']:kind.value==='追逐'?['追逐者']:[]),'到达时'];
      if(!choices.includes(mode)) mode=kind.value==='一笔画'?'选区':'起点';
      const bar=$('[data-modes]',d);
      bar.innerHTML=choices.map(v=>`<button type="button" class="${mode===v?'primary':'small'}">${v}</button>`).join('');
      $$('button',bar).forEach(b=>b.onclick=()=>{mode=b.textContent;modes();});
      hints.textContent=explain[mode];
    }
    async function load() {
      const seq=++generation, panel=document.createElement('div');area.replaceChildren(panel);ready=false;save.disabled=true;
      try {
        const [m]=await Promise.all([api('map?id='+mapId),mountMapPicker(panel,mapId,()=>{})]);
        if(seq!==generation||!d.open)return;
        const base=$('.mpk',panel), overlay=document.createElement('canvas');base.parentNode.append(overlay);
        overlay.width=base.width;overlay.height=base.height;overlay.style='position:absolute;inset:0;width:100%;height:100%;touch-action:none;cursor:crosshair';
        const ctx=overlay.getContext('2d'),size=base.width/m.width;
        function mark(key,color,label='') {
          if(!key)return;
          const [x,y]=key.split(',').map(Number);ctx.fillStyle=color;ctx.fillRect(x*size,y*size,size,size);
          if(label){ctx.fillStyle='white';ctx.font='bold '+Math.max(8,size*.65)+'px sans-serif';ctx.fillText(label,x*size+1,(y+1)*size-2);}
        }
        repaint=()=>{
          ctx.clearRect(0,0,overlay.width,overlay.height);
          config.cells.forEach(k=>mark(k,'#258fb777'));config.plates.forEach(k=>mark(k,'#987032cc','板'));
          m.events.filter(e=>config.boxes.includes(e.id)||config.hunter===e.id).forEach(e=>mark(e.x+','+e.y,'#784f36cc',config.hunter===e.id?'追':'箱'));
          Object.keys(config.tiles).forEach(k=>mark(k,'#8d5996bb','事'));
          mark(config.start,'#277b52cc','起');mark(config.end,'#b66638dd','终');
        };
        repaint();ready=true;save.disabled=false;
        const point=e=>{const r=overlay.getBoundingClientRect();return [Math.floor((e.clientX-r.left)*m.width/r.width),Math.floor((e.clientY-r.top)*m.height/r.height)];};
        let drag=null;
        const select=(x,y,on)=>{if(x<0||x>=m.width||y<0||y>=m.height)return;const key=x+','+y;config.cells=config.cells.filter(k=>k!==key);if(on)config.cells.push(key);};
        overlay.onpointerdown=async e=>{
          const [x,y]=point(e),key=x+','+y,ev=m.events.find(v=>v.x===x&&v.y===y);error.textContent='';
          if(mode==='选区'){
            drag={x,y,on:!config.cells.includes(key)};overlay.setPointerCapture(e.pointerId);select(x,y,drag.on);
          }else if(mode==='起点'||mode==='终点'){
            config[mode==='起点'?'start':'end']=key;
            if(kind.value==='一笔画') select(x,y,true);
          }else if(mode==='压板'){config.plates=config.plates.includes(key)?config.plates.filter(k=>k!==key):[...config.plates,key];}
          else if(mode==='箱子'||mode==='追逐者'){
            if(!ev){error.textContent='这一格没有地图事件';return;}
            if(mode==='箱子')config.boxes=config.boxes.includes(ev.id)?config.boxes.filter(id=>id!==ev.id):[...config.boxes,ev.id];
            else config.hunter=ev.id;
          }else {
            const text=await openScriptDialog('走到 ('+x+', '+y+') 时', config.tiles[key]?.text||'', {mapId});
            if(text!=null){if(text)config.tiles[key]={text};else delete config.tiles[key];}
          }
          repaint();
        };
        overlay.onpointermove=e=>{
          if(!drag)return;const [x,y]=point(e),n=Math.max(Math.abs(x-drag.x),Math.abs(y-drag.y));
          for(let i=1;i<=n;i++)select(Math.round(drag.x+(x-drag.x)*i/n),Math.round(drag.y+(y-drag.y)*i/n),drag.on);
          drag.x=x;drag.y=y;repaint();
        };
        overlay.onpointerup=overlay.onpointercancel=()=>{drag=null;};
      }catch(e){if(seq===generation)error.textContent=e.message;}
    }
    mapSelect.onchange=()=>{mapId=+mapSelect.value;config=makeState();load();};kind.onchange=modes;
    $$('[data-x]',d).forEach(b=>b.onclick=()=>done(null));
    save.onclick=async()=>{if(!ready)return;save.disabled=true;
      try {done(await api('game/save',{...config,id:g.id||0,local:!!g.local,name:$('#gmName',d)?.value,kind:kind.value,mapId,fail:($('input[name=gmFail]:checked',d)||{}).value,resetKey:reset.value.trim(),skippable:$('#gmSkip',d).checked}));}
      catch(e){error.textContent=e.message;}finally{save.disabled=false;}
    };
    modes();load();
  });
}
