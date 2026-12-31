# rpgStudio

**[下载最新发行版](https://github.com/dexterWsl/RpgStudio/releases/latest)** · [2026.12.31 更新说明](https://github.com/dexterWsl/RpgStudio/releases/tag/v2026.12.31)

本版新增小游戏方案编辑、暗牌对决和离线网页导出，扩展 NPC 日程、昼夜光照与剧情进度管理。Windows 用户下载 `win-x64.zip`，解压后双击「启动.cmd」。压缩包内的「更新说明.md」提供新手教学入口和升级指引。

RPG Maker **MZ / MV** 的剧情编辑器。用来看懂一个游戏的剧情结构、改台词、加事件，不需要任何第三方依赖。

主流程是 **导入 RPG Maker 工程 → 识别原有数据与演出 → 转成工具写法 → 用同一套写法编辑、试玩和导出**。

- 只在本机跑：只听 `127.0.0.1`，没有登录，没有账号。
- 无损：打开不改直接保存一定不改数据，改一句只动那一句；写盘前自动备份。
- 认识具体游戏之外的一切：约定写在 `profiles/` 里（`generic` 通用、`example` 示例）。

详细说明见 **[app/studio/README.md](app/studio/README.md)**（功能、地图编辑、剧情进度、场景、回想房、代码结构）。

## 直接使用（自带运行环境）

双击 **`启动.cmd`**。第一次用会先检查环境，然后自动打开 <http://127.0.0.1:8700/studio>。
导入游戏：选本机文件夹（复制一份 / 直接改原文件夹）或者上传 zip。

环境有问题时双击 **`检查环境.cmd`**，会一项项列出 Node.js、程序文件、data 能不能写、端口能不能用。
更多见 **[使用说明.txt](使用说明.txt)**。

> 在**仓库里**双击 `启动.cmd`：检查完环境会先用 `tools/build-release.js` 打一次发布包（`dist\`，约十几秒），再启动编辑器——这样发出去的包永远是当前代码。发布包本身不带 `tools\`，不会打包。不想打包就 `启动.cmd --no-pack`，只想打包就 `--pack`。

## 从源码跑

需要 Node.js 18 以上。

```bash
# 直接改游戏目录（保存前自动备份）
node app/studio/server.js --project "D:\Games\我的游戏"

# 什么都不指定：打开后在「工程」里导入游戏
node app/studio/server.js
```

参数：`--port 8700`、`--host 127.0.0.1`、`--profile generic|example`、`--read-only`、`--projects <导入的游戏放哪>`。

回归测试（只读，需要一个 RPG Maker 工程）：

```bash
node app/studio/test/roundtrip.js "D:\Games\我的游戏"   # 改台词必须无损
node app/studio/test/progress.js  "D:\Games\我的游戏"   # 剧情进度自检
```

## 示例工程

[海岬灯塔伪装案](examples/lighthouse-case/README.md) 演示同地图图层切换、雨夜手电、配音、变量组、一笔画、推箱子和追捕。包含完整演示的发行包启动后，选择游戏页顶部有「查看工程」和「直接试玩」。

## 素材工具

编辑器左侧「工具」包含「改图」和「制作图块集」。导入素材时，可以对单张 CG 点「处理 CG」，调整之后选择下载 PNG 或导入当前游戏。

「制作图块集」可以一次打开多张桌椅、食物等小图，在 A5、B–E 页上手动摆放或自动排版。可以逐页下载 PNG，也可以把填过的页导入游戏并创建图块集。图块集页面内有规格、通行设置和地图使用教程。

### 独立改图工具

游戏画面是 **1104×621**，RPG Maker 的「显示图片」又是按 1:1、左上角对齐画的——所以 CG / 立绘必须正好是 1104×621，不然只会露出左上角一块。

双击 **`tools\改图.cmd`**（需要 Python 3 + Pillow）打开独立改图工具：

- 打开任意图片（JPG / PNG / WebP 都行，透明底保留）；**也可以直接从资源管理器把图拖进窗口**（或 Ctrl+O）；
- 左键拖动摆位置、滚轮缩放（以鼠标那点为中心）、方向键微调 1 像素（Shift 是 10）；
- 画面框外面那圈会变暗，**那里就是会被裁掉的部分**——想只留半身，就把人放大、把上半身拖进框里；
- `F` 适应画面、`H` 适应高度、`W` 适应宽度、`1` 原大小、`G` 居中、`C` 参考线；
- 背景可选「透明 / 白色 / 黑色」（导出时生效）；
- `Ctrl+S` 导出，默认文件名 `原名字_1104x621.png`。

不联网、不调用模型，只用 Pillow 拼一下像素。

## 目录

```text
启动.cmd / 检查环境.cmd   本地版入口（Windows）
使用说明.txt              本地版使用说明
app/start.js              本地版启动器：检查环境 → 起服务 → 开浏览器
app/studio/               编辑器本体（server / handler / core / routes / profiles / web）
runtime/node/             本地版自带的 Node.js（不进仓库，发布时打进去）
tools/build-release.js    打发布包
tools/改图/               独立改图工具，入口为 tools/改图.cmd
data/                     你的东西：导入的游戏、备份、设置（不进仓库）
```

## 发布（做一个「下载就能用」的版本）

发布包 = `app/` + 两个 `.cmd` + 说明 + **一份 Node.js**，压成一个 zip。用户解压、双击 `启动.cmd`，什么都不用装。

仓库里**不放** `runtime/node/`（80 多 MB，还不该进 git），它在打包时才下载并塞进去。

### 自动发布（推荐）

`.github/workflows/release.yml` 已经配好：**打 tag 就出包**。

```bash
git tag v2026.11.04
git push origin v2026.11.04
```

在 `docs/releases/<版本号>.md` 编写本版更新说明。Actions 会跑语法检查、打两个包、生成 `.sha256`，并将同一份说明放在发布页和压缩包根目录。

也可以在仓库页面手动触发：Actions → 发布 → Run workflow。

### 本地打包

```bash
node tools/build-release.js                              # 用 app/version.json 的版本号，下载 Node 后打包
node tools/build-release.js --version v2026.11.04        # 指定版本（开头的 v 会去掉）
node tools/build-release.js --runtime .\runtime\node     # 不联网，直接用现成的 runtime\node
node tools/build-release.js --no-runtime --out dist-lite # 轻量包：不带 Node.js
node tools/build-release.js --runtime .\runtime\node --demo-mz "D:\RPG Maker MZ\newdata" # 打入可直接试玩的灯塔演示
```

`--demo-mz` 只在制作完整演示包时使用，指向含原版图块和角色素材的 RPG Maker MZ 工程。已准备好的完整演示也可放到 `bundled/lighthouse-case.zip` 供打包时复用。随包演示在首次打开时会生成本地工作副本。

产物在 `dist/`：

| 文件 | 大小 | 说明 |
| --- | --- | --- |
| `rpgStudio-<版本>-win-x64.zip` | ~33 MB | 自带 Node.js，Windows 解压即用 |
| `rpgStudio-<版本>-lite.zip` | ~0.3 MB | 只有编辑器，需要电脑上已装 Node.js 18+（跨平台） |
| `*.sha256` | | 校验和 |

打包时会自动用**打进去的那个 node** 跑一遍 `--check`（Node.js / 程序文件 / 数据目录 / 端口），不过就直接失败，不会产出坏包。zip 由编辑器自己的 `core/zip.js` 写（带 UTF-8 文件名标记，Windows 资源管理器解压中文名不会乱码）。

发布前记得：改 `app/version.json` 的 `version`（或打包时用 `--version` 覆盖）、补 `LICENSE`。

## 许可

[MIT](LICENSE)。发布包里另带 `runtime/node/LICENSE`（Node.js 自己的许可，OpenJS Foundation）。
