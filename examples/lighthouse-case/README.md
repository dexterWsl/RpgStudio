# 海岬灯塔伪装案

这是 rpgStudio 的 RPG Maker MZ 示例工程。白天回放和雨夜勘查使用同一张地图，演示图层、通行格、天气、手电、气泡、静态立绘和台词配音。完成一笔画和推箱子并找到五处线索后，变量组「证据齐全」开启，玩家可以沿走廊追上守塔人。

## 生成并打开

在仓库根目录运行下面的命令。将参数换成本机 RPG Maker MZ 安装目录中的 `newdata` 文件夹。生成器从中取用原版引擎、图块、行走图和音效，默认将工程写到 `data/examples/lighthouse-case`。可加第二个参数指定空的输出目录。

```powershell
node examples/lighthouse-case/prepare.cjs "C:\RPG Maker MZ\newdata"
```

打开 rpgStudio，在「工程」里导入生成的目录。也可以运行下面的命令直接打开工程。

```powershell
node app/studio/server.js --project data/examples/lighthouse-case
```

在地图 1 查看「侦查主流程」事件，在「数值」查看「证据齐全」变量组。试玩时按确认键推进对话、方向键移动，机关中按 `R` 重置。生成的工程也可以用其中的 `开始游戏.cmd` 启动。这个示例使用静态立绘。

使用 RPG Maker MZ 制作。©Gotcha Gotcha Games Inc./YOJI OJIMA 2020。RPG Maker MZ 引擎与原版素材依照原厂授权使用，提取、修改和另行分发适用原厂条款。 [RPG Maker MZ 使用协议](https://rpgmakerofficial.com/product/MZ_help-en/02.html)
