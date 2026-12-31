'use strict';
// 牌桌图片只引用工程的 img/pictures。旧画面的 #图片 仍按背景处理。
function blackjackStage(S, D, scheme, scr, parseImage, render, main) {
  const layers = {
    background: { label: '背景', field: 'image', hide: 'hideBackground', fallback: '默认牌桌' },
    portrait: { label: '立绘', field: 'portrait', hide: 'hidePortrait', fallback: '未放置' },
  };
  function current(key) {
    const s = scr(), spec = layers[key];
    const own = key === 'background' ? parseImage(s.image) : s.portrait;
    const value = s[spec.hide] ? '' : own || scheme()[key] || '';
    return { value, local: !!(own || s[spec.hide]), hidden: !!s[spec.hide] };
  }
  async function pick(label) {
    const active = $('#mgSave', main);
    const picked = await pickPictureAsset('选择' + label, 'pictures', IMAGE_SUB_LABEL);
    if (!active?.isConnected || !picked) return;
    let name = picked.name;
    if (picked.file || picked.sub !== 'pictures') {
      const base = name.split('/').pop().replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/\.{2,}/g, '.').slice(0, 64) || label;
      if (!await confirmDialog('导入' + label, '将「' + base + '」另存到本工程的图片素材里。同名会自动改名，取消方案编辑时仍保留导入的图片。', '导入并使用')) return;
      let blob = picked.file;
      if (!blob) {
        const response = await fetch(img(picked.sub, name));
        if (!response.ok) throw new Error('无法读取图片「' + name + '」');
        blob = await response.blob();
      }
      if (!active.isConnected) return;
      name = await importImage(blob, 'pictures', base);
    }
    if (!active.isConnected) return;
    if (!S.images.includes(name)) S.images.push(name);
    return name;
  }
  function row(key) {
    const spec = layers[key], { value, local, hidden } = current(key);
    const label = value || (hidden ? '已隐藏' : spec.fallback);
    const source = local ? '本画面' : scheme()[key] ? '共用' : '';
    const reset = local ? (scheme()[key] ? '跟随共用' : '清除') : value ? '隐藏' : '';
    return `<div class="bj-layer">
      <button type="button" class="bj-swatch" data-act="layer-pick" data-key="${key}" title="选择${spec.label}">
        ${value ? `<img src="${esc(img('pictures', value))}" alt="">` : '+'}
      </button>
      <div class="bj-layer-name"><b>${spec.label}</b> <small>${source}</small><span title="${esc(label)}">${esc(label)}</span></div>
      <button class="cd-mini acc" data-act="layer-pick" data-key="${key}">${value ? '换' : '选'}${spec.label}</button>
      ${reset ? `<button class="cd-mini" data-act="layer-reset" data-key="${key}">${reset}</button>` : ''}
    </div>`;
  }
  function controls() {
    const d = scheme();
    return `<div class="bj-layers">
      <div class="bj-tools"><b>画面素材</b><span class="sp"></span>
        <label>换图范围 <select id="bjScope" aria-label="换图范围"><option value="one">仅当前画面</option><option value="all" ${d.screens.length === 1 ? 'selected' : ''}>全部画面</option></select></label>
      </div>
      ${row('background')}${row('portrait')}
      ${d.background || d.portrait ? `<details><summary>方案共用素材</summary>
        ${Object.keys(layers).filter(key => d[key]).map(key => `<div class="bj-tools"><span>${layers[key].label} · ${esc(d[key])}</span>
          <button class="cd-mini" data-act="layer-default" data-key="${key}">更换共用图</button>
          <button class="cd-mini" data-act="layer-clear" data-key="${key}">清除共用图</button></div>`).join('')}
        <p class="fnote">只影响跟随共用图的画面，保留单独设图的画面。</p></details>` : ''}
      <p class="fnote">${current('background').value && !current('portrait').value ? '如果人物已画在背景里，换背景时会一起更换。' : '背景铺满画面，透明立绘按原比例放入点击区。'}</p>
    </div>`;
  }
  function reset(screen, spec) {
    if (spec.field === 'image') screen.image = '';
    else delete screen.portrait;
    delete screen[spec.hide];
  }
  async function action(act, el) {
    if (!S.r.canWrite || S.saving) return;
    const key = el.dataset.key, spec = layers[key], d = scheme(), screen = scr();
    if (act === 'layer-reset') {
      if (current(key).local) reset(screen, spec);
      else screen[spec.hide] = true;
    } else if (act === 'layer-clear') {
      if (!await confirmDialog('清除共用' + spec.label, '跟随方案的画面将改为「' + spec.fallback + '」。单独设置的图片不受影响。', '清除共用图')) return;
      d[key] = '';
    } else {
      const all = act === 'layer-pick' && $('#bjScope', main).value === 'all';
      const overrides = d.screens.filter(s => s[spec.field] || s[spec.hide]);
      if (all && overrides.length && d.screens.length > 1 &&
          !await confirmDialog('统一更换' + spec.label, '此操作会替换本方案 ' + overrides.length + ' 张画面的独立' + spec.label + '设置，保留其他图层、按钮和剧本。', '继续选图')) return;
      const name = await pick(spec.label);
      if (!name || scheme() !== d || scr() !== screen) return;
      if (all || act === 'layer-default') {
        d[key] = name;
        if (all) for (const s of d.screens) reset(s, spec);
      } else {
        reset(screen, spec);
        screen[spec.field] = key === 'background' ? '#图片 ' + name : name;
      }
    }
    S.placing = ''; S.dirty = true; render();
  }
  // 预览与游戏都按底部居中、等比缩放后的实际图片计算点击区，不把两侧留白算进去。
  function portraitHTML(name, area) {
    const regions = scr().buttons.map((b, i) => {
      if (b.style !== 'portrait') return '';
      const size = Math.max(10, Math.min(100, Number(b.iconSize) || 80));
      const icon = b.icon ? `<img draggable="false" alt="" src="${esc(img('pictures', b.icon))}" style="width:${size}%;height:${size}%">` : '';
      return `<span class="mg-hot bj-region ${S.buttonIdx === i ? 'sel' : ''}" data-b="${i}" title="${esc(b.label)}">${icon || esc(b.label)}</span>`;
    }).join('');
    return `<div class="bj-portrait-box" style="left:${area.x - area.w / 2}%;top:${area.y - area.h / 2}%;width:${Number(area.w)}%;height:${Number(area.h)}%">
      <img class="bj-portrait" draggable="false" src="${esc(img('pictures', name))}" alt="${esc(name)}">
      <div class="bj-regions" hidden>${regions}</div></div>`;
  }
  function placeRegion(box, area, ratio) {
    const circle = area.shape === 'circle';
    const diameter = Math.min(area.w * ratio, area.h);
    box.classList.toggle('round', circle);
    Object.assign(box.style, { left: Number(area.x) + '%', top: Number(area.y) + '%',
      width: (circle ? diameter / ratio : area.w) + '%', height: (circle ? diameter : area.h) + '%' });
  }
  function fitPortrait(stage) {
    const picture = $('.bj-portrait', stage);
    if (!picture) return;
    const update = () => {
      if (!picture.isConnected || !picture.naturalWidth) return;
      const area = scheme().weak.click;
      const ratio = (picture.naturalWidth / picture.naturalHeight) / (area.w * S.screen.width / (area.h * S.screen.height));
      const frame = $('.bj-regions', stage);
      frame.style.width = Math.min(1, ratio) * 100 + '%';
      frame.style.height = Math.min(1, 1 / ratio) * 100 + '%';
      for (const el of frame.querySelectorAll('[data-b]')) {
        placeRegion(el, scr().buttons[Number(el.dataset.b)], picture.naturalWidth / picture.naturalHeight);
      }
      frame.hidden = false;
    };
    if (picture.complete) update();
    else picture.addEventListener('load', update, { once: true });
  }
  function startRegion(event, stage, shape, finish) {
    const frame = $('.bj-regions', stage);
    if (!frame || frame.hidden) return toast('请等立绘加载完成后再框选。');
    const rect = frame.getBoundingClientRect();
    const point = e => [(e.clientX - rect.left) / rect.width, (e.clientY - rect.top) / rect.height]
      .map(n => Math.round(n * 1000) / 10);
    const [x, y] = point(event);
    if (x < 0 || x > 100 || y < 0 || y > 100) return toast('请从立绘图片内开始拖动。');
    event.preventDefault();
    const box = document.createElement('span');
    box.className = 'mg-hot bj-region sel';
    frame.appendChild(box);
    const update = e => {
      const [ex, ey] = point(e).map(n => Math.min(100, Math.max(0, n)));
      const area = { x: (x + ex) / 2, y: (y + ey) / 2, w: Math.abs(ex - x), h: Math.abs(ey - y) };
      for (const k of Object.keys(area)) area[k] = Number(area[k].toFixed(2));
      area.shape = shape;
      placeRegion(box, area, rect.width / rect.height);
      return area;
    };
    update(event);
    stage.setPointerCapture(event.pointerId);
    stage.onpointermove = e => { if (e.pointerId === event.pointerId) update(e); };
    stage.onpointerup = stage.onpointercancel = stage.onlostpointercapture = e => {
      if (e.pointerId !== event.pointerId) return;
      stage.onpointermove = stage.onpointerup = stage.onpointercancel = stage.onlostpointercapture = null;
      box.remove();
      if (e.type !== 'pointerup') return;
      const area = update(e);
      if (area.w < 1 || area.h < 1) return toast('请按住鼠标拖出一个区域。');
      finish(area);
    };
  }
  return { current, controls, pick, action, portraitHTML, fitPortrait, startRegion };
}
