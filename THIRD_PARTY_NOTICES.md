# Third-party notices

This notice covers the `0.2.0-rc.2` Windows release. The project's code, documentation, and synthetic examples in this source release are under the [MIT License](LICENSE). Dependencies retain their own notices and terms. Project names and marks are reserved. Historical media under `promo/` and `screenshots/` retain their existing rights.

- Electron 44.12.2 is bundled. Its MIT license and Chromium's bundled-component notices are shipped as `LICENSE.electron.txt` and `LICENSES.chromium.html` beside the application.
- The renderer and application include parts of npm dependencies. The [manifest](third-party/manifest.json) records exact lockfile paths, versions, licenses and the hashes of the upstream license and notice files copied here. The set covers all 29 non-dev lockfile entries. Third-party terms continue to apply.
- better-sqlite3 13.0.3 is MIT-licensed and includes SQLite. SQLite's original code is dedicated to the public domain. Its upstream [copyright statement](https://www.sqlite.org/copyright.html) describes the scope of that dedication.
- The installer uses [NSIS 3.0.4.1 tools from electron-builder](https://github.com/electron-userland/electron-builder-binaries/releases/tag/nsis-3.0.4.1). The included [NSIS COPYING](third-party/nsis-3.0.4.1/COPYING) provides its component and plug-in terms. [NSIS source](https://github.com/kichik/nsis) and the [upstream distribution](https://sourceforge.net/projects/nsis/files/NSIS%203/3.04/) provide the installer sources. NSIS LZMA uses CPL-1.0; the installer components retain their notices and source terms.
- The desktop renderer selects installed/system fonts, including Segoe UI and Microsoft YaHei, and uses system fallback. This source and package carry no font files or downloaded fonts. The application's tray and window image is a newly drawn geometric PNG with ICO frames, made from shapes without a font or upstream asset.

If the dependency lock changes, compare the shipped application and installer against the corresponding package license texts and update the manifest and notices before distributing them.
