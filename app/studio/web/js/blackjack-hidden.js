'use strict';
// 只编辑数据。试玩和独立文件均复用插件中的牌桌。
function hiddenTableEditor(S, scheme, stage, render, main) {
  const game = window.RpgStudioHidden21;
  let index = 0;
  function field(label, path, value, max, min) {
    const limits = min == null ? `maxlength="${max}"` : `type="number" data-kind="number" min="${min}" max="${max}"`;
    return `<label class="cd-field"><span>${label}</span><input data-path="${path}" ${limits} value="${esc(String(value))}"></label>`;
  }
  function image(name, n) {
    return `<div class="bj-dark-image"><button data-act="dark-pic" data-index="${n}" title="选择素材">
      ${name ? '<img src="'+esc(img('pictures',name))+'" alt="选择素材">' : n<0 ? '＋ 桌布' : '＋ 立绘'}</button>
      ${name ? '<button class="cd-mini quiet" data-act="dark-clear" data-index="'+n+'">移除</button>' : ''}</div>`;
  }
  function html(d) {
    index = Math.min(index,d.dark.rivals.length-1);
    const r = d.dark.rivals[index], path = 'dark.rivals.' + index + '.', battle=d.dark.battle===true;
    return `<section class="card cd-section bj-dark">
      <div class="bj-tools"><h3>暗牌对决</h3><select data-path="dark.battle" data-kind="bool" data-rerender="1">
        <option value="是" ${battle?'selected':''}>BOSS 战 · 一人三阶段</option>
        <option value="否" ${battle?'':'selected'}>经典暗选</option></select><span class="sp"></span>
        <button class="cd-mini" data-act="dark-pack" title="可导入其他工程的 JSON，图片只记文件名">导出方案</button>
        <button class="cd-mini" data-act="dark-export">导出离线网页版</button><button class="primary" data-act="dark-play">▶ 试玩当前对手</button></div>
      ${battle?`<div class="bj-tools"><label>蓄势对决　<select data-path="dark.momentum" data-kind="bool" data-rerender="1">
        <option ${d.dark.momentum?'selected':''}>是</option><option ${d.dark.momentum?'':'selected'}>否</option></select></label>
        ${d.dark.momentum?'<span>首位对手默认进入蓄势对决，可切回 21 点。固定生命 '+game.momentum.playerMax+' 对 360，沿用三阶段立绘，下方数值用于原版。</span>':''}</div>`:''}
      <div class="bj-dark-base">${image(d.background,-1)}
        ${field('方案名','name',d.name,30)}${field('牌桌标题','title',d.title,60)}
        ${field('底注','rules.bet',d.rules.bet,9999,1)}${field('起始筹码','rules.startChips',d.rules.startChips,9999,1)}
        ${battle?field('玩家护甲','dark.armor',d.dark.armor??1,20,0):''}${field('玩家生命','dark.hp',d.dark.hp,30,1)}</div>
      ${battle?'<p class="fnote">每场选一位 BOSS，带 8 张技能。让局可消耗出千并挑牌，打两张技能让胜负翻倍。双方先扣筹码，再扣护甲，最后扣生命。</p>':`<p class="fnote">先手看二留一，后手抽一。第二张技能触发过载，败北支付双倍。先扣筹码，再扣心防，最后扣生命。每击破一段，下次赢牌伤害翻倍。</p>
      <div class="bj-tools">${game.skills.map(s=>'<span class="tag">'+s.p+' '+s.name+' · '+s.text+'</span>').join('')}</div>
      `}
      </section><section class="card cd-section bj-dark">
      <div class="bj-tools">${d.dark.rivals.map((v,i)=>`<button class="cd-mini ${index===i?'acc':''}" data-act="dark-tab" data-index="${i}">${esc(v.name)}</button>`).join('')}
        <button class="cd-mini" data-act="dark-add">＋ 新对手</button><span class="sp"></span>
        <button class="cd-mini" data-act="dark-default" ${index?'':'disabled'}>设为开场</button>
        <button class="cd-mini danger" data-act="dark-delete" ${d.dark.rivals.length===1?'disabled':''}>删除对手</button></div>
      <div class="bj-dark-line">${field('挑战名',path+'name',r.name,12)}${battle?field('BOSS 名',path+'phases.0.name',r.phases[0].name,12):''}${field('对手筹码',path+'chips',r.chips,300,0)}${field('对手生命',path+'hp',r.hp,30,1)}</div>
      <label>对手花筹码${battle?'续招':'补牌'}　<select data-path="${path}buy" data-kind="bool"><option ${r.buy?'selected':''}>是</option><option ${r.buy?'':'selected'}>否</option></select></label>
      <small class="dim">　${battle?'出千耗尽后，至少有两份底注时，支付一份底注追加一次出千。':'开局无留牌、至少有两倍底注且未破防时，支付一份底注多摸一张技能。'}</small>
      ${battle?'<details><summary>牌桌上的反应台词</summary><div class="bj-dark-line">'+Object.entries(game.reactions).map(([k,label])=>field(label,path+k,r[k]||'',34)).join('')+'</div></details>':''}
      <p class="fnote">${battle?'同一位 BOSS 破甲后进入下一阶段，筹码和生命沿用。第三阶段破甲后直接扣生命。停牌线决定通常收手的点数。':'第一位对手默认开场。三个阶段共用筹码和生命。停牌线是通常会收手的点数，过载意愿控制尝试押命的概率。'}</p>
      <div class="bj-dark-cast">${r.phases.map((f,i)=>{
        const pre=path+'phases.'+i+'.', trick=f.trick||'draw';
        const option=battle?`<label class="cd-field"><span>出千招式</span><select data-path="${pre}trick" data-rerender="1">
          ${Object.entries(game.tricks).filter(([id])=>id!=='rest').map(([id,t])=>`<option value="${id}" ${trick===id?'selected':''}>${t.name}</option>`).join('')}</select></label>`:field('角色名',pre+'name',f.name,12);
        return `<div><h3>第 ${i+1} 阶段</h3>${image(f.portrait,i)}
          ${battle&&d.dark.momentum&&index===0?`<label class="cd-field"><span>蓄势换牌演出</span><select data-path="${pre}sleeveArm" data-kind="bool">
            <option value="否" ${!f.sleeveArm?'selected':''}>仅换牌</option><option value="是" ${f.sleeveArm?'selected':''}>叠加袖口（画面右侧垂臂）</option></select></label>`:''}
          <div class="bj-dark-line">${option}${field('性格',pre+'trait',f.trait,10)}</div>
          ${battle?'<small class="dim">'+game.tricks[trick].rules[i]+'</small>':''}
          <div class="bj-dark-line">${field(battle?'护甲':'心防',pre+'armor',f.armor,20,1)}${field('停牌线',pre+'stand',f.stand,21,11)}${battle?field('出千次数',pre+'charges',f.charges??i+1,5,1):field('过载意愿 %',pre+'risk',f.risk,100,0)}</div>
          <label class="cd-field"><span>牌桌台词</span><textarea rows="3" maxlength="54" data-path="${pre}line">${esc(f.line)}</textarea></label>
          <details><summary>对手输赢台词</summary>${field('对手赢牌',pre+'winLine',f.winLine || '',54)}${field('对手输牌',pre+'loseLine',f.loseLine || '',54)}</details></div>`;
      }).join('')}</div></section>`;
  }
  function download(name, text, type) {
    const a=document.createElement('a');
    a.download=name;
    a.href=URL.createObjectURL(new Blob([text], {type:type+';charset=utf-8'}));
    a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  }
  function importPack(onImport) {
    const input=document.createElement('input');
    input.type='file'; input.accept='.json,application/json';
    input.onchange=async()=>{
      const file=input.files[0];
      if (!file) return;
      try {
        if (file.size>1024*1024) throw Error('方案文件不能超过 1 MB');
        const {data,missing}=game.unpack(JSON.parse(await file.text()),new Set(S.images));
        if (!main.isConnected) return;
        if (missing.length && !await confirmDialog('缺少 '+missing.length+' 张图片',
          '当前工程没有「'+missing.slice(0,3).join('、')+'」等图片。可先用默认外观试玩，再逐张选择素材。','使用默认外观导入')) return;
        index=0;
        onImport(data);
      } catch (error) { toast('导入失败，'+error.message,true); }
    };
    input.click();
  }
  async function action(key, el) {
    const d = scheme(), n = Number(el.dataset.index);
    const list = d.dark.rivals;
    if (key === 'dark-tab') { index = n; render(); return; }
    if (key === 'dark-play' || key === 'dark-export' || key === 'dark-pack') {
      const data = game.pack(d);
      if (key==='dark-pack') return download(data.name+'.json', JSON.stringify(data,null,2),'application/json');
      if (key === 'dark-play') {
        const root = document.createElement('div');
        root.style.cssText = 'position:fixed;inset:0;z-index:99999';
        document.body.appendChild(root);
        const preview = game.mount(root,data,{index, image:name=>img('pictures',name), exit:()=>preview.destroy()});
        return;
      }
      const assets = Object.create(null);
      const names = new Set([data.background,...data.dark.rivals.flatMap(v=>v.phases.map(f=>f.portrait))].filter(Boolean));
      for (const name of names) {
        const res = await fetch(img('pictures',name));
        if (!res.ok) throw Error('无法导出图片「'+name+'」');
        const blob = await res.blob();
        assets[name] = await new Promise((resolve,reject)=>{
          const reader = new FileReader();
          reader.onload=()=>resolve(reader.result); reader.onerror=()=>reject(reader.error); reader.readAsDataURL(blob);
        });
      }
      download(data.name+'.html',game.portable(data,assets),'text/html');
      return;
    }
    if (key === 'dark-add') {
      if (list.length >= 12) return toast('每套方案最多 12 位对手');
      list.push({...game.defaults().rivals[0],name:'新对手'+(list.length+1)}); index=list.length-1;
    } else if (key === 'dark-default') {
      list.unshift(list.splice(index,1)[0]); index=0;
    } else if (key === 'dark-delete') {
      if (list.length<=1 || !await confirmDialog('删除对手','移除「'+list[index].name+'」的三个阶段？','删除')) return;
      list.splice(index,1); index=0;
    } else {
      const name = key==='dark-clear' ? '' : await stage.pick(n<0?'桌布':'阶段立绘');
      if (name==null) return;
      if (n<0) d.background=name;
      else list[index].phases[n].portrait=name;
    }
    S.dirty=true; render();
  }
  return {html, action, importPack};
}
