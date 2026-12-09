# Project Spine

[简体中文](README.zh-CN.md) · [Download for Windows](https://github.com/vmn115632-cell/Project-Spine/releases/tag/v0.2.0-rc.2) · [Report a problem](https://github.com/vmn115632-cell/Project-Spine/issues/new/choose)

Project Spine is a local-first Windows workspace for long-running projects. It helps independent developers, researchers, organizers, and small teams find their place after an interruption. A project keeps its phases, modules, tasks, decisions, and supporting notes in a hierarchy. The current node tells you where to resume and the surrounding tree shows why that work matters.

![Project Spine Mini shows the current task in a synthetic repair workshop](docs/images/mini-workspace.png)

## How it works

- Use the **main workspace** to plan and edit the structure in a tree or canvas.
- Keep the **Mini window** nearby to see the current task, check off an item, change its status, or leave a note for your next session.
- **Import a Blueprint** from JSON. The preview checks the structure before creating the project.
- Store project data in **local SQLite**. You can choose a dedicated data directory and use the app’s recovery features. No service account is required.

## Install and try it

1. Download the Windows x64 installer and the SHA-256 file from the [current release](https://github.com/vmn115632-cell/Project-Spine/releases/tag/v0.2.0-rc.2), then compare the installer’s digest.
2. Run the per-user installer. This release is unsigned, so Windows may show an unknown publisher or SmartScreen prompt.
3. Open **Project Spine Preview** and choose **导入脉络**. Paste the [community repair workshop example](examples/community-workshop.blueprint.json), select **解析并预览**, then **确认导入**.
4. Open the project and find **Set up the practice station**. Open Mini, leave a note, and restart the app to see where you left off.

The desktop interface is currently in Simplified Chinese. See [installation and data](docs/INSTALL.md), [the walkthrough](docs/SHOWCASE.md), and [known issues](docs/KNOWN_ISSUES.md). The Preview installation is separate from the earlier Windows showcase builds.

## Build and contribute

Use Windows x64, Git, and Node.js 22.12+ on the 22.x line or Node.js 24.x.

```powershell
npm ci --ignore-scripts
npm run bootstrap:electron
npm test
npm run build
```

See [Windows build instructions](docs/BUILD.md) for packaging, the [Blueprint reference](docs/BLUEPRINT.md) for the import format, and [contributing](CONTRIBUTING.md) for changes and reports. Security reports follow [SECURITY.md](SECURITY.md). Maintenance priorities are in the [roadmap](ROADMAP.md).

## License and releases

The project code and accompanying documentation and examples in the source release are under the [MIT License](LICENSE). Existing third-party notices and the rights in names, marks, and legacy showcase media are described in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

The [release history](https://github.com/vmn115632-cell/Project-Spine/releases) includes two earlier Windows showcase prereleases and the first release with public source. [Earlier walkthrough and screenshots](docs/PRODUCT_OVERVIEW_PUBLIC_V0.1.md) remain available.
