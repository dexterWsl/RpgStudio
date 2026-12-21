'use strict';
// 游戏设置：基础与开局、鼠标形状与操控、画面与字体、声音与音乐、存档规则与世界观术语
async function viewSystem(main) {
  main.innerHTML = '<div class="loading">正在读取游戏设置…</div>';
  const v = await api('system');
  const canWrite = v.canWrite !== false;
  const opt = (list, sel, none = '（无）') => `<option value="">${none}</option>` + (list || []).map(n => `<option value="${esc(n)}" ${n === sel ? 'selected' : ''}>${esc(n)}</option>`).join('');

  // 页面内可编辑状态（初始队伍、扩展通用配置与自定义光标）
  let party = (v.party || []).slice();
  let gc = JSON.parse(JSON.stringify(v.gameConfig || {}));
  gc.cursor ||= {};
  gc.cursor.customs ||= [];
  gc.cursor.assetBindings ||= {};
  gc.controls ||= {};
  gc.display ||= {};
  gc.audio ||= {};
  gc.save ||= {};

  const currentCursorOptions = () => ({
    presets: v.cursorPresets || [],
    customs: gc.cursor.customs.map(c => ({ id: 'custom:' + c.id, label: c.name, kind: 'custom', image: c.image, hotX: c.hotX, hotY: c.hotY, size: c.size })),
    all: [
      ...(v.cursorPresets || []),
      ...gc.cursor.customs.map(c => ({ id: 'custom:' + c.id, label: c.name, kind: 'custom', image: c.image, hotX: c.hotX, hotY: c.hotY, size: c.size })),
    ],
  });

  const actorNameOf = id => {
    const a = (v.actors || []).find(x => Number(x.id) === Number(id));
    return a ? `${a.id} ${a.name || '未命名'}` : `角色 ${id}`;
  };

  main.innerHTML = `<div class="page wide">
    <div class="titlebar">
      <h1>游戏设置</h1>
      <span class="dim">通用全局配置：基础、鼠标形状与操控、画面字体、声音菜单与规则术语</span>
      <span class="sp"></span>
      <button class="small" id="sysLaunch" title="在游戏文件夹里放一个「开始游戏.cmd」：不开编辑器，双击就能玩">${v.launcher ? '更新双击启动器' : '做双击启动器'}</button>
      <button class="small" id="sysPlay">▶ 试玩</button>
      ${canWrite ? '<button class="primary small" id="sSaveTop">保存全部设置</button>' : ''}
    </div>

    <div class="sys-stack">
      <!-- 1. 基础与开局 -->
      <div class="card sys-card">
        <div class="sys-card-head"><h2>基础与开局</h2><span class="dim">游戏标题、货币、初始队伍、出生点与标题画面</span></div>
        <div class="fgrid">
          <label for="sTitle">游戏名</label><input id="sTitle" maxlength="60" value="${esc(v.title)}">
          <label for="sCurrency">货币单位</label><input id="sCurrency" maxlength="12" value="${esc(v.currency)}" placeholder="例：G / 日元 / 学分" style="max-width:220px">
          <span>游戏图标</span>
          <div class="folder-input" style="align-items:center">
            <img class="sys-icon-preview" id="sIconPreview" src="${v.hasIcon ? '/api/studio/system/icon?v=' + Date.now() : ''}" ${v.hasIcon ? '' : 'hidden'} alt="游戏图标">
            <span class="dim" id="sIconHint">${v.hasIcon ? '已设置 icon/icon.png' : '未检测到游戏图标'}</span>
            ${canWrite ? '<button type="button" class="small" id="sIconUploadBtn">更换图标 PNG</button><input type="file" id="sIconFile" accept="image/png" hidden>' : ''}
          </div>
          <span>从哪开始</span>
          ${v.opening
            ? '<div><a href="#/opening">在「游戏开场」调整开场地图和玩家接管位置</a></div>'
            : `<div class="folder-input">
                <select id="sMap">${v.maps.map(m => `<option value="${m.id}" ${m.id === v.start.map ? 'selected' : ''}>${m.id} ${esc(m.name)}</option>`).join('')}</select>
                <span class="dim">X</span><input id="sX" type="number" min="0" value="${v.start.x}" style="width:74px" aria-label="x">
                <span class="dim">Y</span><input id="sY" type="number" min="0" value="${v.start.y}" style="width:74px" aria-label="y">
                <a class="small" id="sMapLink" href="#/map/${v.start.map}">去地图看坐标</a>
              </div>`}
          <span>初始队伍（1~8人）</span>
          <div>
            <div class="sys-party-list" id="sPartyList"></div>
            ${canWrite ? `<div class="folder-input" style="margin-top:6px">
              <select id="sPartyAddSel" style="max-width:220px">${(v.actors || []).map(a => `<option value="${a.id}">${a.id} ${esc(a.name || '未命名')}</option>`).join('')}</select>
              <button type="button" class="small" id="sPartyAddBtn">＋ 加入初始队伍</button>
            </div>` : ''}
          </div>
          <label for="sT1">标题画面</label>
          <div class="folder-input"><select id="sT1">${opt(v.images.titles1, v.title1)}</select><select id="sT2">${opt(v.images.titles2, v.title2, '（不叠图）')}</select></div>
          <label for="sBgm">标题音乐</label><select id="sBgm">${opt(v.audio.bgm, v.titleBgm, '（没有）')}</select>
          <span>标题上写游戏名</span><label class="switch"><input type="checkbox" id="sDraw" ${v.drawTitle ? 'checked' : ''}><span>标题图里已经画了字就关掉</span></label>
          <span>队伍跟在后面走</span><label class="switch"><input type="checkbox" id="sFol" ${v.followers ? 'checked' : ''}><span>队伍里的其他人排成一列跟着主角走</span></label>
        </div>
      </div>

      <!-- 2. 鼠标形状与操控体验 -->
      <div class="card sys-card">
        <div class="sys-card-head">
          <h2>鼠标形状与操控体验</h2>
          <span class="dim">设置全局默认光标、各类对象悬停形状、自定义光标图片与现代 PC 操控</span>
        </div>
        <div class="fgrid">
          <span>动态鼠标形状</span>
          <label class="switch"><input type="checkbox" id="gcCurEnabled" ${gc.cursor.enabled ? 'checked' : ''}><span>启用（鼠标移到不同人物、事件、门、物品和素材上时自动切换对应鼠标形状）</span></label>
        </div>

        <div style="margin:12px 0 6px;font-size:12.5px;color:var(--ink2);font-weight:600">各类交互默认鼠标形状（事件页、物品、人物与素材可单独覆盖）</div>
        <div class="cur-roles-grid" id="gcCursorRoles"></div>

        <div style="margin:14px 0 6px;display:flex;align-items:center;gap:8px;flex-wrap:wrap">
          <span style="font-size:12.5px;color:var(--ink2);font-weight:600">自定义鼠标图片库</span>
          <span class="faint" style="font-size:12px">上传透明底 PNG 后即可在上方全局设置以及物品、素材、事件里选用</span>
          <span class="sp"></span>
          ${canWrite ? '<button type="button" class="small" id="gcUploadCurBtn">＋ 上传自定义光标 PNG</button><input type="file" id="gcUploadCurFile" accept="image/png" hidden>' : ''}
        </div>
        <div class="cur-custom-list" id="gcCustomCursors"></div>

        <div class="fgrid" style="margin-top:14px">
          <span>悬停交互提示</span>
          <div class="imodes" style="flex-direction:row;flex-wrap:wrap;gap:6px 16px">
            <label class="switch"><input type="checkbox" id="gcHoverLabel" ${gc.cursor.showHoverLabel ? 'checked' : ''}><span>悬停地图事件时在光标旁显示对象名称</span></label>
            <label class="switch"><input type="checkbox" id="gcHoverGlow" ${gc.cursor.hoverGlow ? 'checked' : ''}><span>悬停可交互事件时柔和提亮</span></label>
          </div>
          <label for="gcDestStyle">点击地板反馈</label>
          <select id="gcDestStyle" style="max-width:260px">
            <option value="default" ${gc.cursor.destinationStyle === 'default' ? 'selected' : ''}>引擎默认绿色方块</option>
            <option value="ring" ${gc.cursor.destinationStyle === 'ring' ? 'selected' : ''}>柔和光圈波纹</option>
            <option value="none" ${gc.cursor.destinationStyle === 'none' ? 'selected' : ''}>隐藏不显示</option>
          </select>
          <span>素材默认鼠标</span>
          <div id="gcAssetBindingsBox"></div>
          <span>键盘与鼠标操控</span>
          <div class="imodes" style="flex-direction:row;flex-wrap:wrap;gap:6px 16px">
            <label class="switch"><input type="checkbox" id="gcWasd" ${gc.controls.wasdMove ? 'checked' : ''}><span>启用 WASD 移动 + E 键交互</span></label>
            <label class="switch"><input type="checkbox" id="gcClickMove" ${gc.controls.clickToMove !== false ? 'checked' : ''}><span>允许鼠标左键点击地图寻路移动</span></label>
            <label class="switch"><input type="checkbox" id="sOptTouchUI" ${v.options.touchUI ? 'checked' : ''}><span>显示右上角触屏菜单按钮</span></label>
            <label class="switch"><input type="checkbox" id="gcAlwaysDash" ${gc.controls.alwaysDashDefault ? 'checked' : ''}><span>首次开局默认开启奔跑</span></label>
          </div>
          <label for="gcPlayerSpeed">主角默认移速</label>
          <select id="gcPlayerSpeed" style="max-width:220px">
            <option value="3" ${Number(gc.controls.playerSpeed) === 3 ? 'selected' : ''}>3 · 较慢（散步）</option>
            <option value="4" ${Number(gc.controls.playerSpeed) === 4 ? 'selected' : ''}>4 · 标准（引擎默认）</option>
            <option value="5" ${Number(gc.controls.playerSpeed) === 5 ? 'selected' : ''}>5 · 较快（轻快探索）</option>
          </select>
        </div>
      </div>

      <!-- 3. 画面、字体与对话外观 -->
      <div class="card sys-card">
        <div class="sys-card-head"><h2>画面、字体与对话外观</h2><span class="dim">分辨率、自定义字体、窗口色调实时预览与对话框表现</span></div>
        <div class="fgrid">
          <span>分辨率预设</span>
          <div>
            <div class="sys-presets">
              <button type="button" class="quiet small" data-res="816,624">816×624（MZ 经典）</button>
              <button type="button" class="quiet small" data-res="1280,720">1280×720（16:9 宽屏）</button>
              <button type="button" class="quiet small" data-res="1920,1080">1920×1080（1080P）</button>
            </div>
            <div class="folder-input">
              <span class="dim">画面宽</span><input id="sAdvSw" type="number" min="480" max="3840" value="${v.advanced.screenWidth}" style="width:86px">
              <span class="dim">高</span><input id="sAdvSh" type="number" min="320" max="2160" value="${v.advanced.screenHeight}" style="width:86px">
              <span class="dim">UI 宽</span><input id="sAdvUw" type="number" min="480" max="3840" value="${v.advanced.uiAreaWidth}" style="width:86px">
              <span class="dim">高</span><input id="sAdvUh" type="number" min="320" max="2160" value="${v.advanced.uiAreaHeight}" style="width:86px">
            </div>
          </div>
          <label for="sAdvFont">主字体与字号</label>
          <div class="folder-input" style="align-items:center">
            <select id="sAdvFont" style="min-width:190px">${opt(v.fonts, v.advanced.mainFontFilename, '（引擎默认字体）')}</select>
            ${canWrite ? '<button type="button" class="small" id="sFontUploadBtn">＋ 上传字体</button><input type="file" id="sFontFile" accept=".ttf,.otf,.woff,.woff2" hidden>' : ''}
            <span class="dim">字号</span><input id="sAdvFontSize" type="number" min="12" max="64" value="${v.advanced.fontSize}" style="width:72px">
          </div>
          <span>窗口色调与透明度</span>
          <div>
            <div class="folder-input">
              ${['红', '绿', '蓝'].map((l, i) => `<label style="display:flex;gap:4px;align-items:center">${l}<input type="number" min="-255" max="255" data-tone="${i}" value="${v.windowTone[i]}" style="width:74px"></label>`).join('')}
              <label style="display:flex;gap:4px;align-items:center">透明度<input id="sAdvWinOp" type="number" min="0" max="255" value="${v.advanced.windowOpacity}" style="width:74px"></label>
            </div>
            <div class="sys-tone-preview" id="sTonePreview">窗口外观实时预览 · 对话框与菜单底色会呈现这种质感</div>
          </div>
          <span>画面质感</span>
          <div class="imodes" style="flex-direction:row;flex-wrap:wrap;gap:6px 16px">
            <label class="switch"><input type="checkbox" id="gcPixelated" ${gc.display.pixelated ? 'checked' : ''}><span>像素锐利显示（适合像素风游戏）</span></label>
            <label class="switch"><input type="checkbox" id="gcCharShadow" ${gc.display.characterShadow ? 'checked' : ''}><span>人物脚底柔和阴影</span></label>
            <label class="switch"><input type="checkbox" id="gcWordWrap" ${gc.display.autoWordWrap ? 'checked' : ''}><span>对话框中文智能自动折行</span></label>
          </div>
          <span>对话框默认样式</span>
          <div class="folder-input">
            <select id="gcMsgBg">
              <option value="-1" ${gc.display.messageBackground === -1 ? 'selected' : ''}>背景：按事件本身设置</option>
              <option value="0" ${gc.display.messageBackground === 0 ? 'selected' : ''}>背景：统一窗口</option>
              <option value="1" ${gc.display.messageBackground === 1 ? 'selected' : ''}>背景：统一暗化</option>
              <option value="2" ${gc.display.messageBackground === 2 ? 'selected' : ''}>背景：统一透明</option>
            </select>
            <select id="gcMsgPos">
              <option value="-1" ${gc.display.messagePosition === -1 ? 'selected' : ''}>位置：按事件本身设置</option>
              <option value="0" ${gc.display.messagePosition === 0 ? 'selected' : ''}>位置：统一顶部</option>
              <option value="1" ${gc.display.messagePosition === 1 ? 'selected' : ''}>位置：统一居中</option>
              <option value="2" ${gc.display.messagePosition === 2 ? 'selected' : ''}>位置：统一底部</option>
            </select>
            <select id="gcTextSpeed">
              <option value="0" ${gc.display.textSpeed === 0 ? 'selected' : ''}>打字速度：引擎默认</option>
              <option value="1" ${gc.display.textSpeed === 1 ? 'selected' : ''}>打字速度：偏慢（娓娓道来）</option>
              <option value="2" ${gc.display.textSpeed === 2 ? 'selected' : ''}>打字速度：标准</option>
              <option value="3" ${gc.display.textSpeed === 3 ? 'selected' : ''}>打字速度：较快</option>
              <option value="4" ${gc.display.textSpeed === 4 ? 'selected' : ''}>打字速度：瞬间全显</option>
            </select>
          </div>
        </div>
      </div>

      <!-- 4. 声音与音乐 -->
      <div class="card sys-card">
        <div class="sys-card-head"><h2>声音与音乐</h2><span class="dim">初始默认音量、对话打字音效、战斗音乐与系统音效</span></div>
        <div class="fgrid">
          <span>首次默认音量</span>
          <div class="sys-vol-grid">
            ${[['bgmVolume', 'BGM'], ['bgsVolume', 'BGS'], ['meVolume', 'ME'], ['seVolume', 'SE']].map(([k, lbl]) => `
              <div class="sys-vol-row">
                <span>${lbl}</span>
                <input type="range" min="0" max="100" step="5" data-vol="${k}" value="${gc.audio[k] ?? 100}">
                <span class="num dim" data-vol-val="${k}" style="width:38px">${gc.audio[k] ?? 100}%</span>
              </div>`).join('')}
          </div>
          <span>对话打字轻音</span>
          <div class="folder-input">
            <select id="gcBlipSe" style="min-width:170px">${opt(v.audio.se, gc.audio.textBlipSe, '（关闭打字音效）')}</select>
            <span class="dim">音量</span><input id="gcBlipVol" type="number" min="5" max="100" value="${gc.audio.textBlipVolume ?? 45}" style="width:68px">
            <span class="dim">音高</span><input id="gcBlipPitch" type="number" min="50" max="150" value="${gc.audio.textBlipPitch ?? 105}" style="width:68px">
            <span class="dim">每</span><input id="gcBlipInt" type="number" min="1" max="10" value="${gc.audio.textBlipInterval ?? 3}" style="width:56px"><span class="dim">字响一次</span>
          </div>
          <span>场景默认音乐</span>
          <div class="tsslots">
            <label><span style="width:62px">战斗 BGM</span><select id="sBattleBgm">${opt(v.audio.bgm, v.battleBgm, '（无）')}</select></label>
            <label><span style="width:62px">胜利 ME</span><select id="sVictoryMe">${opt(v.audio.me, v.victoryMe, '（无）')}</select></label>
            <label><span style="width:62px">战败 ME</span><select id="sDefeatMe">${opt(v.audio.me, v.defeatMe, '（无）')}</select></label>
            <label><span style="width:62px">结束 ME</span><select id="sGameoverMe">${opt(v.audio.me, v.gameoverMe, '（无）')}</select></label>
          </div>
          <span>常用系统音效</span>
          <div class="tsslots">${v.sounds.slice(0, 4).map((s, i) => `<label><span style="width:46px">${esc(s.label)}</span><select data-snd="${i}">${opt(v.audio.se, s.name, '（静音）')}</select></label>`).join('')}</div>
        </div>
        ${foldSec('sys-more-sounds', '全部 24 项系统音效（进阶）', '装备、保存、读档、商店、战斗受击与回复等', `
          <div class="tsslots" style="padding:10px 0 4px">${v.sounds.slice(4).map((s, idx) => `<label><span style="width:74px">${esc(s.label)}</span><select data-snd="${idx + 4}">${opt(v.audio.se, s.name, '（静音）')}</select></label>`).join('')}</div>
        `, false)}
      </div>

      <!-- 5. 菜单、存档、规则与世界观术语（可折叠保持清爽） -->
      ${foldSec('sys-rules-terms', '菜单、存档、玩法规则与世界观术语', '菜单可见项、存档槽位、战斗制式与 HP/MP/金币/选项改词', `
        <div class="card sys-card" style="margin-top:8px">
          <div class="fgrid">
            <span>菜单里有</span>
            <div style="display:flex;flex-wrap:wrap;gap:6px 14px;align-items:center">
              ${v.menu.map((m, i) => `<label class="switch"><input type="checkbox" data-menu="${i}" ${m.on ? 'checked' : ''}><span>${esc(m.label)}</span></label>`).join('')}
              <a class="linkbtn" href="#/plugins/market/RpgStudio_CustomMenu" style="margin-left:6px">进阶：自定义 X 键菜单布局 →</a>
            </div>
            <span>存档设置</span>
            <div class="folder-input" style="align-items:center">
              <label class="switch"><input type="checkbox" id="sOptAutosave" ${v.options.autosave ? 'checked' : ''}><span>启用自动存档</span></label>
              <span class="dim" style="margin-left:10px">存档槽位数量</span><input id="gcMaxSaves" type="number" min="4" max="99" value="${gc.save.maxSavefiles ?? 20}" style="width:74px">
            </div>
            <span>战斗与玩法规则</span>
            <div style="display:flex;flex-wrap:wrap;gap:6px 16px;align-items:center">
              <select id="sOptBattleSys" style="max-width:190px">
                <option value="0" ${v.options.battleSystem === 0 ? 'selected' : ''}>经典回合制战斗</option>
                <option value="1" ${v.options.battleSystem === 1 ? 'selected' : ''}>时间进度（即时）</option>
                <option value="2" ${v.options.battleSystem === 2 ? 'selected' : ''}>时间进度（等待）</option>
              </select>
              <label class="switch"><input type="checkbox" id="sOptSideView" ${v.options.sideView ? 'checked' : ''}><span>横版侧视战斗</span></label>
              <label class="switch"><input type="checkbox" id="sOptTp" ${v.options.displayTp ? 'checked' : ''}><span>战斗显示 TP 气力</span></label>
              <label class="switch"><input type="checkbox" id="sOptKeyNum" ${v.options.keyItemsNumber ? 'checked' : ''}><span>关键物品显示数量</span></label>
              <label class="switch"><input type="checkbox" id="sOptSlipDeath" ${v.options.slipDeath ? 'checked' : ''}><span>异常状态伤害可致死</span></label>
              <label class="switch"><input type="checkbox" id="sOptFloorDeath" ${v.options.floorDeath ? 'checked' : ''}><span>地形伤害可致死</span></label>
            </div>
          </div>
          <div style="margin:14px 0 8px;font-size:12.5px;color:var(--ink2);font-weight:600">世界观常用术语（直接写入原生 System.json）</div>
          <div class="sys-terms-grid">
            ${(v.termFields || []).map(f => `<div class="sys-term-item"><label for="term_${esc(f.key)}">${esc(f.label)}</label><input id="term_${esc(f.key)}" data-term="${esc(f.key)}" maxlength="24" value="${esc((v.terms || {})[f.key] ?? f.fallback)}"></div>`).join('')}
          </div>
        </div>
      `, false)}

      ${canWrite ? `<div class="sys-savebar">
        <span class="dim" style="font-size:12.5px">所有原生字段直接写回 System.json，扩展光标与通用配置自动同步运行插件。</span>
        <span class="sp"></span>
        <button class="primary" id="sSave">保存全部设置</button>
      </div>` : ''}
    </div>
  </div>`;

  bindFoldSec(main);

  // ---------- 初始队伍渲染与交互 ----------
  const drawParty = () => {
    const box = $('#sPartyList', main);
    if (!box) return;
    box.innerHTML = party.map((aid, idx) => `<span class="sys-party-chip">
      <span>${esc(actorNameOf(aid))}</span>
      ${canWrite && idx > 0 ? `<button type="button" data-pmv="${idx}" data-dir="-1" title="前移">←</button>` : ''}
      ${canWrite && idx < party.length - 1 ? `<button type="button" data-pmv="${idx}" data-dir="1" title="后移">→</button>` : ''}
      ${canWrite && party.length > 1 ? `<button type="button" data-pdel="${idx}" title="移出初始队伍">×</button>` : ''}
    </span>`).join('') || '<span class="faint">暂无初始队员</span>';
    $$('[data-pmv]', box).forEach(b => b.onclick = () => {
      const i = Number(b.dataset.pmv), d = Number(b.dataset.dir);
      const t = party[i]; party[i] = party[i + d]; party[i + d] = t;
      drawParty();
    });
    $$('[data-pdel]', box).forEach(b => b.onclick = () => {
      party.splice(Number(b.dataset.pdel), 1);
      drawParty();
    });
  };
  drawParty();
  if ($('#sPartyAddBtn', main)) $('#sPartyAddBtn', main).onclick = () => {
    const aid = Number($('#sPartyAddSel', main).value);
    if (!aid) return;
    if (party.length >= 8) { toast('初始队伍最多 8 人', true); return; }
    if (party.includes(aid)) { toast('该角色已在初始队伍中', true); return; }
    party.push(aid);
    drawParty();
  };

  // ---------- 鼠标形状角色行渲染 ----------
  const drawCursorRoles = () => {
    const box = $('#gcCursorRoles', main);
    const opts = currentCursorOptions();
    box.innerHTML = (v.cursorRoles || []).map(role => {
      const val = gc.cursor[role.key] || 'default';
      const css = cursorCssForPreview(val, opts);
      return `<div class="cur-role-row">
        <div class="cur-role-info"><b>${esc(role.label)}</b><small>${esc(role.hint)}</small></div>
        <button type="button" class="small cur-btn has-cur" data-pick-role="${esc(role.key)}" style="cursor:${esc(css)}" title="点击更换，悬停可体验该光标">
          ${cursorThumbHtml(val, opts, 20)}<span>${esc(cursorLabel(val, opts))}</span>
        </button>
      </div>`;
    }).join('');
    $$('[data-pick-role]', box).forEach(btn => {
      btn.onclick = async () => {
        if (!canWrite) return;
        const roleKey = btn.dataset.pickRole;
        const role = (v.cursorRoles || []).find(r => r.key === roleKey);
        const r = await cursorPickerDialog({
          title: `选择「${role ? role.label : roleKey}」`,
          current: gc.cursor[roleKey] || 'default',
          options: currentCursorOptions(),
          allowEmpty: false,
        });
        if (!r) return;
        gc.cursor[roleKey] = r.cursor;
        if (r.cursor !== 'default') $('#gcCurEnabled', main).checked = true;
        drawCursorRoles();
      };
    });
  };

  // ---------- 自定义光标图片库渲染 ----------
  const drawCustomCursors = () => {
    const box = $('#gcCustomCursors', main);
    if (!gc.cursor.customs.length) {
      box.innerHTML = '<div class="faint" style="font-size:12.5px;padding:4px 0">暂无自定义光标图。点击右上角「＋ 上传自定义光标 PNG」即可添加专属指针。</div>';
      return;
    }
    box.innerHTML = gc.cursor.customs.map((c, idx) => `<div class="cur-custom-item">
      <img class="cur-thumb" src="${img('system', c.image)}" width="32" height="32" alt="">
      <div style="flex:1;min-width:140px">
        <div style="font-size:13px;font-weight:600">${esc(c.name)} <span class="faint" style="font-weight:400">(${esc(c.image)})</span></div>
        <div class="faint" style="font-size:12px">大小 ${c.size}px · 热点 (${c.hotX}, ${c.hotY})</div>
      </div>
      ${canWrite ? `<button type="button" class="small" data-cedit="${idx}">调热点与大小</button>
      <button type="button" class="quiet small" data-cdel="${idx}">删除</button>` : ''}
    </div>`).join('');
    $$('[data-cedit]', box).forEach(b => b.onclick = async () => {
      const i = Number(b.dataset.cedit);
      const updated = await cursorHotspotDialog(gc.cursor.customs[i]);
      if (!updated) return;
      gc.cursor.customs[i] = updated;
      drawCustomCursors();
      drawCursorRoles();
      drawAssetBindings();
    });
    $$('[data-cdel]', box).forEach(b => b.onclick = () => {
      const i = Number(b.dataset.cdel);
      const removed = gc.cursor.customs.splice(i, 1)[0];
      if (removed) {
        const ref = 'custom:' + removed.id;
        for (const role of v.cursorRoles || []) if (gc.cursor[role.key] === ref) gc.cursor[role.key] = 'default';
        for (const [k, val] of Object.entries(gc.cursor.assetBindings)) if (val === ref) delete gc.cursor.assetBindings[k];
      }
      drawCustomCursors();
      drawCursorRoles();
      drawAssetBindings();
    });
  };

  // ---------- 素材级默认鼠标绑定摘要 ----------
  const drawAssetBindings = () => {
    const box = $('#gcAssetBindingsBox', main);
    const entries = Object.entries(gc.cursor.assetBindings || {});
    const opts = currentCursorOptions();
    if (!entries.length) {
      box.innerHTML = '<div class="faint" style="font-size:12.5px">尚未给素材绑定默认鼠标形状。<a href="#/assets" class="linkbtn">前往「素材库与导入」为任意图片/行走图绑定 →</a></div>';
      return;
    }
    box.innerHTML = `<div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center">
      ${entries.map(([k, val]) => `<span class="cur-badge" title="${esc(k)}">
        ${cursorThumbHtml(val, opts, 16)}
        <span>${esc(k)} → ${esc(cursorLabel(val, opts))}</span>
        ${canWrite ? `<button type="button" data-abdel="${esc(k)}" style="border:0;background:transparent;color:inherit;padding:0 3px;cursor:pointer">×</button>` : ''}
      </span>`).join('')}
      <a href="#/assets" class="linkbtn" style="font-size:12px">在素材库管理全部 →</a>
    </div>`;
    $$('[data-abdel]', box).forEach(b => b.onclick = () => {
      delete gc.cursor.assetBindings[b.dataset.abdel];
      drawAssetBindings();
    });
  };

  drawCursorRoles();
  drawCustomCursors();
  drawAssetBindings();

  // ---------- 上传自定义光标 PNG ----------
  if ($('#gcUploadCurBtn', main)) {
    const fi = $('#gcUploadCurFile', main);
    $('#gcUploadCurBtn', main).onclick = () => fi.click();
    fi.onchange = async () => {
      const f = fi.files && fi.files[0];
      fi.value = '';
      if (!f) return;
      try {
        const r = await uploadFile('/api/studio/upload/cursor?name=' + enc(f.name), f);
        const id = 'c' + Date.now().toString(36).slice(-6);
        const baseName = f.name.replace(/\.[^.]+$/, '').slice(0, 24) || '自定义光标';
        const spec = { id, name: baseName, image: r.image, size: Math.max(16, Math.min(64, Math.max(r.width, r.height, 32))), hotX: 0, hotY: 0 };
        const edited = await cursorHotspotDialog(spec);
        gc.cursor.customs.push(edited || spec);
        $('#gcCurEnabled', main).checked = true;
        drawCustomCursors();
        drawCursorRoles();
        toast('已添加自定义光标，记得点击「保存全部设置」生效');
      } catch (e) { toast(e.message, true); }
    };
  }

  // ---------- 上传游戏图标 PNG ----------
  if ($('#sIconUploadBtn', main)) {
    const fi = $('#sIconFile', main);
    $('#sIconUploadBtn', main).onclick = () => fi.click();
    fi.onchange = async () => {
      const f = fi.files && fi.files[0];
      fi.value = '';
      if (!f) return;
      try {
        await uploadFile('/api/studio/upload/icon?name=' + enc(f.name), f);
        const pv = $('#sIconPreview', main);
        pv.src = '/api/studio/system/icon?v=' + Date.now();
        pv.hidden = false;
        $('#sIconHint', main).textContent = '已更新 icon/icon.png';
        toast('游戏图标已更新');
      } catch (e) { toast(e.message, true); }
    };
  }

  // ---------- 上传字体 ----------
  if ($('#sFontUploadBtn', main)) {
    const fi = $('#sFontFile', main);
    $('#sFontUploadBtn', main).onclick = () => fi.click();
    fi.onchange = async () => {
      const f = fi.files && fi.files[0];
      fi.value = '';
      if (!f) return;
      try {
        const r = await uploadFile('/api/studio/upload/font?name=' + enc(f.name), f);
        v.fonts = r.fonts || v.fonts;
        const sel = $('#sAdvFont', main);
        sel.innerHTML = opt(v.fonts, r.filename, '（引擎默认字体）');
        sel.value = r.filename;
        toast('已上传字体：' + r.filename + '，点击保存生效');
      } catch (e) { toast(e.message, true); }
    };
  }

  // ---------- 分辨率快捷预设 & 开始地图跳转 ----------
  $$('[data-res]', main).forEach(b => b.onclick = () => {
    const [rw, rh] = b.dataset.res.split(',').map(Number);
    $('#sAdvSw', main).value = rw; $('#sAdvSh', main).value = rh;
    $('#sAdvUw', main).value = rw; $('#sAdvUh', main).value = rh;
  });
  if ($('#sMap', main)) $('#sMap', main).onchange = () => {
    $('#sMapLink', main).href = '#/map/' + $('#sMap', main).value;
  };

  // ---------- 窗口色调与透明度实时预览 ----------
  const syncTonePreview = () => {
    const [r, g, b] = $$('[data-tone]', main).map(i => Math.max(-255, Math.min(255, Number(i.value) || 0)));
    const op = Math.max(0, Math.min(255, Number($('#sAdvWinOp', main).value) || 192));
    const cr = Math.max(0, Math.min(255, 42 + Math.round(r * 0.55)));
    const cg = Math.max(0, Math.min(255, 56 + Math.round(g * 0.55)));
    const cb = Math.max(0, Math.min(255, 86 + Math.round(b * 0.55)));
    const alpha = Math.max(0.25, Math.min(0.98, op / 255));
    const pv = $('#sTonePreview', main);
    pv.style.background = `linear-gradient(180deg, rgba(${cr},${cg},${cb},${alpha}), rgba(${Math.max(0, cr - 18)},${Math.max(0, cg - 18)},${Math.max(0, cb - 18)},${Math.min(1, alpha + 0.08)}))`;
  };
  $$('[data-tone]', main).forEach(i => i.oninput = syncTonePreview);
  $('#sAdvWinOp', main).oninput = syncTonePreview;
  syncTonePreview();

  // ---------- 音量滑块数字联动 ----------
  $$('[data-vol]', main).forEach(inp => inp.oninput = () => {
    const out = $(`[data-vol-val="${inp.dataset.vol}"]`, main);
    if (out) out.textContent = inp.value + '%';
  });

  // ---------- 试玩 & 启动器 & 保存 ----------
  $('#sysPlay', main).onclick = () => playGame({});
  $('#sysLaunch', main).onclick = async () => {
    try {
      const r = await api('system/launcher', {});
      toast(r.changed.length ? '已放好：' + r.cmd + '，双击就能玩' : '启动器已经是最新的：' + r.cmd);
      $('#sysLaunch', main).textContent = '更新双击启动器';
    } catch (e) { toast(e.message, true); }
  };

  const doSave = async () => {
    const soundsArr = [];
    $$('[data-snd]', main).forEach(s => { soundsArr[Number(s.dataset.snd)] = s.value; });
    const terms = {};
    $$('[data-term]', main).forEach(inp => { terms[inp.dataset.term] = inp.value; });
    const nextGc = {
      cursor: {
        ...gc.cursor,
        enabled: $('#gcCurEnabled', main).checked,
        showHoverLabel: $('#gcHoverLabel', main).checked,
        hoverGlow: $('#gcHoverGlow', main).checked,
        destinationStyle: $('#gcDestStyle', main).value,
      },
      controls: {
        wasdMove: $('#gcWasd', main).checked,
        clickToMove: $('#gcClickMove', main).checked,
        alwaysDashDefault: $('#gcAlwaysDash', main).checked,
        playerSpeed: Number($('#gcPlayerSpeed', main).value) || 4,
      },
      display: {
        pixelated: $('#gcPixelated', main).checked,
        characterShadow: $('#gcCharShadow', main).checked,
        autoWordWrap: $('#gcWordWrap', main).checked,
        messageBackground: Number($('#gcMsgBg', main).value),
        messagePosition: Number($('#gcMsgPos', main).value),
        textSpeed: Number($('#gcTextSpeed', main).value) || 0,
      },
      audio: {
        bgmVolume: Number($('[data-vol="bgmVolume"]', main).value),
        bgsVolume: Number($('[data-vol="bgsVolume"]', main).value),
        meVolume: Number($('[data-vol="meVolume"]', main).value),
        seVolume: Number($('[data-vol="seVolume"]', main).value),
        textBlipSe: $('#gcBlipSe', main).value,
        textBlipVolume: Number($('#gcBlipVol', main).value) || 45,
        textBlipPitch: Number($('#gcBlipPitch', main).value) || 105,
        textBlipInterval: Number($('#gcBlipInt', main).value) || 3,
      },
      save: {
        maxSavefiles: Number($('#gcMaxSaves', main).value) || 20,
      },
    };
    try {
      await api('system/update', {
        title: $('#sTitle', main).value,
        currency: $('#sCurrency', main).value,
        start: v.opening ? undefined : { map: Number($('#sMap', main).value), x: Number($('#sX', main).value), y: Number($('#sY', main).value) },
        party: party.length ? party : undefined,
        title1: $('#sT1', main).value,
        title2: $('#sT2', main).value,
        titleBgm: $('#sBgm', main).value,
        battleBgm: $('#sBattleBgm', main).value,
        victoryMe: $('#sVictoryMe', main).value,
        defeatMe: $('#sDefeatMe', main).value,
        gameoverMe: $('#sGameoverMe', main).value,
        drawTitle: $('#sDraw', main).checked,
        menu: $$('[data-menu]', main).map(c => c.checked),
        sounds: soundsArr,
        windowTone: $$('[data-tone]', main).map(i => Number(i.value) || 0),
        followers: $('#sFol', main).checked,
        advanced: {
          screenWidth: Number($('#sAdvSw', main).value) || 816,
          screenHeight: Number($('#sAdvSh', main).value) || 624,
          uiAreaWidth: Number($('#sAdvUw', main).value) || 816,
          uiAreaHeight: Number($('#sAdvUh', main).value) || 624,
          fontSize: Number($('#sAdvFontSize', main).value) || 26,
          mainFontFilename: $('#sAdvFont', main).value,
          windowOpacity: Number($('#sAdvWinOp', main).value),
        },
        options: {
          touchUI: $('#sOptTouchUI', main).checked,
          autosave: $('#sOptAutosave', main).checked,
          sideView: $('#sOptSideView', main).checked,
          battleSystem: Number($('#sOptBattleSys', main).value) || 0,
          displayTp: $('#sOptTp', main).checked,
          keyItemsNumber: $('#sOptKeyNum', main).checked,
          slipDeath: $('#sOptSlipDeath', main).checked,
          floorDeath: $('#sOptFloorDeath', main).checked,
        },
        terms,
        gameConfig: nextGc,
      });
      toast('游戏设置已保存');
      S.project = await api('project');
      drawProjSwitch();
    } catch (e) { toast(e.message, true); }
  };
  if ($('#sSave', main)) $('#sSave', main).onclick = doSave;
  if ($('#sSaveTop', main)) $('#sSaveTop', main).onclick = doSave;
}
