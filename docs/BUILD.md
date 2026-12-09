# Build from source on Windows

Use Git, Windows x64, and Node.js 22.12+ on the 22.x line or Node.js 24.x. The source and package layout are tested on Windows. npm needs access to the npm registry and the Electron download host or populated caches. Packaging may also fetch electron-builder's Windows tooling. Keep local npm and tool settings outside the repository.

Run these commands in a fresh checkout.

```powershell
npm ci --ignore-scripts
npm run bootstrap:electron
npm run typecheck
npm test
npm run build
npm run dist
```

`npm test` runs unit and component tests followed by the native SQLite suite. The installation uses the npm packages' prebuilt components and installs Electron explicitly. The SQLite suite runs under the application’s pinned Electron runtime. That suite exercises database initialization, restart and persistence, rollback, recovery, data-root migration and Blueprint import with generated data. The repository includes its own test fixtures. `better-sqlite3` is pinned to 13.0.3, which provides a Windows x64 Node-API prebuild through npm.

Use `npm run dev` to launch Electron with a project-local development profile under `.profiles`. `npm run package` creates an unpacked Windows application. `npm run dist` creates the unpacked app and the NSIS installer in `release/`. Both package commands explicitly disable publishing. `npm run icon:win` can regenerate the Windows icon from the included PNG.

Use a separate profile when running a package smoke test, for example `& '.\release\win-unpacked\Project Spine Preview.exe' '--user-data-dir=C:\Temp\spine-preview-test'`. Supply a dedicated directory you control on your machine. The installers produced by these commands are unsigned build outputs and may differ byte-for-byte across environments.
