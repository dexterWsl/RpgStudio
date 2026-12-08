# 《晨曦村勇者启程录》新手村 RPG 演示工程

基于**原版 RPG Maker MZ 引擎**，严格使用 `rpgStudio` 现有功能（未修改任何 RPG Maker MZ 引擎代码、未修改 `rpgStudio` 核心代码、零手写 `355` 脚本指令、零捆绑独立 RPG Maker RTP 原始素材、不混入灯塔示例资源）构建的双地图传统 RPG 新手村演示工程。

覆盖玩法：**开场 `#弹窗` 起名、NPC 摆放与多状态对话、单事件随机走动与 `map/crowd` 批量随机移动村民、四态宝箱交互、招募队友组队与地图实时跟随、`#商店` 限购购买补给与装备、`#结算` 多条件集齐放行、地图暗雷随机战斗、明雷游荡追击怪、守门头目战、敌人自定义战斗立绘、主角双通道受击动作（侧视 9×6 战斗小人受击帧 + 动态分层立绘 `hit` 受击表情）、战斗结束后必掉+概率随机道具掉落**。

工具缺项与源码级问题记录请见同目录 [`TOOL_GAPS.md`](./TOOL_GAPS.md)。

## 一、前置条件与生成可导入/可试玩工程

为遵守 RPG Maker MZ 素材分发许可，本目录**不包含** RPG Maker MZ 运行时 JS 与官方 RTP 原始图块/音效文件，仅存放通过 `rpgStudio` 生成的 `data/*.json`、外部自绘原创 PNG 素材与 2 首原创合成无版权 BGM（`晨曦村落.ogg`、`试炼林地.ogg`）。

### 前置依赖（需本机已安装并授权的 RPG Maker MZ）

`prepare.cjs` 会在装配时从本机 RPG Maker MZ 的 `newdata`（或任意含完整原版室外素材的 MZ 工程目录）按需复制引擎运行时与以下基础 RTP 文件：

- 行走图与系统图：`img/characters/Actor1.png`、`img/characters/People1.png`、`img/system/Balloon.png`（及存在的 `Window.png`、`ButtonSet.png`、`IconSet.png`、`GameOver.png`、`Shadow1.png`、`Shadow2.png`、`States.png`、`Weapons1~3.png`）
- 室外图块集：`img/tilesets/Outside_A1.png`、`Outside_A2.png`、`Outside_A4.png`、`Outside_B.png`、`Outside_C.png`
- 基础音效：`audio/se/Door2.ogg`、`audio/se/Thunder9.ogg`

### 1. 一键装配可导入、可试玩的完整工程

在仓库根目录（例如 `E:\RonpaStudio-本地版`）执行：

```bash
node examples/dawn-village/prepare.cjs "C:/Program Files (x86)/Steam/steamapps/common/RPG Maker MZ/newdata"
```

（若 Windows 本机 Steam 或 KADOKAWA 默认路径已装有 RPG Maker MZ，也可省略第一个路径参数自动探测；第二个可选参数可指定自定义输出空目录，默认输出到 `data/examples/dawn-village`。）

### 2. 导入 `rpgStudio` 编辑与试玩步骤

1. **直接独立试玩**：打开生成的 `data/examples/dawn-village` 目录，双击其中的 `开始游戏.cmd` 即可启动试玩。
2. **导入 `rpgStudio` 查看与二次编辑**：
   - 启动 `rpgStudio`（`node app/start.js` 或双击根目录启动脚本）；
   - 在顶部「工程」页点击「导入本机文件夹」，选择 `data/examples/dawn-village`（建议选「原地打开」或「复制导入」）；
   - 导入后即可在 Web 界面查看两张地图、NPC 与宝箱事件、敌人立绘与随机掉落、小人侧视战斗图、分层动态立绘、商店脚本、任务与结算组，或点击右上角「试玩」直接运行。
3. **（可选）从空白 MZ 工程纯调 `/api/studio/...` 重新全量生成 `data/*.json`**：

```bash
node examples/dawn-village/build-with-studio.cjs "C:/Program Files (x86)/Steam/steamapps/common/RPG Maker MZ/newdata"
```

## 二、流程概览

1. **晨曦新手村（Map 1，`20×15`）**：
   - **开场 `#弹窗`**：自定义勇者姓名（默认「亚伦」），领取 `120G` 初始盘缠与任务【启程三准备】，老村长交代出村三项准备。
   - **传家宝箱 `(4, 4)`**：开启古树下四态宝箱，获得 `150G`、【精钢长剑】与【勇者徽章】。
   - **找队友组队 `(15, 5)`**：水井旁对话【游侠艾琳】，选择入队后艾琳在地图上实时尾随主角，并赠送 `疗伤草药 ×2`。
   - **杂货铺买道具 `(4, 10)`**：打开 `RpgStudio_Shop` 购买 `#限购 1` 的【远行干粮】（`50G`）以及草药、【精铁猎弓】、【旅人皮甲】。
   - **NPC 随机移动与对话**：【巡逻铁匠】单事件 `moveType = 1` 随机走动提醒穿戴装备；中央广场由 `map/crowd` 投放 3 名随机漫步且头顶定时冒 `#飘字` 闲聊的村民；老村长与北门守卫随进度切换对话。
   - **集齐核验放行 `(10, 1)`**：买下远行干粮且开箱、组队均完成后，结算组【核验出发准备】点亮 `出发准备就绪`，北门守卫让开道路，踏上北门双向出入口进入村外林地。
2. **晨曦村外·试炼林地（Map 2，`17×13`）**：
   - **暗雷随机战斗**：平均每 6 步（进图前 2 步保护）随机遭遇【翠林史莱姆】；入口路牌 `(9, 10)` 支持 `#恢复 全队`、`#免遇敌 20` 与恢复正常暗雷遇敌。
   - **明雷游荡追击怪与守门头目**：林地内有随机游荡且在 4 格内主动追击玩家的明雷史莱姆；北侧 `(8, 4)` 盘踞守门 Boss【荒原哥布林头目】（击败后永久消失）。
   - **敌人立绘、主角受击动作与战后随机掉落**：侧视战斗中左侧显示自定义史莱姆/哥布林头目立绘；主角被命中时右侧 `9×6` 侧视小人播放第 5 行后仰红闪星芒 `damage` 受击帧，右下角动态立绘同步切为 `hit` 受击咬牙表情；战斗胜利后按敌人 `drops` 概率表必掉战利品并 `1/2`、`1/3` 随机掉落【疗伤草药】、【幸运四叶草】。
   - **远征启程古碑 `(8, 2)`**：击败头目夺得【魔物讨伐证】后上前调查古碑，完成新手村启程闭环。

## 三、工具界面、正式接口与外部导入素材边界说明

为严格区分工具真实能力边界，本工程各环节的实现来源如下：

### 1. 工具现成 Web 界面 vs 正式后端 HTTP 接口

`examples/dawn-village/data/` 由 `build-with-studio.cjs` 启动真实 `createStudio` 服务后，100% 调用 `rpgStudio` 正式 HTTP 接口生成；未手写任何 `355` 脚本或手工拼接事件 JSON。各模块对应的 Web 界面与正式接口一一对应关系：

| 功能环节 | 工具内对应的 Web 界面位置 | 构建脚本调用的正式 HTTP 接口 |
| :--- | :--- | :--- |
| 素材上传与入库 | 「素材」页上传并选择分类（行走图/立绘/敌人图） | `POST /api/studio/upload/assets`、`POST /api/studio/assets/commit` |
| 小人行走/侧视战斗图绑定 | 「人物 -> 小人」面板（支持导入外部 PNG 或纸娃娃） | `POST /api/studio/doll/save` |
| 角色属性与开启侧视战斗 | 「人物 -> 角色」面板（选侧视战斗图自动开 `optSideView`） | `POST /api/studio/actor/update`、`POST /api/studio/actor/create` |
| 分层立绘与受击表情联动 | 「人物 -> 分层立绘」与「插件 -> 动态立绘」面板 | `POST /api/studio/layered-portrait`、`POST /api/studio/plugin/animated-portrait` |
| 物品、武器、防具定义 | 「人物 -> 物品与装备」面板 | `POST /api/studio/inventory/save` |
| 敌人立绘、属性与随机掉落 | 「人物 -> 敌人」面板（战斗图像 + 3 栏 `1/N` 掉落） | `POST /api/studio/enemy/save` |
| 图块集通行度与地图绘制 | 「图块集」面板与「地图」画布 | `POST /api/studio/tileset/save`、`POST /api/studio/map/create`、`map/update`、`map/tiles` |
| 地图暗雷与明雷敌人摆放 | 「地图 -> 敌人」抽屉（随机遇敌/追踪范围/摆放游荡怪） | `POST /api/studio/map/enemies/save`、`POST /api/studio/map/enemies/place` |
| 双向门与批量随机人群 | 地图快捷摆放「出入口」「随机人群」 | `POST /api/studio/map/door`、`POST /api/studio/map/crowd` |
| 事件多页条件、随机移动、头顶标识 | 事件编辑器「页设置」（`moveType=1`、持有物品条件）与头顶标识 | `POST /api/studio/event/create`、`page/add`、`page/settings`、`mark/set` |
| 对话、组队、限购商店、任务与结算组 | 事件剧本编辑框、创作中心「游戏开场 / 任务 / 结算组」 | `POST /api/studio/text`、`opening/save`、`quest/save`、`settlement/save`、`name` |
| 队员跟随设置与工程体检 | 「系统」页与顶部「体检」面板 | `POST /api/studio/system/update`、`GET /api/studio/check` |

### 2. 哪些素材仅是外部绘制/合成后导入（非工具内置生成）

- **外部离线绘制后经正式接口导入的原创图像**（源码见 `generate-art.py`）：
  - 主角 `勇者亚伦` 与队友 `游侠艾琳` 的 `3×4` 行走图、`3×4` 攻击图与 **`9×6` 侧视战斗图**（因内置纸娃娃 `web/js/doll.js` 漏写 `damage` 受击关节位移分支，见 `TOOL_GAPS.md`，故外部绘制包含第 5 行 3 帧后仰红闪星芒受击动作的 `9×6` PNG 后通过 `doll/save` 导入）；
  - 3 张对话半身立绘（`勇者_坚定`、`艾琳_微笑`、`村长_慈祥`）；（注：右下角动态分层立绘部件 `img/rpgStudioPortraitParts/*` 由工具内置 `POST /api/studio/layered-portrait/demo` 生成，并绑定 `#身体 受伤` 的 `hit` 受击程序）；
  - 2 张敌人透明战斗立绘（`翠林史莱姆`、`荒原哥布林头目`，同时导入 `enemies` 与 `sv_enemies` 目录）与 2 张明雷怪物行走图（`$翠林史莱姆`、`$哥布林头目`）；
  - 4 态开合宝箱行走图（`!$传家宝箱`）。
- **外部离线合成的无版权原创音频**：`audio/bgm/晨曦村落.ogg` 与 `audio/bgm/试炼林地.ogg`（由数学波形合成，独立于灯塔示例与官方 RTP）。
- **本机已授权引擎提供的 RTP 素材**：`Outside_*` 图块、`Actor1/People1` 村民行走图、系统 UI 图与 `Door2/Thunder9` 音效，均由 `prepare.cjs` 在本机从 MZ `newdata` 复制。

## 四、自动试玩已验证项与未验证边界

### 1. 无头 Chromium（60Hz 逐帧步进）自动试玩已真实跑通项

1. **标题与开场 `#弹窗`**：启动 `Scene_Title` 进入新游戏，`#弹窗` 输入框填入「勇者亚伦」提交后 `$gameActors.actor(1).name()` 更新为「勇者亚伦」，初始金币 `120G` 与任务接取正常。
2. **NPC 随机移动与头顶飘字**：在村内等待 210 帧，实测单事件随机走动的【巡逻铁匠】与 `map/crowd` 批量生成的村民共 `4/5` 名自主改变了地图坐标，广场村民头顶正常冒出 `#飘字` 闲聊气泡。
3. **未集齐前北门拦截**：未收集完成前与 `(10, 2)` 北门守卫对话，守卫阻挡通行并逐项播报缺失准备。
4. **宝箱开箱交互**：步行至 `(4, 5)` 朝上按确定键开启【传家宝箱】，贴图切换为开箱页，金币增至 `270G` 并获得【精钢长剑】、【勇者徽章】（`已开宝箱 = true`）。
5. **队友招募与地图跟随**：步行至 `(15, 6)` 对话【游侠艾琳】并选第一项入队，`$gameParty.members().length === 2` 且 `$gamePlayer.followers().visibleFollowers().length === 1`，移动时艾琳在地图上实时跟随主角。
6. **`StudioShop` 限购商店与结算组放行**：步行至 `(4, 11)` 进入 `StudioShop`，按键实际购入 `#限购 1` 的【远行干粮】、【精铁猎弓】与【旅人皮甲】（余 `115G`）；退出商店后并行事件页（`itemValid` 持有远行干粮）自动触发 `#结算 核验出发准备`，`出发准备就绪` 置为 `true`，北门通道解锁。
7. **双向门跨图传送**：踏上北门 `(10, 1)` 正常传送至 Map 2【晨曦村外·试炼林地】`(8, 11)`。
8. **地图暗雷随机战斗与敌人立绘**：在林地南侧道路来回走动真实触发暗雷随机遇敌切入 `Scene_Battle`（`$gameSystem.isSideView() === true`），左侧正确渲染【翠林史莱姆】立绘，右侧渲染双人侧视小人。
9. **主角双通道受击动作捕获**：史莱姆先手攻击命中主角（HP `130 -> 103`）瞬间，实测捕获到主角 `Sprite_Actor._motion === Sprite_Actor.MOTIONS.damage`（`index === 4`，播放后仰红闪星芒受击帧），且右下角动态立绘同步切换为 `hit` 受击表情。
10. **明雷追击、头目战与战后概率随机掉落**：实测验证了林地路牌 `#恢复 全队` 与 `#免遇敌 20`、明雷游荡史莱姆靠近追击触发战斗，以及 `(8, 4)`【荒原哥布林头目】立绘战斗；多次战斗结算分别真实掷出必掉物品（【史莱姆凝露】、【魔物讨伐证】）及 `1/2`、`1/3` 概率随机掉落（【疗伤草药】、【幸运四叶草】），双人升至 `Lv.2`，头目战后永久消失。
11. **终局古碑闭环与零报错**：穿过原头目格调查 `(8, 2)`【远征启程古碑】完成双人立绘对话、`#字幕` 与 `试炼通关启程 = true`，全程浏览器 `window.onerror` / `unhandledrejection` 异常数为 `0`，`GET /api/studio/check` 体检问题数为 `0`。

### 2. 自动试玩尚未覆盖、仍待本机人工验收的项

1. **桌面外放音频听感与战斗音乐过渡**：无头浏览器在 `--mute-audio` 静音模式下测试（仅确认 `.ogg` 加载无 404），原创合成 BGM 与音效的实际外放音量平衡，以及因工具暂无 `battleBgm` 设置而沿用地图 BGM 进入战斗的听感需在 Windows 桌面确认。
2. **主菜单「装备」UI 逐键穿戴手感**：自动试玩在商店购装后通过调用引擎原生 `actor.changeEquip(...)` 验证了武器防具可穿戴性与攻击/防御加成（`heroAtk: 12 -> 24, heroDef: 12 -> 20, eileenAtk: 12 -> 21`），未逐层按键走完 `Esc -> 装备` 菜单界面；同时因 `blank.js` 默认职业仅开放类型 1 武器而把长剑和猎弓统一归入类型 1 的展示细节待人工确认。
3. **战斗中途逃跑与全灭边界**：自动试玩均以战斗胜利推进，尚未人工测试在暗雷/明雷战点选「逃跑」后的地图碰撞脱离手感，以及队伍全灭回标题的流程。
4. **Windows 浏览器打开 `rpgStudio` 前端的二次可视化编辑体验**：后端已校验所有剧情事件 `script.editable === true`，在 Windows 本机浏览器中拖拽事件、调整敌人掉落率并二次保存的操作手感待拉取分支后实机验收。
