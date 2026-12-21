'use strict';

const customMenuTypes = { button: '按钮', label: '文字 / 变量', image: '图片', list: '条目列表' };
const customMenuActions = { native: '打开原生功能', page: '打开自定义页面', script: '执行写法', back: '返回上一页' };
const customMenuOptions = (entries, selected) => entries.map(([id, name]) =>
  `<option value="${esc(id)}"${String(id) === String(selected) ? ' selected' : ''}>${esc(name)}</option>`).join('');
const customMenuDataOptions = (rows, id, label) => customMenuOptions([[0, label], ...rows.map(row => [row.id, row.name ? `${row.name}（${row.id}）` : `#${row.id}`])], id);

function customMenuRuleText(rule, tables) {
  if (!rule) return '始终';
  const lookup = rule.kind === 'switch' ? tables.switches : tables.variables;
  const name = lookup.find(row => row.id === rule.id)?.name || '#' + rule.id;
  return rule.kind === 'switch' ? `${name} ${rule.on ? '开' : '关'}` : `${name} ${rule.op} ${rule.value}`;
}

function editCustomMenuRule(title, rule, tables) {
  return openDialog(`<header><h3>${esc(title)}</h3><button class="quiet small" data-x>关闭</button></header>
    <form><div class="dbody fgrid"><label for="cmRuleType">使用</label><select id="cmRuleType">${customMenuOptions([['none', '始终'], ['switch', '开关'], ['var', '变量']], rule?.kind || 'none')}</select>
    <label for="cmRuleId" data-rule-field>数据</label><select id="cmRuleId" data-rule-field></select>
    <label for="cmRuleOn" data-rule-switch>状态</label><select id="cmRuleOn" data-rule-switch>${customMenuOptions([[1, '开'], [0, '关']], rule?.on === false ? 0 : 1)}</select>
    <label for="cmRuleOp" data-rule-var>比较</label><select id="cmRuleOp" data-rule-var>${customMenuOptions(tables.operators.map(op => [op, op]), rule?.op || '>=')}</select>
    <label for="cmRuleNum" data-rule-var>比较值</label><input type="number" step="1" id="cmRuleNum" value="${esc(rule?.value ?? 1)}" data-rule-var></div>
    <footer><output class="err" aria-live="polite"></output><span class="sp"></span><button type="button" data-x>取消</button><button class="primary">确定</button></footer></form>`, (dialog, done) => {
    const type = $('#cmRuleType', dialog), id = $('#cmRuleId', dialog), form = $('form', dialog);
    function update() {
      $$('[data-rule-field]', dialog).forEach(node => { node.hidden = type.value === 'none'; });
      $$('[data-rule-switch]', dialog).forEach(node => { node.hidden = type.value !== 'switch'; });
      $$('[data-rule-var]', dialog).forEach(node => { node.hidden = type.value !== 'var'; });
      id.innerHTML = customMenuDataOptions(type.value === 'switch' ? tables.switches : tables.variables, type.value === rule?.kind ? rule.id : 0, '选择数据');
    }
    type.onchange = update;
    update();
    form.onsubmit = event => {
      event.preventDefault();
      if (type.value === 'none') { done({ rule: null }); return; }
      if (!Number(id.value)) { $('output', form).textContent = '请选择数据'; return; }
      const value = $('#cmRuleNum', dialog).valueAsNumber;
      if (type.value === 'var' && !Number.isSafeInteger(value)) { $('output', form).textContent = '请输入整数'; return; }
      done({ rule: type.value === 'switch' ? { kind: 'switch', id: Number(id.value), on: $('#cmRuleOn', dialog).value === '1' } :
        { kind: 'var', id: Number(id.value), op: $('#cmRuleOp', dialog).value, value } });
    };
    $$('[data-x]', dialog).forEach(button => { button.onclick = () => done(null); });
  });
}

function editCustomMenuEntry(entry, tables) {
  const draft = { text: '', detail: '', image: '', condition: null, ...entry };
  return openDialog(`<header><h3>${entry ? '编辑条目' : '添加条目'}</h3><button class="quiet small" data-x>关闭</button></header>
    <form><div class="dbody cm-entry-form"><label>条目名称 <input required maxlength="100" data-entry-name value="${esc(draft.text)}"></label>
    <label>详情 <textarea maxlength="1500" rows="4" data-entry-detail>${esc(draft.detail)}</textarea></label>
    <div class="edit-section"><button type="button" data-entry-image>选择图片</button><button type="button" data-entry-clear>清除</button><span class="dim" data-entry-picture></span></div>
    <div class="edit-section"><button type="button" data-entry-rule>解锁条件</button><span class="dim" data-entry-condition></span></div></div>
    <footer><span class="sp"></span><button type="button" data-x>取消</button><button class="primary">确定</button></footer></form>`, (dialog, done) => {
    function display() {
      $('[data-entry-picture]', dialog).textContent = draft.image || '未选图片';
      $('[data-entry-condition]', dialog).textContent = customMenuRuleText(draft.condition, tables);
    }
    $('[data-entry-image]', dialog).onclick = async () => {
      const image = await pickPictureDialog('选择条目图片');
      if (image) { draft.image = image; display(); }
    };
    $('[data-entry-clear]', dialog).onclick = () => { draft.image = ''; display(); };
    $('[data-entry-rule]', dialog).onclick = async () => {
      const change = await editCustomMenuRule('条目解锁条件', draft.condition, tables);
      if (change) { draft.condition = change.rule; display(); }
    };
    $('form', dialog).onsubmit = event => {
      event.preventDefault();
      draft.text = $('[data-entry-name]', dialog).value.trim();
      draft.detail = $('[data-entry-detail]', dialog).value.trim();
      if (draft.text) done(draft);
    };
    $$('[data-x]', dialog).forEach(button => { button.onclick = () => done(null); });
    display();
  });
}

async function viewCustomMenu(main) {
  const tables = await api('plugin/custom-menu');
  if (route().name !== 'plugins' || route().a !== 'market' || route().b !== 'RpgStudio_CustomMenu') return;
  const header = `<div class="crumbs"><a href="${pluginHref('market')}">插件市场</a><span>›</span><span>自定义界面</span></div>`;
  if (!tables.supported) {
    main.innerHTML = pluginPage('market', `${header}<div class="card">自定义界面适用于 RPG Maker MZ 工程。</div>`);
    return;
  }
  let profile = tables.profile, revision = tables.revision, pageId = profile.root, widgetId = '';
  const writable = tables.canWrite;
  const getPage = () => profile.pages.find(page => page.id === pageId) || profile.pages[0];
  const getWidget = () => getPage().widgets.find(widget => widget.id === widgetId);
  const newId = () => 'cm-' + Array.from(crypto.getRandomValues(new Uint32Array(3)), n => n.toString(36)).join('-');
  const btn = (action, label, more = '') => `<button type="button" class="small" data-menu="${action}" ${more}>${label}</button>`;
  const disabled = writable ? '' : 'disabled';

  main.innerHTML = pluginPage('market', `${header}<div class="cm-editor">
    <div class="titlebar cm-top"><h2>自定义界面</h2><label><input type="checkbox" data-menu-enabled ${disabled}> 启用 X 键菜单</label><span class="sp"></span>
    ${btn('play', '▶ 试玩', S.project?.play ? '' : 'disabled')}<button class="primary small" type="button" data-menu="save" ${disabled}>保存界面</button></div>
    <p data-menu-error class="cm-error" role="alert" hidden></p>
    <div class="cm-layout"><aside class="card cm-pages"><h3>页面</h3><div data-menu-pages></div>${btn('add-page', '+ 新建页面', disabled)}</aside>
    <section class="card cm-work"><div class="cm-tools"><span data-menu-current></span><span class="sp"></span>${Object.entries(customMenuTypes).map(([type, label]) => btn('add-widget', '+ ' + label, `data-type="${type}" ${disabled}`)).join('')}</div>
    <div class="cm-space"><div class="cm-canvas" data-menu-canvas></div></div><div class="cm-foot dim">${profile.width} × ${profile.height} · 试玩时按 X 验证按钮与动态数据</div></section>
    <aside class="card cm-inspector" data-menu-inspector></aside></div></div>`);

  const editor = $('.cm-editor', main), canvas = $('[data-menu-canvas]', editor), inspector = $('[data-menu-inspector]', editor);
  const error = $('[data-menu-error]', editor), toggle = $('[data-menu-enabled]', editor);
  const setError = message => { error.textContent = message; error.hidden = !message; };
  const changed = () => { S.dirty = true; setError(''); };
  toggle.checked = profile.enabled;
  toggle.onchange = () => { profile.enabled = toggle.checked; changed(); };
  canvas.style.aspectRatio = `${profile.width} / ${profile.height}`;

  const scalar = (key, label, value, type = 'text', extra = '') => `<label>${label}<input ${disabled} type="${type}" data-menu-field="${key}" value="${esc(value ?? '')}" ${extra}></label>`;
  const select = (key, label, options) => `<label>${label}<select ${disabled} data-menu-field="${key}">${options}</select></label>`;
  const asset = (key, label, name) => `<div class="cm-property"><span>${label}</span><div class="cm-line">${btn('pick-image', name ? esc(name) : '选择图片', `data-key="${key}" ${disabled}`)}${name ? btn('clear-image', '清除', `data-key="${key}" ${disabled}`) : ''}</div></div>`;
  const ruleControl = (key, label, rule) => `<div class="cm-property"><span>${label}</span>${btn('rule', esc(customMenuRuleText(rule, tables)), `data-key="${key}" data-title="${label}" ${disabled}`)}</div>`;

  function drawPages() {
    const page = getPage();
    $('[data-menu-pages]', editor).innerHTML = profile.pages.map(row => `<button type="button" data-menu="go-page" data-id="${row.id}" aria-pressed="${row.id === page.id}"><span>${esc(row.title)}</span>${row.id === profile.root ? '<small>主菜单</small>' : ''}</button>`).join('');
    $('[data-menu-current]', editor).textContent = page.title;
  }

  function dimensionStyles(widget, element) {
    element.style.left = widget.x / profile.width * 100 + '%';
    element.style.top = widget.y / profile.height * 100 + '%';
    element.style.width = widget.w / profile.width * 100 + '%';
    element.style.height = widget.h / profile.height * 100 + '%';
  }

  function drawCanvas() {
    const page = getPage();
    canvas.style.backgroundColor = page.color;
    canvas.style.backgroundImage = page.background ? `url("${img('pictures', page.background)}")` : '';
    canvas.replaceChildren(...page.widgets.map(widget => {
      const el = document.createElement('div');
      el.className = 'cm-widget cm-' + widget.type + (widget.id === widgetId ? ' cm-selected' : '');
      el.dataset.widget = widget.id;
      el.style.color = widget.color;
      el.style.fontSize = widget.size / profile.width * 100 + 'cqw';
      dimensionStyles(widget, el);
      if (widget.type === 'button' || widget.type === 'list') el.style.backgroundColor = widget.fill;
      if (widget.type === 'button') el.style.borderRadius = widget.radius / profile.width * 100 + 'cqw';
      if (widget.image) el.style.backgroundImage = `url("${img('pictures', widget.image)}")`;
      if (widget.type === 'list') {
        const first = widget.entries?.[0];
        el.innerHTML = `<div class="cm-rows">${(widget.entries || []).map(row => `<div>${esc(row.text)}</div>`).join('') || '<div>空列表</div>'}</div><div class="cm-detail">${first ? `<b>${esc(first.text)}</b><p>${esc(first.detail)}</p>` : ''}</div>`;
      } else if (widget.type !== 'image') {
        const example = widget.variable ? (widget.text.includes('{值}') ? widget.text.replace(/\{值\}/g, '0') : widget.text + '0') : widget.text;
        el.textContent = example;
      }
      if (widget.id === widgetId && writable) {
        const handle = document.createElement('span');
        handle.className = 'cm-size';
        handle.dataset.resizeWidget = 'true';
        el.append(handle);
      }
      return el;
    }));
  }

  function drawInspector() {
    const page = getPage(), widget = getWidget();
    const pageFields = `<h3>页面设置</h3>${scalar('title', '页面名', page.title, 'text', 'maxlength="80"')}${scalar('color', '背景色', page.color, 'color')}
      ${asset('background', '背景图', page.background)}<div class="cm-line">${page.id === profile.root ? '<span class="dim">按 X 打开此页</span>' : btn('set-root', '设为主菜单', disabled) + btn('remove-page', '删除页面', disabled)}</div>`;
    if (!widget) { inspector.innerHTML = pageFields; return; }
    const position = ['x', 'y', 'w', 'h'].map((key, i) => scalar(key, ['横向 X', '纵向 Y', '宽', '高'][i], widget[key], 'number', `step="1" min="${i > 1 ? 1 : 0}"`)).join('');
    const isText = widget.type === 'button' || widget.type === 'label';
    let extra = '';
    if (widget.type === 'label') extra = select('variable', '绑定变量', customMenuDataOptions(tables.variables, widget.variable, '固定文字')) +
      (widget.variable ? '<p class="dim cm-hint">在文字中用 {值} 放置变量值。</p>' : '');
    if (widget.type === 'image') extra = asset('image', '图片', widget.image);
    if (widget.type === 'button') {
      const action = widget.action;
      extra = `${asset('image', '按钮图片', widget.image)}<div class="cm-pair">${scalar('fill', '底色', widget.fill, 'color')}${scalar('radius', '圆角', widget.radius, 'number', 'min="0" max="40"')}</div>
      ${select('actionKind', '按钮动作', customMenuOptions(Object.entries(customMenuActions), action.kind))}
      ${action.kind === 'native' ? select('actionTarget', '原生功能', customMenuOptions(Object.entries(tables.native), action.target)) : ''}
      ${action.kind === 'page' ? select('actionTarget', '目标页面', customMenuOptions([['', '选择页面'], ...profile.pages.filter(row => row.id !== pageId).map(row => [row.id, row.title])], action.target)) : ''}
      ${action.kind === 'script' ? `<div class="cm-property">${btn('script', '编辑写法', disabled)}<span class="dim" data-menu-mode>${action.mode === 'menu' ? '在菜单内执行' : action.mode === 'map' ? '返回地图后执行' : '填写按钮动作'}</span>${action.text ? `<pre class="cm-source">${esc(action.text)}</pre>` : ''}</div>` : ''}
      ${ruleControl('available', '可用条件', widget.available)}`;
    }
    if (widget.type === 'list') extra = `${scalar('fill', '底色', widget.fill, 'color')}<div class="cm-property"><span>列表条目</span>
      ${(widget.entries || []).map((row, i) => `<div class="cm-entry"><button type="button" class="small" data-menu="edit-entry" data-index="${i}" ${disabled} title="${esc(customMenuRuleText(row.condition, tables))}">${esc(row.text)}</button>
      ${btn('entry-up', '↑', `data-index="${i}" aria-label="上移条目" ${i ? disabled : 'disabled'}`)}${btn('entry-down', '↓', `data-index="${i}" aria-label="下移条目" ${i < widget.entries.length - 1 ? disabled : 'disabled'}`)}${btn('remove-entry', '×', `data-index="${i}" aria-label="删除条目" ${disabled}`)}</div>`).join('')}
      ${btn('add-entry', '+ 添加条目', disabled)}</div>`;
    inspector.innerHTML = `<h3>${customMenuTypes[widget.type]}</h3><div class="cm-pair">${position}</div>
      ${isText ? scalar('text', '显示文字', widget.text, 'text', 'maxlength="360"') : ''}
      ${widget.type !== 'image' ? `<div class="cm-pair">${scalar('size', '字号', widget.size, 'number', 'min="8" max="100"')}${scalar('color', '字色', widget.color, 'color')}</div>` : ''}
      ${extra}${ruleControl('visible', '显示条件', widget.visible)}
      <div class="cm-line">${btn('raise', '移到顶层', disabled)}${btn('lower', '移到底层', disabled)}${btn('remove-widget', '删除', disabled)}</div>
      <details class="cm-page-more"><summary>页面设置</summary>${pageFields.replace('<h3>页面设置</h3>', '')}</details>`;
    // 页面颜色与组件字色共享字段名，页面设置单独标注。
    $$('.cm-page-more [data-menu-field], .cm-page-more [data-menu]', inspector).forEach(node => { node.dataset.forPage = 'true'; });
  }

  function render() { drawPages(); drawCanvas(); drawInspector(); }
  function setWidget(id) { widgetId = id; drawCanvas(); drawInspector(); }
  function setGeometry(widget, proposed) {
    const limit = (n, min, max) => Math.max(min, Math.min(max, Math.round(n)));
    const x = limit(proposed.x ?? widget.x, 0, profile.width - widget.w);
    const y = limit(proposed.y ?? widget.y, 0, profile.height - widget.h);
    Object.assign(widget, { x, y, w: limit(proposed.w ?? widget.w, 1, profile.width - x), h: limit(proposed.h ?? widget.h, 1, profile.height - y) });
  }

  inspector.onchange = event => {
    const field = event.target, key = field.dataset.menuField;
    if (!writable || !key) return;
    const widget = getWidget(), owner = field.dataset.forPage || !widget ? getPage() : widget;
    if (key === 'actionKind') {
      widget.action = { kind: field.value, target: field.value === 'native' ? 'item' : '', text: '' };
      drawInspector();
    } else if (key === 'actionTarget') widget.action.target = field.value;
    else if (['x', 'y', 'w', 'h'].includes(key)) {
      if (Number.isFinite(field.valueAsNumber)) setGeometry(widget, { [key]: field.valueAsNumber });
      field.value = widget[key];
    } else if (key === 'size' || key === 'radius') {
      const min = Number(field.min), max = Number(field.max);
      owner[key] = Math.min(max, Math.max(min, field.valueAsNumber || min));
      field.value = owner[key];
    } else if (key === 'variable') { widget.variable = Number(field.value); drawInspector(); }
    else owner[key] = field.value;
    if (key === 'title') {
      $('[data-menu-current]', editor).textContent = owner.title;
      $(`[data-menu="go-page"][data-id="${owner.id}"] span`, editor).textContent = owner.title;
    }
    changed(); drawCanvas();
  };

  function addWidget(type) {
    const page = getPage();
    if (page.widgets.length >= 64) throw new Error('这一页已放满 64 个组件');
    const w = Math.max(1, Math.round(profile.width * (type === 'list' ? 0.72 : 0.28)));
    const h = Math.max(1, Math.round(profile.height * (type === 'list' ? 0.52 : type === 'image' ? 0.27 : 0.1)));
    const widget = { id: newId(), type, x: Math.round((profile.width - w) / 2), y: Math.round((profile.height - h) / 2), w, h, text: '', size: 22, color: '#ffffff' };
    if (type === 'button') Object.assign(widget, { text: '新按钮', fill: '#26364a', radius: 10, action: { kind: 'native', target: 'item' } });
    if (type === 'label') widget.text = '标题';
    if (type === 'list') Object.assign(widget, { entries: [], fill: '#26364a' });
    page.widgets.push(widget);
    changed(); setWidget(widget.id);
  }

  let dragging;
  canvas.onpointerdown = event => {
    if (event.button !== 0) return;
    const target = event.target.closest('[data-widget]');
    if (!target) { setWidget(''); return; }
    const resize = !!event.target.dataset.resizeWidget;
    const id = target.dataset.widget;
    if (id !== widgetId) setWidget(id);
    if (!writable) return;
    const widget = getWidget(), rect = canvas.getBoundingClientRect();
    const { x, y, w, h } = widget;
    dragging = { pointer: event.pointerId, widget, element: $(`[data-widget="${id}"]`, canvas), base: { x, y, w, h },
      startX: event.clientX, startY: event.clientY, sx: profile.width / rect.width, sy: profile.height / rect.height, resize };
    canvas.setPointerCapture(event.pointerId);
    event.preventDefault();
  };
  canvas.onpointermove = event => {
    if (dragging?.pointer !== event.pointerId) return;
    const { widget, element, base, startX, startY, sx, sy, resize } = dragging;
    const dx = (event.clientX - startX) * sx, dy = (event.clientY - startY) * sy;
    setGeometry(widget, resize ? { w: base.w + dx, h: base.h + dy } : { x: base.x + dx, y: base.y + dy });
    dimensionStyles(widget, element);
  };
  function finishDrag(event) {
    if (dragging?.pointer !== event.pointerId) return;
    const { widget, base } = dragging;
    if (event.type === 'pointercancel') Object.assign(widget, base);
    if (Object.keys(base).some(key => base[key] !== widget[key])) changed();
    dragging = null;
    if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
    drawCanvas(); drawInspector();
  }
  canvas.onpointerup = canvas.onpointercancel = finishDrag;

  const actions = {
    'go-page': b => { pageId = b.dataset.id; widgetId = ''; render(); },
    'add-page': () => {
      if (profile.pages.length >= 32) throw new Error('最多可以制作 32 页');
      pageId = newId(); widgetId = '';
      profile.pages.push({ id: pageId, title: '新页面', color: '#101923', background: '', widgets: [] });
      changed(); render(); $('[data-menu-field="title"]', inspector).select();
    },
    'set-root': () => { profile.root = getPage().id; changed(); render(); },
    'remove-page': () => {
      const current = getPage(), ref = profile.pages.find(page => page !== current && page.widgets.some(widget => widget.action?.kind === 'page' && widget.action.target === current.id));
      if (ref) throw new Error(`「${ref.title}」有按钮指向此页，请先调整该按钮的目标。`);
      profile.pages = profile.pages.filter(row => row !== current); pageId = profile.root; widgetId = '';
      changed(); render();
    },
    'add-widget': b => addWidget(b.dataset.type),
    'remove-widget': () => { const page = getPage(); page.widgets = page.widgets.filter(row => row.id !== widgetId); changed(); setWidget(''); },
    raise: () => moveLayer(true), lower: () => moveLayer(false),
    'pick-image': async b => {
      const key = b.dataset.key, target = key === 'background' ? getPage() : getWidget();
      const picture = await pickPictureDialog('选择工程图片');
      if (picture) { target[key] = picture; changed(); render(); }
    },
    'clear-image': b => { const key = b.dataset.key; (key === 'background' ? getPage() : getWidget())[key] = ''; changed(); render(); },
    rule: async b => {
      const widget = getWidget(), key = b.dataset.key;
      const change = await editCustomMenuRule(b.dataset.title, widget[key], tables);
      if (change) { widget[key] = change.rule; changed(); drawInspector(); }
    },
    script: async () => {
      const { action, text } = getWidget(), source = await openScriptDialog('按钮写法', action.text, { defaultTarget: '主角' });
      if (source == null) return;
      action.text = source; delete action.mode;
      changed(); drawInspector();
      try { action.mode = (await api('plugin/custom-menu/check', { text: source })).mode; }
      catch (e) { if (getWidget()?.action === action) setError(`「${text}」 · ${e.message}`); }
      if (getWidget()?.action === action) drawInspector();
    },
    'add-entry': async () => {
      const widget = getWidget();
      if (widget.entries.length >= 100) throw new Error('这个列表已放满 100 条');
      const entry = await editCustomMenuEntry(null, tables);
      if (entry) { widget.entries.push(entry); changed(); render(); }
    },
    'edit-entry': async b => {
      const { entries } = getWidget(), index = Number(b.dataset.index), entry = await editCustomMenuEntry(entries[index], tables);
      if (entry) { entries[index] = entry; changed(); render(); }
    },
    'remove-entry': b => { getWidget().entries.splice(Number(b.dataset.index), 1); changed(); render(); },
    'entry-up': b => moveEntry(Number(b.dataset.index), -1), 'entry-down': b => moveEntry(Number(b.dataset.index), 1),
    play: () => playGame(),
    save: async () => {
      editor.inert = true;
      try {
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
        const saved = await api('plugin/custom-menu', { ...profile, revision });
        profile = saved.profile; revision = saved.revision;
        S.dirty = false;
        setError(''); render(); toast('已保存自定义界面');
      } finally { editor.inert = false; }
    },
  };
  function moveLayer(top) {
    const { widgets } = getPage(), index = widgets.findIndex(row => row.id === widgetId), [widget] = widgets.splice(index, 1);
    widgets.splice(top ? widgets.length : 0, 0, widget); changed(); drawCanvas();
  }
  function moveEntry(index, amount) {
    const { entries } = getWidget(), [entry] = entries.splice(index, 1);
    entries.splice(index + amount, 0, entry); changed(); render();
  }
  editor.onclick = async event => {
    const button = event.target.closest('button[data-menu]');
    if (!button || !writable && !['go-page', 'play'].includes(button.dataset.menu)) return;
    try { await actions[button.dataset.menu](button); } catch (e) { setError(e.message); }
  };
  render();
}
