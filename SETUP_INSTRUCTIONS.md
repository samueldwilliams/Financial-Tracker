# Setup Instructions

## Windows SDK Installation (Required for better-sqlite3)

The `better-sqlite3` package requires native compilation and needs the Windows SDK. You have Visual Studio 2022 Build Tools installed, but it's missing the Windows SDK component.

### To install the Windows SDK:

1. Open **Visual Studio Installer** (search for it in Start menu)
2. Find **Visual Studio 2022 Build Tools** and click **Modify**
3. In the **Individual components** tab, search for "Windows SDK"
4. Check the box for **Windows 10 SDK** or **Windows 11 SDK** (latest version)
5. Click **Modify** to install

### After installing the Windows SDK:

Run this command to rebuild better-sqlite3:
```bash
npm rebuild better-sqlite3
```

Then start the server with auto-reload:
```bash
npm run dev:server
```

**Note:** Use `npm run dev:server` (not `npm run server`) to enable automatic reloading when you make changes to server files.

## Alternative: Using sql.js (Temporary Workaround)

If you prefer not to install the Windows SDK right now, we can temporarily switch to `sql.js`, which is a pure JavaScript SQLite implementation (slower but no compilation needed). Let me know if you'd like to use this option.

