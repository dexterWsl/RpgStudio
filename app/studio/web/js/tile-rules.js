'use strict';

function tileWalkLabel(flag) {
  if (flag & 0x10) return '上层装饰（☆）';
  const blocked = flag & 0x0f;
  if (!blocked) return '四向可走';
  if (blocked === 0x0f) return '四向禁行';
  const directions = ['下', '左', '右', '上'].filter((_, i) => !(blocked & (1 << i)));
  return '可走方向 ' + directions.join('、');
}

async function editMapTileRules(editor, ids, point) {
  const v = await api('map/tile-rules?map=' + editor.id + '&ids=' + enc(ids.join(',')));
  if (ME !== editor) return;
  const allFlags = v.cells.flatMap(cell => cell.flags);
  const common = values => values.every(value => value === values[0]) ? values[0] : null;
  const native = [
    ['ladder', '梯子', 0x20], ['bush', '草丛／涉水半透明', 0x40], ['counter', '隔格交互（柜台）', 0x80], ['damage', '伤害地面', 0x100],
    ['boat', '小船通行', 0x200, true], ['ship', '大船通行', 0x400, true], ['airship', '飞艇降落', 0x800, true],
  ];
  const settingOptions = (options, current, mixed = '保留各自设置') =>
    [['', mixed], ...options].map(([value, label]) =>
      `<option value="${esc(value)}" ${String(value) === String(current ?? '') ? 'selected' : ''}>${esc(label)}</option>`).join('');
  const flagsOf = mask => common(allFlags.map(flag => flag & mask));
  const walk = flagsOf(0x1f);
  const walkMode = walk == null ? '' : walk & 0x10 ? '16' : walk === 0 || walk === 15 ? String(walk) : 'directions';
  const blockers = common(v.cells.map(cell => cell.rule.blockLight ? 1 : 0));
  const interaction = common(v.cells.map(cell => cell.rule.interaction || 'default'));
  const terrain = flagsOf(0x7000);
  const swim = common(v.cells.map(cell => JSON.stringify(cell.rule.swim || null)));
  let swimGraphic = swim == null ? undefined : JSON.parse(swim);
  const swimLabel = () => swimGraphic === undefined ? '各图块设置不同' : swimGraphic?.name ? swimGraphic.name + ' · ' + (swimGraphic.index + 1) : '默认行走图';
  const label = ids.length === 1 ? tileLabel(ids[0]) : '已选 ' + ids.length + ' 个图块';
  const title = point ? `（${point.x}, ${point.y}） · ${FX.layerLabel(point.layer + 1, editor.layerNames)} · ${label}` : label;
  const result = await openDialog(`<header><h3>图块属性</h3><span class="dim">${esc(title)}</span></header>
    <div class="dbody">
      <div class="fgrid">
        <label for="ruleWalk">步行通行</label><select id="ruleWalk">${settingOptions([[0, '四向可走'], [15, '四向禁行'], [16, '上层装饰（☆）'], ['directions', '分方向']], walkMode)}</select>
        <span data-rule-directions hidden>可走方向</span><div class="tile-rule-directions" data-rule-directions hidden>${[[8, '上'], [2, '下'], [4, '左'], [6, '右']].map(([d, label]) => {
          const bit = 1 << (d / 2 - 1);
          return `<label><input type="checkbox" data-walk-bit="${bit}" ${!(walk & bit) ? 'checked' : ''}> ${label}</label>`;
        }).join('')}</div>
        <label for="ruleBlocks">挡光</label><select id="ruleBlocks">${settingOptions([[0, '默认透光'], [1, '阻挡光束']], blockers)}</select>
        <label for="ruleInteraction">交互模板</label><select id="ruleInteraction">${settingOptions([['default', '默认（普通图块）'], ...Object.entries(v.templates)], interaction)}</select>
        <span>行走姿势</span><div class="folder-input"><span class="dim" data-swim-name>${esc(swimLabel())}</span>
          <button type="button" class="small" data-swim>选泳姿</button><button type="button" class="small quiet" data-swim-off>恢复默认</button>
        </div>
      </div>
      <details class="light-range-controls"><summary>地形与载具</summary><div class="fgrid">
        ${native.map(([id, label, bit, inverted]) => `<label for="rule-${id}">${label}</label><select id="rule-${id}">
          ${settingOptions([[0, inverted ? '允许' : '关闭'], [bit, inverted ? '禁止' : '开启']], flagsOf(bit))}</select>`).join('')}
        <label for="ruleTerrain">地形标签</label><select id="ruleTerrain">
          ${settingOptions(Array.from({ length: 8 }, (_, n) => [n << 12, n || '无标签']), terrain)}</select>
      </div></details>
      <p class="dim">规则用于这个图块集中的同种素材。交互模板用于给具体一格创建事件。</p>
      <div role="alert" data-rule-error></div>
    </div>
    <footer>${point ? '<button type="button" data-rule-place="interaction">给这格添加交互</button><button type="button" data-rule-place="vehicle">放置载具</button>' : ''}
      <span class="sp"></span><button type="button" data-x>关闭</button><button type="button" class="primary" data-ok>保存图块属性</button>
    </footer>`, (d, done) => {
    const checked = new Set(), walkBox = $('#ruleWalk', d);
    const toggleDirections = () => $$('[data-rule-directions]', d).forEach(el => { el.hidden = walkBox.value !== 'directions'; });
    d.onchange = event => {
      const { target } = event;
      checked.add(target.dataset.walkBit ? 'ruleWalk' : target.id);
      if (target === walkBox) toggleDirections();
    };
    toggleDirections();
    $('[data-swim]', d).onclick = async () => {
      try {
        const sprite = await spritePicker(swimGraphic || {}, { title: '选择主角泳姿', parent: d, noDir: true, allowNone: false });
        if (sprite?.name) {
          swimGraphic = { name: sprite.name, index: sprite.index };
          checked.add('swim');
          $('[data-swim-name]', d).textContent = swimLabel();
        }
      } catch (e) { $('[data-rule-error]', d).textContent = e.message; }
    };
    $('[data-swim-off]', d).onclick = () => {
      swimGraphic = null; checked.add('swim'); $('[data-swim-name]', d).textContent = swimLabel();
    };
    const save = async action => {
      let mask = 0, bits = 0;
      const rule = {};
      const setFlag = (id, flag, override) => {
        const value = $('#' + id, d).value;
        if (!checked.has(id) || value === '') return;
        mask |= flag;
        bits |= override ?? Number(value);
      };
      const directions = $$('[data-walk-bit]', d).reduce((sum, b) => b.checked ? sum : sum | Number(b.dataset.walkBit), 0);
      setFlag('ruleWalk', 0x1f, walkBox.value === 'directions' ? directions : null);
      for (const [id, , bit] of native) setFlag('rule-' + id, bit);
      setFlag('ruleTerrain', 0x7000);
      const blocks = $('#ruleBlocks', d).value, kind = $('#ruleInteraction', d).value;
      if (checked.has('ruleBlocks') && blocks !== '') rule.blockLight = blocks === '1';
      if (checked.has('ruleInteraction') && kind !== '') rule.interaction = kind === 'default' ? '' : kind;
      if (checked.has('swim')) rule.swim = swimGraphic;
      const buttons = $$('footer button', d);
      buttons.forEach(b => { b.disabled = true; });
      try {
        const saved = mask || Object.keys(rule).length ? await api('map/tile-rules', { map: editor.id, ids, tileset: v.tileset, hash: v.hash, mask, bits, rule }) : null;
        done({ saved, action, kind: kind === 'default' ? '' : kind });
      } catch (e) { $('[data-rule-error]', d).textContent = e.message; }
      finally { buttons.forEach(b => { b.disabled = false; }); }
    };
    $('[data-ok]', d).onclick = () => save(null);
    $$('[data-rule-place]', d).forEach(button => button.onclick = () => save(button.dataset.rulePlace));
    $('[data-x]', d).onclick = () => done(null);
  });
  if (!result || ME !== editor) return;
  if (result.saved) {
    editor.flags = result.saved.flags;
    editor.tileset.flags = result.saved.flags;
    editor.tileset.tileRules = result.saved.rules;
    drawAllCells(); drawPalette();
    toast('已保存图块属性');
  }
  if (result.action === 'interaction') await placeMapTemplate(editor.id, point, { kind: result.kind, stay: true });
  if (result.action === 'vehicle') await placeMapVehicle(editor.id, point);
}

async function placeMapVehicle(map, point) {
  const result = await openDialog(`<header><h3>放置载具</h3></header>
    <div class="dbody"><div class="fgrid">
      <label for="ruleVehicleType">载具</label><select id="ruleVehicleType"><option value="boat">小船</option><option value="ship">大船</option><option value="airship">飞艇</option></select>
      <span>行走图</span><div class="folder-input"><button type="button" class="small" data-vehicle-image>选图</button><span class="dim" data-vehicle-name>沿用工程图像</span></div>
    </div><p class="dim">将这辆载具的起点设在（${point.x}, ${point.y}）。</p><div role="alert" data-vehicle-error></div></div>
    <footer><span class="sp"></span><button type="button" data-x>取消</button><button type="button" class="primary" data-ok>放在这里</button></footer>`, (d, done) => {
    let image;
    const error = $('[data-vehicle-error]', d), save = $('[data-ok]', d);
    $('[data-vehicle-image]', d).onclick = async () => {
      try {
        const sprite = await spritePicker({}, { title: '载具行走图', parent: d, noDir: true, allowNone: false });
        if (sprite?.name) {
          image = { characterName: sprite.name, characterIndex: sprite.index };
          $('[data-vehicle-name]', d).textContent = sprite.name;
        }
      } catch (e) { error.textContent = e.message; }
    };
    $('[data-x]', d).onclick = () => done(null);
    save.onclick = async () => {
      save.disabled = true;
      try { done(await api('map/vehicle', { map, ...point, type: $('#ruleVehicleType', d).value, image })); }
      catch (e) { error.textContent = e.message; }
      finally { save.disabled = false; }
    };
  });
  if (result) toast('已设置载具起点');
}
