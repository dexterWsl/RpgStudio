'use strict';
// 工程列表 / 导入游戏（不需要当前有能打开的游戏，所以都是 free / upload）
//   GET  projects                  工程列表（标题、引擎、地图数、当前是哪个）
//   POST projects/use {id}         切换
//   POST projects/folder {path, mode: copy|inplace, name}   导入本机文件夹
//   POST upload/game?name=x.zip    上传 zip 导入（请求体就是文件）
//   POST projects/rename {id, name}、projects/remove {id, deleteFiles}
//   GET  projects/export?id=       对照原版导出补丁（zip）
//   POST projects/baseline {id, path}  用这个文件夹重拍原版
//   POST projects/merge {id, upstream, out}  把当前改动合进新版本，写到新文件夹
//   GET  projects/engines          本机默认引擎和可选来源
//   POST projects/new {title, hero, engine?, copyAssets?, saveDefault?}   新建空白游戏，省略 engine 使用默认 MZ
//   POST projects/lighthouse-example   打开随包的完整示例
const fs = require('fs');
const path = require('path');
const { need, UserError } = require('../lib/util.js');
const { writeZip } = require('../core/zip.js');
const Blank = require('../core/blank.js');
const Patch = require('../core/patch.js');
const exampleZip = path.resolve(__dirname, '../../../bundled/lighthouse-case.zip');
const exampleTitle = '海岬灯塔伪装案';
const exampleSource = '随包演示 · 海岬灯塔伪装案';
const isExample = p => p.source === exampleSource;

module.exports = function (ctx) {
  const reg = ctx.registry;
  const off = () => need(reg, '这个服务没有打开工程列表（只有本机版 / 编辑器里有）');
  const maxUpload = ctx.maxUpload;
  const openingExamples = new Map();
  const engineHome = () => path.join(path.dirname(reg.dir()), 'engines', 'mz');
  const installedEngines = () => ctx.canConfigure() ? Blank.findRpgMakerMZ().map(Blank.engineInfo).filter(info => info.ok) : [];
  const view = () => {
    off();
    const cur = reg.current();
    return {
      current: cur ? cur.id : '',
      dir: reg.dir(),
      canImportFolder: ctx.canConfigure(),
      lighthouseExample: fs.existsSync(exampleZip) ? exampleTitle : '',
      list: reg.list().map(p => {
        const info = reg.inspectGame(p.gameDir);
        return { id: p.id, name: p.name, mode: p.mode, builtin: !!p.builtin, gameDir: p.gameDir, source: p.source || '', addedAt: p.addedAt || 0, hasBaseline: !!reg.baselineDir(p), ok: info.ok, error: info.error || '', title: info.title || '', engine: info.engine || '', maps: info.maps || 0, encryptedImages: !!info.encryptedImages };
      }),
    };
  };
  return {
    free: {
      get: {
        projects: () => view(),
        'projects/engines'() {
          off();
          const cached = Blank.engineInfo(engineHome());
          const installed = installedEngines();
          const preferred = cached.ok ? cached : installed[0];
          const installs = installed.map(info => ({ path: info.dir, label: 'RPG Maker MZ 自带的空白工程', version: info.version, newdata: true }));
          const games = reg.list().filter(p => !isExample(p)).map(p => ({ p, e: Blank.engineInfo(p.gameDir) })).filter(x => x.e.ok)
            .map(x => ({ project: x.p.id, label: x.p.name, version: x.e.version || '', path: x.p.gameDir }));
          return { default: preferred ? { version: preferred.version, cached: cached.ok } : null, installs, games, canBrowse: ctx.canConfigure() };
        },
        'projects/folders'(q) {
          off();
          need(ctx.canConfigure(), '只有管理员能浏览这台电脑上的文件夹；普通账号请上传游戏 zip');
          const selected = String(q('path') || '').trim();
          if (!selected) {
            const roots = process.platform === 'win32'
              ? 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map(c => c + ':\\').filter(p => fs.existsSync(p))
              : ['/'];
            return { path: '', parent: '', folders: roots.map(p => ({ name: p, path: p, game: false })), game: false };
          }
          const dir = path.resolve(selected);
          let entries;
          try { entries = fs.readdirSync(dir, { withFileTypes: true }); }
          catch { throw new UserError('打不开这个文件夹，请检查路径或选择其他文件夹'); }
          const isGame = p => ['data/System.json', 'www/data/System.json'].some(f => fs.existsSync(path.join(p, f)));
          const folders = entries.filter(e => e.isDirectory() && !e.name.startsWith('.'))
            .sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'))
            .map(e => { const p = path.join(dir, e.name); return { name: e.name, path: p, game: isGame(p) }; });
          const parent = path.dirname(dir);
          return { path: dir, parent: parent === dir ? '' : parent, folders, game: isGame(dir) };
        },
        'projects/export'(q) {
          off();
          const p = reg.get(String(q('id') || ''));
          need(p, '没有这个工程');
          need(!p.builtin, '内置工程请用它自己的导出');
          const baseline = reg.baselineDir(p);
          need(baseline, '请先指定原版文件夹');
          const buf = writeZip(Patch.buildExport(baseline, p.gameDir).entries);
          const fname = `${p.name}-改动-${new Date().toISOString().slice(0, 10)}.zip`;
          return { raw: { status: 200, type: 'application/zip', headers: { 'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(fname)}`, 'content-length': buf.length }, body: buf } };
        },
      },
      post: {
        async 'projects/lighthouse-example'() {
          off();
          need(fs.existsSync(exampleZip), '这个安装包里没有灯塔演示');
          const existing = reg.list().find(p => isExample(p) && reg.inspectGame(p.gameDir).ok);
          if (existing) {
            reg.use(existing.id);
            return { id: existing.id };
          }
          const workspace = reg.dir();
          let opening = openingExamples.get(workspace);
          if (!opening) {
            opening = reg.importZip(exampleZip, { name: exampleTitle, source: exampleSource })
              .finally(() => openingExamples.delete(workspace));
            openingExamples.set(workspace, opening);
          }
          try {
            return { id: (await opening).project.id };
          } catch (err) { throw new UserError(err.message); }
        },
        'projects/new'(b) {
          off();
          const title = String(b.title || '').trim();
          need(title, '给游戏起个名字');
          const source = b.engine;
          const cached = Blank.engineInfo(engineHome());
          const id = 'p' + Date.now().toString(36) + require('crypto').randomBytes(2).toString('hex');
          let r, info;
          try {
            if (source?.project) {
              const project = reg.get(String(source.project));
              need(project, '没有这个工程');
              need(!isExample(project), '随包演示的引擎和素材供该游戏使用，请选择自己的 MZ 引擎来源');
              info = Blank.engineInfo(project.gameDir);
            } else if (source) {
              need(ctx.canConfigure(), '只有管理员能从这台电脑上的文件夹拷引擎');
              const selected = String(source.path || '').trim().replace(/^["']|["']$/g, '');
              need(selected, '请选择 RPG Maker MZ 的 newdata 文件夹或一个 MZ 工程');
              info = Blank.engineInfo(selected);
            } else if (cached.ok) {
              info = cached;
            } else {
              const installed = installedEngines()[0];
              need(installed, '本机还没有默认 MZ 引擎。首次创建时请选择 MZ 的 newdata 文件夹或已有的 MZ 工程。');
              info = Blank.installEngine(installed.dir, engineHome());
            }
            need(info.ok, info.error);
            if (source && b.saveDefault && !cached.ok && ctx.canConfigure()) {
              const saved = Blank.installEngine(info.dir, engineHome());
              need(saved.ok, saved.error);
              if (!b.copyAssets) info = saved;
            }
            r = Blank.createGame(path.join(reg.dir(), id), {
              title, engineDir: info.dir, copyAssets: !!source && !!b.copyAssets, hero: String(b.hero || '').trim().slice(0, 20) || '主角',
            });
          }
          catch (err) { throw new UserError(err.message); }
          const project = reg.add({ id, name: String(b.name || '').trim() || r.title, gameDir: r.dir, mode: 'copy', source: '新建（引擎：' + info.dir + '）' });
          return { project, info: reg.inspectGame(r.dir), engine: { version: info.version, assets: r.assets }, view: view() };
        },
        'projects/use'(b) { off(); try { reg.use(String(b.id || '')); } catch (e) { throw new UserError(e.message); } return view(); },
        'projects/rename'(b) { off(); try { reg.rename(String(b.id || ''), b.name); } catch (e) { throw new UserError(e.message); } return view(); },
        'projects/baseline'(b) {
          off();
          need(ctx.canConfigure(), '只有管理员能指定本机上的原版文件夹');
          need(String(b.path || '').trim(), '选原版游戏的文件夹');
          try { reg.setBaseline(String(b.id || ''), b.path); } catch (e) { throw new UserError(e.message); }
          return view();
        },
        'projects/merge'(b) {
          off();
          need(ctx.canConfigure(), '只有管理员能把补丁合进本机上的新版本');
          const p = reg.get(String(b.id || ''));
          need(p, '没有这个工程');
          need(!p.builtin, '内置工程不用这个合并');
          const baseline = reg.baselineDir(p);
          need(baseline, '请先指定原版文件夹');
          need(String(b.upstream || '').trim(), '选新版本的文件夹');
          need(String(b.out || '').trim(), '填结果文件夹');
          try { return Patch.merge({ baselineDir: baseline, oursDir: p.gameDir, upstreamDir: b.upstream, outDir: b.out }); }
          catch (e) { throw new UserError(e.message); }
        },
        'projects/remove'(b) {
          off();
          try { reg.remove(String(b.id || ''), !!b.deleteFiles); } catch (e) { throw new UserError(e.message); }
          return view();
        },
        async 'projects/folder'(b) {
          off();
          // 云端：服务器上的文件夹（包括别人的工作区）只有管理员能导入；普通用户用上传 zip
          need(ctx.canConfigure(), '只有管理员能导入服务器上的文件夹，请用「上传压缩包」');
          need(String(b.path || '').trim(), '填游戏文件夹的路径');
          let r;
          try { r = await reg.importFolder(b.path, { mode: b.mode === 'inplace' ? 'inplace' : 'copy', name: b.name }); }
          catch (e) { throw new UserError(e.message); }
          return { project: r.project, info: r.info, view: view() };
        },
      },
    },
    upload: {
      async 'upload/game'(req, q) {
        off();
        const name = String(q('name') || 'game.zip');
        need(/\.zip$/i.test(name), '只支持 zip 压缩包（rar / 7z 请先转成 zip，或者用「本机文件夹」导入）');
        const tmp = path.join(reg.dir(), '_uploads', Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8) + '.zip');
        await ctx.saveUpload(req, tmp, maxUpload());
        try {
          const kind = Patch.classifyArchive(tmp);
          if (kind === 'patch' || kind === 'overlay') {
            const p = reg.current();
            need(p && !p.builtin, '先导入原游戏，再把改动包拖进来');
            const baseline = reg.baselineDir(p);
            need(baseline, '先导入原游戏，再把改动包拖进来');
            const applied = await Patch.applyArchive(baseline, p.gameDir, tmp, { backupsDir: reg.backupsDir(p) });
            return { applied: applied.length, project: p, info: reg.inspectGame(p.gameDir), view: view() };
          }
          const r = await reg.importZip(tmp, { name: q('title') || '', source: name });
          return { project: r.project, info: r.info, files: r.files, view: view() };
        } catch (e) { throw new UserError(e.message); }
        finally { fs.rm(tmp, { force: true }, () => { }); }
      },
    },
  };
};
