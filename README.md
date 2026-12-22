# Musubi

**Your downloads. Always connected.**

Musubi (結び) is a Windows desktop application in development, designed to automatically back up downloaded files to Google Drive.

Its purpose is simple: keep your important downloads safe, accessible and connected to the cloud — even when you switch computers, reinstall Windows or accidentally remove local files.

## Overview

Musubi works around a dedicated `Musubi Downloads` folder.

Once configured, your browser saves downloads to this folder. Musubi is designed to detect completed downloads and back them up to your Google Drive automatically, preserving the original folder structure.

## Planned Features

- **Automatic backups** — Monitor a designated downloads folder and upload completed files.
- **Google Drive integration** — Connect your Google account for cloud storage.
- **Background synchronisation** — Process uploads without interrupting your workflow.
- **Upload management** — Track activity, progress and failed uploads.
- **File exclusions** — Exclude selected folders, file types or individual files.
- **Storage management** — Configure a storage allocation and monitor usage.
- **Deletion controls** — Optional deletion synchronisation with a recovery grace period.
- **Windows integration** — System tray support and automatic startup.

_These are planned capabilities; implementation is ongoing._

## Technology Stack

| Component         | Technology              |
| ----------------- | ----------------------- |
| Desktop framework | Electron                |
| Frontend          | React, TypeScript, Vite |
| Styling           | Tailwind CSS            |
| Animations        | GSAP, Three.js          |
| Runtime           | Node.js, TypeScript     |
| Cloud storage     | Google Drive API v3     |
| Database          | SQLite                  |
| File monitoring   | Chokidar                |

## Local Development

Use Node.js 22.12 or newer with npm. From the repository root:

```powershell
npm install
npm run dev                 # Existing website
npm run desktop:dev         # Electron desktop shell
npm run desktop:typecheck
npm run desktop:build
npm run desktop:package:win # Unsigned Windows installer
```

The Electron desktop application includes a React-based renderer. Core backend services, Google Drive integration and persistent synchronisation functionality are still under development.

## Project Status

Musubi is currently in early development.

The official website and visual identity are being developed alongside the Windows desktop application. The desktop synchronisation functionality is not yet available as a production release.

---

**Musubi (結び)** — Keeping your downloads connected.
