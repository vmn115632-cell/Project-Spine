# Windows 源码构建

准备 Git、Windows x64、Node.js 22.12 或以上的 22.x（也可用 24.x）和 npm。安装依赖需要能访问 npm registry 及 Electron 下载源，或复用对应的完整缓存。首次生成安装包也可能下载 electron-builder 的 Windows 工具。npm 镜像和缓存位置由本机配置，勿提交到源码。

在干净克隆的仓库根目录执行以下命令。

```powershell
npm ci --ignore-scripts
npm run bootstrap:electron
npm run typecheck
npm test
npm run build
npm run dist
```

`npm test` 先跑单元和组件测试，再用应用锁定的 Electron 运行时跑原生 SQLite 套件，覆盖初始化、重启持久化、回滚、恢复、数据目录迁移和蓝图导入。测试数据随仓或由代码生成。安装阶段使用 npm 包内的预构建组件，Electron 单独安装。锁定的 `better-sqlite3` 13.0.3 通过 npm 包提供 Windows x64 Node-API 构件。

`npm run dev` 用仓内 `.profiles` 启动开发环境。打包命令 `npm run package` 输出解包应用，`npm run dist` 在 `release/` 同时生成解包应用与 NSIS EXE。这两个命令关闭上传发布。可用 `npm run icon:win` 从仓内 PNG 重生 ICO。

测试解包版时可用 `--user-data-dir=<本机专用目录>` 隔离配置和数据。产物未签名。以上步骤用于重复得到可运行构建，不保证各台机器的二进制哈希完全一致。
