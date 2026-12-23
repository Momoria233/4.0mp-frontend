# BAO 4.0 · 用 Ren’Py 写剧情

从仓库根目录运行 `git submodule update --init --recursive`。这里的 `story/` 固定了 [bao4.0re-story](https://github.com/Momoria233/bao4.0re-story) 的一个提交，实际剧本在 `story/story/`。网页和小程序共用同一个解析器。

将改稿推送到剧情 main 后，[Sync story](https://github.com/Momoria233/4.0mp-frontend/actions/workflows/sync-story.yml) 每 5 分钟检查一次，排队可能延迟。检测到新提交后，工作流构建网页、编译小程序剧情并测试两端，成功才推送前端 main。可点 Run workflow 立即检查。网页预览单独发布。普通拉取只需 `git pull --ff-only` 后执行 `git submodule update --init --recursive`，会恢复当前前端记录的版本。若需在本机手动升级到最新 main，先确认子模块没有未提交改动，再运行以下命令。

```powershell
git submodule update --remote --checkout story
npm.cmd run story
npm.cmd test
npm.cmd run check:wechat
git diff --submodule=log -- story
```

检查结果后，将 `story` 指针、`tools/vn-images.json`、`ba-only/data/chapters.js`、`ba-only/assets/vn` 和阅读器的取景文件一并提交到前端。网页部署单独使用剧情仓库的 `dist/`。

原稿见 [script.docx](../story/story/assets/script.docx)。剧本以《勇者日志》为题，共用声明在 [script.rpy](../story/story/game/script.rpy)，目录顺序和内部标记在 [chapters.json](../story/story/chapters.json)。

| 章节 | 文件 | 场景 |
| --- | --- | --- |
| 序章 · 意料之外的新地图 | [arrival.rpy](../story/story/game/scene/arrival.rpy) | 钢铁大陆、天坛 |
| 第一幕 · 不在计划里的收获 | [signal.rpy](../story/story/game/scene/signal.rpy) | 永定门、珠市口、前门 |
| 第二幕 · 有人在等我们 | [palace.rpy](../story/story/game/scene/palace.rpy) | 故宫 |
| 第三幕 · 把这座城记下来 | [hill.rpy](../story/story/game/scene/hill.rpy) | 景山、空间夹层 |
| 第四幕 · 请把我也写进去 | [lake.rpy](../story/story/game/scene/lake.rpy) | 什刹海 |
| 第五幕 · 这一次，我们一起 | [beacons.rpy](../story/story/game/scene/beacons.rpy) | 鼓楼至地坛 |
| A · 下一次，还要一起来 | [ending_a.rpy](../story/story/game/scene/ending_a.rpy) | 地坛、归途 |
| B · 还没有到最后一页 | [ending_b.rpy](../story/story/game/scene/ending_b.rpy) | 地坛入夜，仅内部试演 |

场内激活后开放序章。扫描会场线索后开放第一至第五幕。活动存档开放结局 A。标有 `internal: true` 的章节会检查语法，正文不会写入游客或开发预览的 chapters.js。只复制公开章节使用的素材。B 从信标未能同步的情形开始，单独试读，勿接在第五幕的成功通道之后。

原稿中重复的终战仅演出一次。现场游戏以注释标出位置，永定门有一次不影响结局的拼图选择。没有接入现场积分或舞台计时。

## 三种预览方式

- `npm.cmd run story` 将 .rpy 编译到 `ba-only/data/chapters.js`，同时复制引用的美术和音频。在微信开发者工具中导入项目根目录即可查看游客版。编译只依赖 Node.js。
- `npm.cmd run preview` 同时生成 `build/preview`。在微信开发者工具导入这个目录，点「开发预览」切到「场内」并设为「已激活」。从剧情页阅读序章。再模拟「发现线索」进入第一幕，试试自动播放、回看和选项。切到「存档」检查结局 A。
- `npm.cmd run renpy` 将原稿原样复制到 [build/renpy](../build/renpy)，附带桌面选章菜单。用 Ren’Py SDK 启动该目录可直接试演任意章节。默认使用本机的 Noto Sans SC，其他机器可以运行 `npm.cmd run renpy -- "C:/Windows/Fonts/msyh.ttc"` 指定中文字体。这个工程只用于本地试演，字体不会进入微信工程。改稿后重新生成，勿改输出目录。

微信用原生界面展示字幕、存档和选择。桌面工程使用 Ren’Py 自己的界面，供检查对白、人物、音乐和顺序。两边的存档互不影响。

## 场景与立绘

[素材目录](../story/story/assets) 和 [分章脚本](../story/story/game/scene) 归剧情仓库维护。在独立仓库修改实拍图、取景或立绘后，根据 [剧情工程说明](../story/README.md) 重新导出。实拍镜头来自 `assets/photos`，手账镜头已撤下，日志相关文字仍保留。没有实拍的场景和特效仍用插画。内部结局的源码在公开剧情仓库中可见，前端不打包该结局。

前端的 `npm.cmd run story` 只处理公开章节引用的图，按照内容哈希复用已提交的 WebP。首次加入或替换背景时需要 ImageMagick 7。数字编号的照片保留原构图，由 `web/framing.js` 与 `web/framing.css` 决定取景。脚本自动将它们复制到小程序阅读器目录。普通检出可以直接用 Node.js 22 编译。

两人各使用一套服装和表情。老师是视点角色，通讯和其他配角用姓名框及旁白表现。当前脚本没有配乐。

阅读器用白字显示姓名，旁边的蓝字来自 [controller.js](../ba-only/pages/player/controller.js) 的 `affiliations`。键名取角色的 `image` 标签，省略时用角色变量名。没有配置就只显示姓名。角色的 `color` 仍用于回看。更换立绘后，可在 [index.wxss](../ba-only/pages/player/index.wxss) 的 `.actor-标签` 中调 `--anchor`。例如脸在图宽的 20% 处就填 `-20%`。调整这两项不会重置阅读进度。

## 微信可编译的写法

- UTF-8，一条语句一行，每层缩进四个空格。`#` 开头或引号外的注释不会进入成品。对白支持单、双引号，换行用 `\n`。字面量左方括号和左花括号分别写成 `[[` 和 `{{`。
- `define x = Character("姓名", image="标签", color="#RRGGBB")` 中的 image、color 都可省略。省略 image 时用变量名匹配。先声明再在章节中使用 `x "对白"`，独立的引号表示旁白。
- `scene` 切换背景并清空立绘。`show` 可用 `at left`、`at center`、`at right`。同标签换表情会沿用站位，`hide 标签` 退场。支持单行或行尾的 `with dissolve`、`with fade`。微信在下一句应用舞台变化，转场用原生淡入近似。
- 背景和立绘放在 `background/`、`figure/`。图片支持 JPG 和 PNG。音乐用 `play music "bgm/文件名.mp3"`、`stop music`，短音效用 `play sound "vocal/文件名.mp3"`。文件名使用英文、数字、短横线或下划线。小程序默认静音，打开阅读设置后可启用声音。
- `menu:` 先写一句提示，再写两个或更多选项。每项的缩进块可以写多句对白或旁白，选完后汇回正文。自动播放、跳过已读都会停在未回答的问题前。回答和阅读位置一起保存，重温可重新选择，原存档不受影响。对话选择不干预展会公布的结局。
- 还没有实现任意 Python、变量插值、文本标签、嵌套选择、`jump`、`call` 和自定义 screen。微信编译器遇到超出范围的写法会报出文件和行号。添加独立章节还要同步修改活动解锁规则与目录。

修改台词、选项、立绘路径等编译内容后，该章版本会变化，旧进度从章首重新开始。仅改注释、篇名、标题或简介不会重置。正式剧情发布前应将受限章节换成按权限分发。
