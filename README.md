# 部署微信小程序

1. 在 Windows 上安装 Node.js 22 和微信开发者工具，在仓库根目录运行以下命令。

   ```powershell
   npm.cmd run story
   npm.cmd run check:wechat
   ```

2. 用微信开发者工具导入仓库根目录，选择目标小程序的 AppID。仓库中的 `touristappid` 是占位值，真实 AppID 仅保留在本地。
3. 编译并真机预览。确认无误后点击「上传」，填写版本号和说明。上传根目录工程，勿上传 `build/preview`。
4. 登录微信公众平台，在「版本管理」中提交审核，通过后发布。
