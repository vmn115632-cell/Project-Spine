# Install and manage data

Project Spine Preview targets Windows 10 and 11 x64. The `Project-Spine-Preview-Setup-0.2.0-rc.2.exe` release is an unsigned per-user NSIS installer. Compare the file's SHA-256 with the supplied checksum before running it. Windows may show an unrecognized-publisher prompt for unsigned software.

When installing, choose a dedicated location. The wizard may add a Project Spine Preview subfolder if you select a parent folder. The preview uses a distinct executable name, installer identity and profile name. Keep its profile and project-data directory separate from any existing Project Spine installation. The application opens in Chinese.

Projects, UI state and protective backups are stored locally. The default Windows profile is under `%APPDATA%\Project Spine Preview`. In the main window, **数据位置** lets you choose a dedicated project-data directory or connect an existing compatible data directory. Use a copy for migration trials. Close the app before making a filesystem copy of its project data. Uninstalling the preview keeps its data; you can remove the review-only profile manually after preserving anything you need.

Download the installer and checksum from [GitHub Releases](https://github.com/vmn115632-cell/Project-Spine/releases/tag/v0.2.0-rc.2).

See the [workshop example](../examples/community-workshop.blueprint.json) and [build instructions](BUILD.md).
