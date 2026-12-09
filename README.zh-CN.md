# 项目骨架 Project Spine

[English](README.md) · [下载 Windows 版](https://github.com/vmn115632-cell/Project-Spine/releases/tag/v0.2.0-rc.2) · [问题与建议](https://github.com/vmn115632-cell/Project-Spine/issues/new/choose)

项目骨架是面向长期项目的本地 Windows 工作台，适合独立开发者、研究人员、活动组织者和小团队。阶段、模块、任务、决策和备注共同组成项目结构。工作中断后，打开项目就能定位当前节点，看到它所在的阶段和上下文，接着往下做。

![实际 Mini 窗口展示合成维修工作坊的项目结构和当前节点](docs/images/mini-workspace.png)

## 使用方式

- 在**主窗口**查看树或画布，编辑阶段、模块、任务和决策。
- 用 **Mini 窗口**保留当前节点和执行上下文，更新状态、勾选清单、记下重要信息。
- **导入 Blueprint** 时，先检查 JSON 结构和预览，再创建可继续编辑的项目。
- 数据保存在**本机 SQLite**。可自选专用数据目录，并在需要时从保护性备份恢复。使用软件无需注册服务账户。

## 安装与试用

1. 从[当前发布](https://github.com/vmn115632-cell/Project-Spine/releases/tag/v0.2.0-rc.2)下载 Windows x64 安装包和 SHA-256 校验文件。运行前核对文件摘要。
2. 运行按用户安装的向导。当前安装包未签名，Windows 可能提示未知发布者或出现 SmartScreen 提示。
3. 打开 **Project Spine Preview**，点击 **导入脉络**。粘贴[社区维修工作坊样例](examples/community-workshop.blueprint.json)，点击 **解析并预览** 和 **确认导入**。
4. 打开项目，找到 **Set up the practice station**。切换到 Mini 留一条备注，再次启动查看恢复效果。

桌面界面目前为简体中文。更多操作见[安装与数据](docs/INSTALL.zh-CN.md)、[演示说明](docs/SHOWCASE.md)和[已知问题](docs/KNOWN_ISSUES.md)。Preview 与早期 Windows 展示版使用独立的安装标识和配置。

## 构建和参与

推荐 Windows x64、Git 和 Node.js 22.12 以上的 22.x 或 24.x。执行 `npm ci --ignore-scripts`、`npm run bootstrap:electron`、`npm test` 和 `npm run build`。

[源码构建说明](docs/BUILD.zh-CN.md)包含安装包生成步骤。[贡献指南](CONTRIBUTING.zh-CN.md)说明如何提供可复现的报告、提交改动。[安全联络](SECURITY.md)用于安全问题，[路线图](ROADMAP.md)记录维护重点。

## 许可与版本记录

本次源码发布中的项目代码、随附文档和样例采用 [MIT 许可证](LICENSE)。第三方依赖、项目名称和历史展示素材的边界见[第三方通知](THIRD_PARTY_NOTICES.md)。

[GitHub Releases](https://github.com/vmn115632-cell/Project-Spine/releases)保留两次早期 Windows 展示发行及本次首个源码发行。[早期展示资料](docs/PRODUCT_OVERVIEW_PUBLIC_V0.1.md)仍可查阅。
