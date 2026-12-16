# BAO 4.0 视觉素材

游客首页以原活动海报上部为主画面，点击「查看海报」可以打开完整海报。活动名称、日期、星期与场馆从 `ba-only/utils/config.js` 读取或推导，调整场次时也要同步更换海报里的印刷信息。

首页票面、章节封面、探索进度和身份卡使用同一组蓝色与浅色背景。全局配色、间距与按钮在 `ba-only/app.wxss`，顶部导航、身份卡和底栏各自保留组件样式。导航图标、星轨、拼图线和探索路线为包内 SVG，放在 `ba-only/assets/ui`。身份卡和激活页共用星轨图案。

开发预览工程由 `npm run preview` 生成，页面修改应落在 `ba-only`，仅开发预览可见的内容放在 `preview`。

## 字体

标识、场次时间、章节号码和身份编号使用 Barlow Condensed Bold。小程序样式内嵌 WOFF2，许可证位于 `ba-only/assets/fonts/Barlow-OFL.txt`。[Barlow Condensed 项目与许可](https://github.com/google/fonts/tree/main/ofl/barlowcondensed)
