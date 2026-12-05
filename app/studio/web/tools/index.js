'use strict';

const toolPng = canvas => new Promise((resolve, reject) => {
  canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('无法生成 PNG')), 'image/png');
});

function downloadToolImage(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name.replace(/[\\/]/g, '_') + '.png';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function bindToolFiles(box, onFiles) {
  const input = $('input[type="file"]', box);
  $('[data-open-files]', box).onclick = () => input.click();
  input.onchange = () => {
    const files = [...input.files];
    input.value = '';
    if (files.length) onFiles(files);
  };
  box.ondragover = e => { if (e.dataTransfer.types.includes('Files')) e.preventDefault(); };
  box.ondrop = e => {
    if (!e.dataTransfer.files.length) return;
    e.preventDefault();
    onFiles([...e.dataTransfer.files]);
  };
}

function viewTools(main, tool) {
  const title = { image: '改图', tileset: '制作图块集' }[tool];
  main.innerHTML = `<div class="page wide">
    ${title ? '<div class="crumbs"><a href="#/tools">工具</a><span>›</span></div>' : ''}
    <div class="titlebar"><h1>${title || '工具'}</h1></div>
    <div id="materialTool"></div>
  </div>`;
  const box = $('#materialTool', main);
  if (tool === 'image') mountImageEditor(box);
  else if (tool === 'tileset') mountTilesetMaker(box);
  else box.innerHTML = `<div class="material-tools">
    <a class="card" href="#/tools/image"><h2>改图</h2><p class="dim">摆放、缩放和裁切 CG 或立绘。可以下载 PNG，也可以直接导入当前游戏。</p></a>
    <a class="card" href="#/tools/tileset"><h2>制作图块集</h2><p class="dim">把桌椅、食物等小图排到格子里，制作 A5 和 B–E 页。</p></a>
  </div>`;
}
