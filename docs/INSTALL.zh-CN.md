# 安装与数据

Project Spine Preview 的开源安装包面向 Windows 10/11 x64，文件名为 `Project-Spine-Preview-Setup-0.2.0-rc.2.exe`。它使用按用户安装的 NSIS 安装程序，尚未签名。运行前对照随附的 SHA-256。Windows 可能提示未知发布者。

为预览版选择专用安装位置。若选的是父目录，向导可能自动添加 Project Spine Preview 子目录。预览版有独立的安装标识、程序名和配置目录名称。首次打开请从新建项目或合成蓝图开始。已有 Project Spine 数据的迁移试验请使用数据副本。

项目、界面状态和保护性备份均存放于本机。默认配置在 `%APPDATA%\Project Spine Preview`。可在主窗口的 **数据位置** 选择专用项目数据目录，或使用已有兼容的数据目录。复制业务数据前先关闭程序。卸载预览版会保留数据，需要时可另行清理只用于验收的配置和数据目录。

从 [GitHub Release](https://github.com/vmn115632-cell/Project-Spine/releases/tag/v0.2.0-rc.2) 下载安装包和校验文件。

可直接[尝试工作坊样例](../examples/community-workshop.blueprint.json)，也可查看[源码构建说明](BUILD.zh-CN.md)。
