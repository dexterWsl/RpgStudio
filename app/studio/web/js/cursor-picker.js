'use strict';
// 共用鼠标形状（光标）预览、卡片选择器与自定义光标热点标定器
// 复用 /studio/game-config-runtime.js 中的 RpgStudioCursorShared，保证工作台试手感与游戏内 100% 一致
const CURSOR_BUILTIN_LABELS = {
  '': '跟随默认 / 自动识别',
  default: '默认箭头',
  pointer: '小手点击',
  crosshair: '十字准星',
  none: '隐藏光标',
  'preset:talk': '对话气泡',
  'preset:inspect': '放大镜调查',
  'preset:pickup': '小手拾取',
  'preset:door': '出入口 / 前往',
  'preset:battle': '战斗交锋',
  'preset:locked': '锁定 / 禁止',
};

const CURSOR_CSS_PREVIEW_SVG = {
  default: '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"><path d="M5 3l12 10-5 .8 2.6 5.4-2.3 1.1-2.6-5.4-3.7 3.1z" fill="#f8fafc" stroke="#1e293b" stroke-width="1.6" stroke-linejoin="round"/></svg>',
  pointer: '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"><path d="M9 4a1.5 1.5 0 0 1 3 0v5h.8V6.5a1.4 1.4 0 0 1 2.8 0V9h.8V7.5a1.3 1.3 0 0 1 2.6 0v6c0 3.8-2.6 6.5-6.2 6.5h-1.8c-2.6 0-4.4-1.7-5.6-4.1L3.6 12a1.4 1.4 0 0 1 2.4-1.5L9 13.5V4z" fill="#f8fafc" stroke="#1e293b" stroke-width="1.5" stroke-linejoin="round"/></svg>',
  crosshair: '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"><circle cx="12" cy="12" r="5" fill="none" stroke="#93c5fd" stroke-width="1.8"/><path d="M12 2v5m0 10v5M2 12h5m10 0h5" stroke="#f8fafc" stroke-width="1.8" stroke-linecap="round"/></svg>',
  none: '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8" fill="none" stroke="#94a3b8" stroke-width="1.7" stroke-dasharray="3 2"/><path d="M6.5 6.5l11 11" stroke="#f87171" stroke-width="2" stroke-linecap="round"/></svg>',
};

function cursorFindOption(val, options) {
  if (!val) return null;
  const list = (options && (options.all || options.customs || options)) || [];
  return Array.isArray(list) ? list.find(x => x && x.id === val) : null;
}

function cursorLabel(val, options, emptyLabel = '自动 / 默认') {
  if (!val) return emptyLabel;
  const found = cursorFindOption(val, options);
  if (found && found.label) return found.label;
  return CURSOR_BUILTIN_LABELS[val] || val;
}

function cursorCssForPreview(val, options) {
  if (!val || val === 'default') return 'default';
  if (val === 'pointer' || val === 'crosshair' || val === 'none') return val;
  if (window.RpgStudioCursorShared && window.RpgStudioCursorShared.PRESET_SVGS[val]) {
    return window.RpgStudioCursorShared.presetCssCursor(val);
  }
  const found = cursorFindOption(val, options);
  if (found && found.image) {
    const url = img('system', found.image);
    return `url("${url}") ${Number(found.hotX) || 0} ${Number(found.hotY) || 0}, auto`;
  }
  return 'default';
}

function cursorThumbHtml(val, options, size = 22) {
  if (!val) {
    return `<span class="cur-thumb cur-auto" style="width:${size}px;height:${size}px" title="跟随上级或自动识别">✦</span>`;
  }
  const shared = window.RpgStudioCursorShared;
  if (shared && shared.PRESET_SVGS[val]) {
    const src = shared.svgDataUrl(shared.PRESET_SVGS[val].svg);
    return `<img class="cur-thumb" src="${src}" width="${size}" height="${size}" alt="">`;
  }
  if (CURSOR_CSS_PREVIEW_SVG[val]) {
    const src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(CURSOR_CSS_PREVIEW_SVG[val]);
    return `<img class="cur-thumb" src="${src}" width="${size}" height="${size}" alt="">`;
  }
  const found = cursorFindOption(val, options);
  if (found && found.image) {
    return `<img class="cur-thumb" src="${img('system', found.image)}" width="${size}" height="${size}" alt="">`;
  }
  return `<span class="cur-thumb cur-auto" style="width:${size}px;height:${size}px">?</span>`;
}

async function fetchCursorOptions() {
  const r = await api('system/cursors');
  return r.options || { presets: [], customs: [], all: [] };
}

// 通用鼠标形状选择弹窗：鼠标移到任意卡片上即可立刻试手感！
function cursorPickerDialog({ title = '选择鼠标形状', current = '', options, allowEmpty = true, emptyLabel = '跟随默认 / 自动识别', showApplyAll = false } = {}) {
  const presets = (options && options.presets) || Object.keys(CURSOR_BUILTIN_LABELS).filter(Boolean).map(id => ({ id, label: CURSOR_BUILTIN_LABELS[id] }));
  const customs = (options && options.customs) || [];
  let chosen = current || '';
  const card = (id, label, sub = '') => {
    const css = cursorCssForPreview(id, options);
    return `<button type="button" class="cur-card ${chosen === id ? 'on' : ''}" data-cur-id="${esc(id)}" style="cursor:${esc(css)}" title="把鼠标移到这里即可预览实际光标手感">
      ${cursorThumbHtml(id, options, 28)}
      <span class="cur-name">${esc(label)}</span>
      ${sub ? `<small class="faint">${esc(sub)}</small>` : ''}
    </button>`;
  };
  return openDialog(`<header><h3>${esc(title)}</h3><button type="button" class="quiet small" data-x>关闭</button></header>
    <div class="dbody cur-picker-body">
      <div class="fnote" style="margin-top:0">把鼠标悬停在下方任意卡片上，即可直接体验对应的光标形状。</div>
      ${allowEmpty ? `<div class="cur-grid" style="margin-bottom:10px">${card('', emptyLabel, '按全局规则或素材继承')}</div>` : ''}
      <div class="cur-sec-title">内置预设形状</div>
      <div class="cur-grid">${presets.map(p => card(p.id, p.label)).join('')}</div>
      <div class="cur-sec-title" style="display:flex;align-items:center;gap:8px">
        <span>本工程自定义光标图（${customs.length}）</span>
        <a class="linkbtn" href="#/system" data-jump-sys style="font-size:12px">去「游戏设置」上传或调整热点 →</a>
      </div>
      ${customs.length
        ? `<div class="cur-grid">${customs.map(c => card(c.id, c.label, `${c.size}px · 热点 ${c.hotX},${c.hotY}`)).join('')}</div>`
        : '<div class="faint" style="font-size:12.5px;padding:6px 0">还没有上传自定义光标图片；你可以在「游戏设置 → 鼠标与操控」上传透明 PNG 图片作为专属鼠标。</div>'}
      ${showApplyAll ? `<label class="switch" style="margin-top:12px"><input type="checkbox" id="curApplyAll"><span>同时应用到这个事件的所有页</span></label>` : ''}
    </div>
    <footer><span class="sp"></span><button type="button" data-x>取消</button><button type="button" class="primary" data-ok>确定</button></footer>`, (d, done) => {
    $$('[data-x]', d).forEach(b => b.onclick = () => done(null));
    const jump = $('[data-jump-sys]', d);
    if (jump) jump.onclick = () => done(null);
    $$('[data-cur-id]', d).forEach(btn => {
      btn.onclick = () => {
        chosen = btn.dataset.curId;
        $$('[data-cur-id]', d).forEach(x => x.classList.toggle('on', x === btn));
      };
      btn.ondblclick = () => {
        chosen = btn.dataset.curId;
        done({ cursor: chosen, all: !!$('#curApplyAll', d)?.checked });
      };
    });
    $('[data-ok]', d).onclick = () => done({ cursor: chosen, all: !!$('#curApplyAll', d)?.checked });
  });
}

// 自定义光标热点与尺寸可视化标定弹窗（棋盘格点击设尖端热点 + 实时手感测试区！）
function cursorHotspotDialog(spec) {
  let name = spec.name || spec.id;
  let size = Math.max(16, Math.min(64, Number(spec.size) || 32));
  let hotX = Math.max(0, Math.min(size - 1, Number(spec.hotX) || 0));
  let hotY = Math.max(0, Math.min(size - 1, Number(spec.hotY) || 0));
  const imgUrl = img('system', spec.image);
  return openDialog(`<header><h3>调整自定义光标：${esc(spec.name || spec.id)}</h3><button type="button" class="quiet small" data-x>关闭</button></header>
    <div class="dbody">
      <div class="fgrid">
        <label for="chName">光标名称</label><input id="chName" maxlength="40" value="${esc(name)}">
        <label for="chSize">显示大小</label>
        <div class="folder-input"><input id="chSize" type="range" min="16" max="64" step="2" value="${size}"><span class="num" id="chSizeVal" style="width:48px">${size}px</span></div>
        <label>热点坐标</label>
        <div class="folder-input">
          <span class="dim">X</span><input id="chHotX" type="number" min="0" max="${size - 1}" value="${hotX}" style="width:74px">
          <span class="dim">Y</span><input id="chHotY" type="number" min="0" max="${size - 1}" value="${hotY}" style="width:74px">
          <button type="button" class="quiet small" id="chTopLeft">左上尖端 (0,0)</button>
          <button type="button" class="quiet small" id="chCenter">中心点</button>
        </div>
      </div>
      <div class="cur-hot-wrap">
        <div>
          <div class="faint" style="margin-bottom:6px;font-size:12px">在下方放大预览图上点击设定鼠标点击尖端（红色十字）：</div>
          <div class="cur-hot-stage" id="chStage" title="点击设定热点位置">
            <img src="${imgUrl}" alt="" draggable="false">
            <span class="cur-hot-dot" id="chDot"></span>
          </div>
        </div>
        <div class="cur-hot-test" id="chTest">
          <b>实时手感测试区</b>
          <span class="faint">把鼠标移进这里试试大小与点击点准不准</span>
        </div>
      </div>
    </div>
    <footer><span class="sp"></span><button type="button" data-x>取消</button><button type="button" class="primary" data-ok>保存</button></footer>`, (d, done) => {
    const stage = $('#chStage', d), dot = $('#chDot', d), test = $('#chTest', d);
    const szInp = $('#chSize', d), hxInp = $('#chHotX', d), hyInp = $('#chHotY', d);
    let loadedImg = null;
    const im = new Image();
    im.onload = () => { loadedImg = im; sync(); };
    im.src = imgUrl;

    const sync = () => {
      size = Math.max(16, Math.min(64, Number(szInp.value) || 32));
      hxInp.max = String(size - 1); hyInp.max = String(size - 1);
      hotX = Math.max(0, Math.min(size - 1, Number(hxInp.value) || 0));
      hotY = Math.max(0, Math.min(size - 1, Number(hyInp.value) || 0));
      hxInp.value = String(hotX); hyInp.value = String(hotY);
      $('#chSizeVal', d).textContent = size + 'px';
      dot.style.left = ((hotX + 0.5) / size * 100) + '%';
      dot.style.top = ((hotY + 0.5) / size * 100) + '%';
      if (loadedImg) {
        const cv = document.createElement('canvas');
        cv.width = size; cv.height = size;
        const ctx = cv.getContext('2d');
        const scale = Math.min(size / loadedImg.naturalWidth, size / loadedImg.naturalHeight);
        const dw = Math.max(1, Math.round(loadedImg.naturalWidth * scale));
        const dh = Math.max(1, Math.round(loadedImg.naturalHeight * scale));
        ctx.drawImage(loadedImg, 0, 0, dw, dh);
        test.style.cursor = `url("${cv.toDataURL('image/png')}") ${hotX} ${hotY}, auto`;
      }
    };
    stage.onclick = e => {
      const rect = stage.getBoundingClientRect();
      const rx = Math.max(0, Math.min(0.999, (e.clientX - rect.left) / rect.width));
      const ry = Math.max(0, Math.min(0.999, (e.clientY - rect.top) / rect.height));
      hxInp.value = String(Math.floor(rx * size));
      hyInp.value = String(Math.floor(ry * size));
      sync();
    };
    szInp.oninput = sync;
    hxInp.oninput = sync;
    hyInp.oninput = sync;
    $('#chTopLeft', d).onclick = () => { hxInp.value = '0'; hyInp.value = '0'; sync(); };
    $('#chCenter', d).onclick = () => { hxInp.value = String(Math.floor(size / 2)); hyInp.value = String(Math.floor(size / 2)); sync(); };
    sync();
    $$('[data-x]', d).forEach(b => b.onclick = () => done(null));
    $('[data-ok]', d).onclick = () => done({
      ...spec,
      name: $('#chName', d).value.trim() || spec.id,
      size,
      hotX,
      hotY,
    });
  });
}
