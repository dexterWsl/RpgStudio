'use strict';

const TILE_MAKER_SIZE = 48;
const TILE_MAKER_PAGES = [['A5', 4, 8], ['B', 5, 16], ['C', 6, 16], ['D', 7, 16], ['E', 8, 16]];

function tilesetMakerHelp() {
  return `<details class="card material-tool-help"><summary>图块集制作教程</summary>
    <ol>
      <li>打开「制作图块集」，导入桌椅、食物等带透明背景的小图。</li>
      <li>普通地面用 A5，装饰用 B–E。选一张小图再点格子摆放，或者点「自动排版」。一格是 48 × 48 像素，较大的图片可以占多格。</li>
      <li>B 页左上角留空。A5 输出 384 × 768，B–E 输出 768 × 768。水面、墙体等 A1–A4 自动元件使用各自的专用排版。</li>
      <li>「下载本页 PNG」可以带走素材图，「导入并创建图块集」会把已排好的页导入当前游戏。打开新图块集设置通行，回地图右侧选择这套图块。</li>
    </ol>
  </details>`;
}

function mountTilesetMaker(box) {
  const pages = TILE_MAKER_PAGES.map(([label, slot, cols]) => ({ label, slot, cols, pieces: [], revision: 0, imported: null }));
  const sources = [];
  let page = pages[1], selected = null, erase = false, loading = false, saving = false;
  box.innerHTML = `${tilesetMakerHelp()}
    <div id="tileMakerEditing">
      <div class="material-tool-bar">
        <button type="button" data-open-files>添加图片</button><input type="file" accept="image/*" multiple hidden>
        <button type="button" id="tileMakerArrange">自动排版</button>
        <button type="button" id="tileMakerErase" aria-pressed="false">擦除</button>
        <div class="seg" id="tileMakerTabs" aria-label="素材页">${pages.map(p => `<button type="button" data-tile-page="${p.slot}">${p.label}</button>`).join('')}</div>
      </div>
      <div class="tile-maker">
        <div class="tile-maker-scroll"><div class="tile-maker-board">
          <canvas id="tileMakerCanvas" aria-label="图块排版预览"></canvas><div class="tile-maker-grid" aria-hidden="true"></div>
        </div></div>
        <div class="card tile-maker-sources"><h2>待排版图片</h2><div id="tileMakerSources"></div></div>
      </div>
    </div>
    <div class="dim" id="tileMakerHint" role="status"></div>
    <div class="material-tool-bar">
      <label class="material-tool-name">图块集名称 <input id="tileMakerName" maxlength="40"></label>
      <button type="button" id="tileMakerDownload">下载本页 PNG</button>
      <button type="button" class="primary" id="tileMakerSave">导入并创建图块集</button>
    </div>
    <div id="tileMakerResult" role="status"></div><div id="tileMakerError" role="alert"></div>`;
  const [cv, list, hint, err, result, name, download, save, arrange, eraser, editing] =
    ['Canvas', 'Sources', 'Hint', 'Error', 'Result', 'Name', 'Download', 'Save', 'Arrange', 'Erase', 'Editing'].map(key => $('#tileMaker' + key, box));
  const board = $('.tile-maker-board', box), ctx = cv.getContext('2d'), size = TILE_MAKER_SIZE;
  const tabs = $$('[data-tile-page]', box);
  const report = message => { err.textContent = message || ''; };
  function drawSources() {
    list.replaceChildren();
    for (const source of sources) {
      const button = document.createElement('button'), thumb = document.createElement('canvas'), label = document.createElement('span');
      button.type = 'button';
      button.title = source.name;
      button.setAttribute('aria-pressed', String(source === selected && !erase));
      thumb.width = thumb.height = 48;
      const scale = Math.min(48 / source.bitmap.width, 48 / source.bitmap.height, 1);
      thumb.getContext('2d').drawImage(source.bitmap, 0, 0, source.bitmap.width * scale, source.bitmap.height * scale);
      label.textContent = source.name;
      button.append(thumb, label);
      button.onclick = () => { selected = source; erase = false; drawSources(); draw(); };
      list.appendChild(button);
    }
    if (!sources.length) list.textContent = '可一次选中多张图片，也可以拖到这里。';
  }
  function paint(canvas, current) {
    canvas.width = current.cols * size;
    canvas.height = 16 * size;
    const context = canvas.getContext('2d');
    context.imageSmoothingEnabled = false;
    for (const { source, x, y } of current.pieces) context.drawImage(source.bitmap, x * size, y * size);
  }
  function draw() {
    paint(cv, page);
    board.style.setProperty('--tile-columns', page.cols);
    board.style.width = cv.width + 'px';
    board.dataset.reserve = String(page.label === 'B');
    tabs.forEach(tab => tab.classList.toggle('on', Number(tab.dataset.tilePage) === page.slot));
    eraser.setAttribute('aria-pressed', String(erase));
    hint.textContent = loading ? '正在读取图片…' : `${page.label} 页 · ${cv.width} × ${cv.height} · ${page.pieces.length} 张${erase ? '。点击已摆放的图片可擦除。' : selected ? '。点击格子放置「' + selected.name + '」。' : ''}`;
    arrange.disabled = loading || !sources.length;
    download.disabled = !page.pieces.length || saving;
    save.disabled = loading || saving || !S.project || !pages.some(p => p.pieces.length);
    editing.inert = saving;
  }
  function canPlace(source, x, y) {
    if (x + source.w > page.cols || y + source.h > 16 || (page.label === 'B' && x === 0 && y === 0)) return false;
    return !page.pieces.some(p => x < p.x + p.source.w && x + source.w > p.x && y < p.y + p.source.h && y + source.h > p.y);
  }
  function changed() { page.revision++; result.replaceChildren(); draw(); }
  cv.onclick = event => {
    const rect = cv.getBoundingClientRect();
    const x = Math.floor((event.clientX - rect.left) * page.cols / rect.width);
    const y = Math.floor((event.clientY - rect.top) * 16 / rect.height);
    if (x < 0 || y < 0 || x >= page.cols || y >= 16) return;
    if (erase) {
      const index = page.pieces.findIndex(p => x >= p.x && y >= p.y && x < p.x + p.source.w && y < p.y + p.source.h);
      if (index >= 0) { page.pieces.splice(index, 1); report(); changed(); }
      return;
    }
    if (!selected) return;
    if (!canPlace(selected, x, y)) { report('这张图放不下。请选择空白区域，B 页左上角需留空。'); return; }
    page.pieces.push({ source: selected, x, y });
    report();
    changed();
  };
  tabs.forEach(tab => tab.onclick = () => {
    page = pages.find(p => p.slot === Number(tab.dataset.tilePage));
    report();
    draw();
  });
  eraser.onclick = () => { erase = !erase; drawSources(); draw(); };
  arrange.onclick = () => {
    const placed = new Set(page.pieces.map(p => p.source));
    let skipped = 0, added = 0;
    for (const source of sources) {
      if (placed.has(source)) continue;
      const index = Array.from({ length: page.cols * 16 }, (_, i) => i).find(i => canPlace(source, i % page.cols, Math.floor(i / page.cols)));
      if (index === undefined) { skipped++; continue; }
      page.pieces.push({ source, x: index % page.cols, y: Math.floor(index / page.cols) });
      added++;
    }
    report(skipped ? `${skipped} 张图片放不下，可以换一个素材页继续排版。` : '');
    if (added) changed();
  };
  bindToolFiles(box, async files => {
    if (loading || saving) return;
    loading = true;
    draw();
    let skipped = 0;
    for (const file of files) {
      try {
        const bitmap = await createImageBitmap(file);
        if (!box.isConnected) { bitmap.close(); return; }
        if (bitmap.width > 16 * size || bitmap.height > 16 * size) { bitmap.close(); skipped++; continue; }
        sources.push({ bitmap, name: file.name, w: Math.ceil(bitmap.width / size), h: Math.ceil(bitmap.height / size) });
      } catch { skipped++; }
    }
    loading = false;
    selected ||= sources[0] || null;
    report(skipped ? `${skipped} 张图片无法读取或超过 768 × 768。` : '');
    drawSources();
    draw();
  });
  download.onclick = async () => {
    try { downloadToolImage(await toolPng(cv), (name.value.trim() || '图块集') + '_' + page.label); }
    catch (error) { report(error.message); }
  };
  let saved = null;
  name.oninput = () => { result.replaceChildren(); };
  save.onclick = async () => {
    const title = name.value.trim();
    if (!title) { name.focus(); report('请填写图块集名称。'); return; }
    const projectKey = S.project.projectKey;
    const signature = JSON.stringify([projectKey, title, ...pages.map(p => p.revision)]);
    if (saved?.signature === signature) { showSet(saved.id); return; }
    saving = name.disabled = true;
    report();
    result.textContent = '正在导入素材…';
    draw();
    try {
      const canvas = document.createElement('canvas'), names = Array(9).fill('');
      const fileBase = title.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/\.{2,}/g, '.').replace(/[ .]+$/, '') || '图块集';
      for (const current of pages.filter(p => p.pieces.length)) {
        const key = JSON.stringify([projectKey, title, current.revision]);
        if (current.imported?.key !== key) {
          paint(canvas, current);
          current.imported = { key, file: await importImage(await toolPng(canvas), 'tilesets', fileBase + '_' + current.label) };
        }
        names[current.slot] = current.imported.file;
      }
      const { id } = await api('tileset/save', { name: title, names });
      saved = { signature, id };
      showSet(id);
    } catch (error) { result.replaceChildren(); report(error.message); }
    finally { saving = name.disabled = false; draw(); }
  };
  function showSet(id) {
    const link = document.createElement('a');
    link.href = '#/tilesets/' + id;
    link.textContent = '打开图块集设置通行';
    result.replaceChildren('已创建图块集。', link);
  }
  drawSources();
  draw();
}
