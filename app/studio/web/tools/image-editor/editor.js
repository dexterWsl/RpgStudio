'use strict';

function editImportedImage({ url, name, onImported }) {
  return openDialog(`<header><h3>处理 CG</h3><button type="button" class="small quiet" data-close-editor>关闭</button></header>
    <div class="dbody"><div class="image-edit-host"></div></div>`, (dialog, done) => {
    dialog.classList.add('dlg-image-tool');
    const panel = $('.image-edit-host', dialog), close = $('[data-close-editor]', dialog);
    close.onclick = () => done(null);
    dialog.addEventListener('cancel', event => { if (close.disabled) event.preventDefault(); });
    dialog.addEventListener('click', event => { if (event.target === dialog && close.disabled) event.stopImmediatePropagation(); }, true);
    mountImageEditor(panel, {
      url, name, busy: value => { close.disabled = value; },
      imported: asset => { onImported(asset); done(asset); },
    });
  });
}

function mountImageEditor(box, options = {}) {
  const limit = 4096;
  let source = null, drag = null, request = 0, writing = false;
  let width = 1104, height = 621, zoom = 1, x = 0, y = 0;
  box.innerHTML = `<div class="image-tool">
    <div class="material-tool-bar">
      ${options.url ? '' : '<button type="button" data-open-files>打开图片</button><input type="file" accept="image/*" hidden>'}
      <label>宽 <input id="imageToolWidth" type="number" min="1" max="${limit}" value="${width}"></label>
      <label>高 <input id="imageToolHeight" type="number" min="1" max="${limit}" value="${height}"></label>
      <label>背景 <select id="imageToolBackground"><option value="">透明</option><option value="#fff">白色</option><option value="#000">黑色</option></select></label>
      <label><input id="imageToolGuides" type="checkbox"> 参考线</label>
    </div>
    <div class="material-tool-bar">
      <button type="button" data-frame="fit">适应画面</button><button type="button" data-frame="fill">铺满画面</button>
      <button type="button" data-frame="actual">原大小</button><button type="button" data-frame="center">居中</button>
      <label>缩放 % <input type="number" id="imageToolScale" min="1" max="16000" step="any" value="100"></label>
      <label>左 <input type="number" id="imageToolX" step="any" value="0"></label>
      <label>上 <input type="number" id="imageToolY" step="any" value="0"></label>
    </div>
    <div class="image-tool-preview">
      <div class="image-tool-frame"><canvas id="imageToolCanvas" aria-label="改图预览"></canvas><div class="image-tool-guides" hidden></div></div>
    </div>
    <div class="dim" id="imageToolHint" role="status"></div>
    <div class="material-tool-bar">
      <label class="material-tool-name">保存名称 <input id="imageToolName" value="${esc(options.name || '')}" maxlength="150"></label>
      <button type="button" id="imageToolDownload">下载 PNG</button>
      <button type="button" class="primary" id="imageToolImport">导入游戏</button>
    </div>
    <div id="imageToolError" role="alert"></div>
  </div>`;
  const [cv, w, h, scale, left, top, bg, guides, name, save, download, hint, err] =
    ['Canvas', 'Width', 'Height', 'Scale', 'X', 'Y', 'Background', 'Guides', 'Name', 'Import', 'Download', 'Hint', 'Error'].map(key => $('#imageTool' + key, box));
  const frame = $('.image-tool-frame', box);
  const ctx = cv.getContext('2d');
  const report = error => { err.textContent = error?.message || ''; };
  function draw() {
    if (cv.width !== width || cv.height !== height) { cv.width = width; cv.height = height; }
    frame.style.setProperty('--image-width', width + 'px');
    frame.style.aspectRatio = width + ' / ' + height;
    ctx.clearRect(0, 0, width, height);
    if (bg.value) { ctx.fillStyle = bg.value; ctx.fillRect(0, 0, width, height); }
    if (source) ctx.drawImage(source, x, y, source.width * zoom, source.height * zoom);
    scale.value = Math.round(zoom * 10000) / 100;
    left.value = Math.round(x * 100) / 100;
    top.value = Math.round(y * 100) / 100;
    hint.textContent = source ? `原图 ${source.width} × ${source.height}，输出 ${width} × ${height}。拖动摆放，滚轮缩放。` : '打开或拖入一张图片开始。';
    download.disabled = !source || writing;
    save.disabled = !source || writing || !S.project;
  }
  const center = () => {
    x = (width - source.width * zoom) / 2;
    y = (height - source.height * zoom) / 2;
  };
  function fit(mode) {
    if (!source) return;
    const wScale = width / source.width, hScale = height / source.height;
    if (mode === 'fit') zoom = Math.min(wScale, hScale);
    if (mode === 'fill') zoom = Math.max(wScale, hScale);
    if (mode === 'actual') zoom = 1;
    center();
    draw();
  }
  async function load(read, filename) {
    if (writing) return;
    const id = ++request;
    report();
    try {
      const next = await createImageBitmap(await read());
      if (id !== request || !box.isConnected) { next.close(); return; }
      source?.close();
      source = next;
      name.value = filename;
      fit('fit');
    } catch (error) {
      if (id === request) report(error);
    }
  }
  $$('[data-frame]', box).forEach(button => button.onclick = () => fit(button.dataset.frame));
  [w, h].forEach(input => input.onchange = () => {
    if (w.validity.valid && h.validity.valid && w.value && h.value) {
      width = w.valueAsNumber;
      height = h.valueAsNumber;
      draw();
    } else {
      w.value = width;
      h.value = height;
    }
  });
  scale.onchange = () => { if (scale.validity.valid && scale.value) zoom = scale.valueAsNumber / 100; draw(); };
  left.onchange = () => { if (Number.isFinite(left.valueAsNumber)) x = left.valueAsNumber; draw(); };
  top.onchange = () => { if (Number.isFinite(top.valueAsNumber)) y = top.valueAsNumber; draw(); };
  bg.onchange = draw;
  guides.onchange = () => { $('.image-tool-guides', box).hidden = !guides.checked; };
  const point = event => {
    const rect = cv.getBoundingClientRect();
    return [(event.clientX - rect.left) * width / rect.width, (event.clientY - rect.top) * height / rect.height];
  };
  cv.onpointerdown = event => {
    if (!source || event.button !== 0) return;
    const [px, py] = point(event);
    drag = { id: event.pointerId, x: px - x, y: py - y };
    cv.setPointerCapture(event.pointerId);
  };
  cv.onpointermove = event => {
    if (drag?.id !== event.pointerId) return;
    const [px, py] = point(event);
    x = px - drag.x;
    y = py - drag.y;
    draw();
  };
  cv.onlostpointercapture = () => { drag = null; };
  cv.addEventListener('wheel', event => {
    if (!source) return;
    event.preventDefault();
    const [px, py] = point(event), next = Math.max(Math.min(0.01, zoom), Math.min(Math.max(160, zoom), zoom * (event.deltaY < 0 ? 1.1 : 1 / 1.1)));
    x = px - (px - x) * next / zoom;
    y = py - (py - y) * next / zoom;
    zoom = next;
    draw();
  }, { passive: false });
  download.onclick = async () => {
    try { downloadToolImage(await toolPng(cv), name.value.trim() || '改图'); }
    catch (error) { report(error); }
  };
  save.onclick = async () => {
    const target = name.value.trim();
    if (!target) { name.focus(); return; }
    report();
    writing = true;
    options.busy?.(true);
    draw();
    try {
      const asset = await importImage(await toolPng(cv), 'pictures', target);
      toast(`已导入「${asset}」`);
      options.imported?.(asset);
    } catch (error) { report(error); }
    finally {
      writing = false;
      options.busy?.(false);
      draw();
    }
  };
  draw();
  if (options.url) load(async () => {
    const response = await fetch(options.url);
    if (!response.ok) throw new Error('无法读取暂存的图片');
    return response.blob();
  }, options.name);
  else bindToolFiles(box, ([file]) => load(() => file, file.name.replace(/\.[^.]+$/, '')));
}
