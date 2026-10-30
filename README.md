# Magic Scheme 

MORE DETAIL PLEASE REFER [GITHUB PAGE](https://github.com/ufo5260987423/magic-scheme).

This extension adds support for Scheme(r6rs standard) to VS Code. With the help of [scheme-langserver](https://github.com/ufo5260987423/scheme-langserver), we're proud to say that Magic Scheme is **much better** than many counterparts, which includes even Racket extensions.

>NOTE: PLEASE ALWAYS USE LATEST VERSION SCHEME-LANGSERVER.

> **Zero-config for Linux x64**: Magic Scheme can now **automatically download and install** `scheme-langserver` on first activation. No manual setup required for most Linux users.
>
> For macOS, Windows, ARM Linux, and NixOS users, please see [platform-specific notes](#setting-up--some-configuration) below.

You can click [this Patreon page](https://www.patreon.com/PoorProgrammer/membership) or [Aifadian](https://afdian.com/a/ufo5260987423) to donate monthly, or just donate 10 USD just once time with the following paypal link. 

[![paypal](https://www.paypalobjects.com/en_US/i/btn/btn_donateCC_LG.gif)](https://www.paypal.com/paypalme/ufo5260987423/10)

## Release
0.0.18 `.vscode/magic-scheme.json` now uses scheme-langserver's own option names (kebab-case) with generic `--key value` conversion — new scheme-langserver options (e.g. `--auto-expand`) work with zero Magic Scheme updates; new `args` verbatim passthrough; legacy camelCase keys still auto-converted; auto-created config only sets `log-path`.
0.0.16 Defer LSP startup, langserver download/update, and project-config setup until the first Scheme file is opened; the extension no longer activates its heavyweight machinery in workspaces without Scheme code.
0.0.12 scheme-langserver 2.1.3 cache-path support; automatic version detection; status bar shows detected server version; project-local log/cache paths by default.
0.0.10 Type inference enabled by default; custom enum values in config wizard (e.g. S7, goldfish).
0.0.9 Interactive config wizard for `.vscode/magic-scheme.json`; supports arbitrary properties; multi-root workspace aware.
0.0.8 Unified project-level config via `.vscode/magic-scheme.json`; auto-update for scheme-langserver; removed legacy VS Code settings for LSP parameters.
0.0.7 Compatible with scheme-langserver 2.1.0 (workspace/symbol, improved diagnostics, .sld support); comprehensive syntax highlighting improvements.
0.0.6 Be compatible with new Scheme-langserver[<=2.0.0] !
0.0.5 OK, at least I removed the annoying surrounding pair with "'" and also, 0.0.4 works now!
0.0.4 Try to notice programmers when LSP is initializing.
0.0.3 Replace grammer configuration.
0.0.2 Fix: comment.
0.0.1 Start!

## Features

Magic Scheme **does**

- Support Scheme LSP through [scheme-langserver](https://github.com/ufo5260987423/scheme-langserver), which brings jump to definition, auto complete, type inference(early stage) and more. Especially, Magic Scheme can handle local identifiers and partial evaluation technique, which are not provided by many counterparts.
- Support Scheme project with through [AKKU](https://akkuscm.org/), which make you possible to load project depdendencies in REPL or directly run scheme script in terminal.
- Support highlighting of nearly all of the r6rs standard functions and Chez Scheme functions.
- Status bar indicator shows LSP initialization state.
- `serverPath` and `log-path` support relative paths and `~` expansion.
- Auto-downloads `scheme-langserver` on first activation for Linux x64.
- The flag used when running scripts, e.g. `--script`, can be customized in settings via `magicScheme.scheme.scriptFlag`.

### LSP
Magic Scheme now supports [scheme-langserver](https://github.com/ufo5260987423/scheme-langserver). The current features are:

- Jump to definition

Especially, I must first recommend you with [scheme-langserver](https://github.com/ufo5260987423/scheme-langserver)'s magic local identifier handling. Because in many other counterparts, you can never goto local binding's definition like the `a` in following:

```scheme
(let ([a 1])
 a
)
```

- Auto complete

In further, thorough [scheme-langserver](https://github.com/ufo5260987423/scheme-langserver), Magic Scheme can auto complete `a` with `a-full-name-identifier` in such cases:

```scheme
(let ([a-full-name-identifier 1])
 a
)
```

- Find references
![Find References](images/find-references.png)

- Hover

Scheme-langserver truly responds with results, however, VS Code doesn't always display them.

I'm working on providing more details in this section: stay tuned!

### Scheme Project

You can directly run scheme script with project environment after typing <kbd>Alt+Enter</kbd>, or you may <kbd>Ctrl+Shift+P</kbd> and input command `magic-scheme.runSchemeScript`; The result shows `scheme --script ${currentFile}`:

![Run Scheme Script](images/runSchemeScript.png)

You can directly load scheme project environment in REPL after typing <kbd>Alt+Shift+Enter</kbd>, or you may <kbd>Ctrl+Shift+P</kbd> and input command `magic-scheme.runSchemeREPL`; The result shows an REPL and you may import AKKU managed environemnts without further configurations.

![Run Scheme REPL](images/runSchemeRepl.png)

### Syntax Highlighting

![Syntax Highlight](images/syntax_highlight.png)

## Setting Up & Some Configuration

The followings are mainly focus on x64-based linux operating system. As for other OSs, you may notice the following tips:
1. If you're using nixos, you may directly search scheme-langserver [here](https://search.nixos.org/packages?channel=unstable&show=akkuPackages.scheme-langserver&from=0&size=50&sort=relevance&type=packages&query=akkuPackages.scheme-langserver). it will directly install an executable binary file. And this file is softly linked in bash $PATH as `scheme-langserver`.
2. If you're using MacOS, Windows or any other related environments, I suppose you're an advanced user and you may refer [scheme-langserver's documentation](https://github.com/ufo5260987423/scheme-langserver) in order to compile scheme-langserver manually.
3. Chez Scheme has Windows and MacOS version, but I've never tested them. So, I mean for Windows, you'd better use WSL/WSL2; for MacOS, it seems not very different from Linux.
4. AKKU is not native on Windows.
5. For nixos, you may be able to directly install all your needs.
6. Any other corner cases, you may refer softwares' documentations.

### NixOS Note

NixOS users should install `scheme-langserver` via `nixpkgs` (e.g., `akkuPackages.scheme-langserver`) rather than downloading the generic Linux release binary from GitHub. The generic glibc-linked binary crashes on NixOS with a SIGSEGV. The extension will automatically fall back to `scheme-langserver` in `$PATH` or a local `./run` file.

### Disable Conflict Plugins

I'm so sorry Magic Scheme has some conflicts with [Chez-Scheme-VsCode](https://github.com/abhi18av/Chez-Scheme-VsCode) plugin. So, maybe you need to disable it.

### Get Scheme-langserver

#### Automatic Installation (Recommended for Linux x64)

Magic Scheme will automatically download and install `scheme-langserver` on first activation if:
- You are on **Linux x64**
- `scheme-langserver` is not already on your `$PATH`
- `magicScheme.scheme-langserver.autoDownload` is enabled (default: `true`)

The binary is downloaded to VS Code's global storage (`~/.config/Code/User/globalStorage/...`) and is reused across workspaces.

> **Note on Settings Sync**: The auto-discovered path is written to your **workspace** settings, not global settings. This prevents machine-specific paths from being synced to other computers via VS Code Settings Sync.

#### Manual Installation

If automatic installation is not available for your platform, you can manually download the latest executable from the [scheme-langserver releases page](https://github.com/ufo5260987423/scheme-langserver/releases/latest) and set `magicScheme.scheme-langserver.serverPath` to its path.

| Platform | Support | Notes |
|----------|---------|-------|
| Linux x64 | ✅ Auto-download | Automatically downloaded on first use. |
| NixOS | ❌ Manual only | Generic Linux binary crashes on NixOS; install via `nix-shell -p akkuPackages.scheme-langserver`. |
| macOS | ❌ Manual only | No prebuilt binary. Install via Nix or [build from source](https://github.com/ufo5260987423/scheme-langserver). |
| Windows | ❌ Manual only | No prebuilt binary. Use WSL2 or build from source. |
| Linux ARM | ❌ Manual only | No prebuilt binary. Build from source. |

### Get Scheme
Magic Scheme supports [r6rs](http://r6rs.org/) standard scheme. But apparently I can't fully tests all implementations. As myself, I recommend with [Chez Scheme](https://cisco.github.io/ChezScheme/), and you may install it as following:

```bash
wget https://github.com/cisco/ChezScheme/releases/download/v10.0.0/csv10.0.0.tar.gz
tar -xf csv10.0.0.tar.gz && cd csv10.0.0
# Install dependencies: `libncurses5-dev`
./configure --threads --kernelobj --disable-x11
make && sudo make install
```

### Get AKKU

[AKKU](https://akkuscm.org/) is a package manager for Scheme. It grabs hold of code and shakes it vigorously until it behaves properly. Magic Scheme facilitates AKKU to manage scheme projects. To install AKKU, you may follow:

```bash
wget https://gitlab.com/-/project/6808260/uploads/094ce726ce3c6cf8c14560f1e31aaea0/akku-1.1.0.amd64-linux.tar.xz
tar -xf akku-1.1.0.amd64-linux.tar.xz && cd akku-1.1.0.amd64-linux
bash install
```

### Automatic Updates

If Magic Scheme automatically downloaded `scheme-langserver` for you, it will periodically check for newer releases and offer to update.

| Setting | Behavior |
|---------|----------|
| `notify` (default) | Status bar shows `scheme-langserver X.Y.Z available`; click it or use the notification to update |
| `auto` | Downloads and installs updates silently in the background, then restarts the language server |
| `off` | Never checks for updates |

> **Only applies to auto-downloaded binaries.** If you installed `scheme-langserver` manually (via PATH, Nix, or a local `./run` file), Magic Scheme will **never** touch it.

The check runs at most once every 24 hours and uses GitHub's release redirect (not the API), so it is **not affected by GitHub API rate limits**.

### Project Configuration

Magic Scheme uses `.vscode/magic-scheme.json` as the **sole configuration source** for scheme-langserver runtime parameters. Keys are the **scheme-langserver long option names** (kebab-case, without `--`) — Magic Scheme converts each entry to `--<key> <value>` mechanically, so new scheme-langserver options work without a Magic Scheme update.

#### Quick Setup: Configure Magic Scheme Project

The easiest way to configure your project is through the built-in wizard:

1. Open your Scheme project in VS Code.
2. Press <kbd>Ctrl+Shift+P</kbd> (or <kbd>Cmd+Shift+P</kbd>) and run **`Configure Magic Scheme Project`**.
3. A QuickPick panel shows the scheme-langserver options:
   ```
   log-path: ./.scheme-langserver.log   (default)
   multi-thread: enable                 (default)
   type-inference: enable               (default)
   auto-expand: disable                 (default)
   top-environment: r6rs                (default)
   package-manager: akku                (default)
   file-filter                          (optional, no default)
   cache-path                           (optional, no default, requires scheme-langserver >= 2.1.3)
   + Add new property...
   ✓ Done
   ```
4. Click any field to change it:
   - `top-environment` — choose from `R6RS`, `R7RS`, or select **Custom value...** to enter any other environment (e.g. `S7`, `goldfish`).
   - `multi-thread` / `type-inference` / `auto-expand` — choose `enable` or `disable`.
   - `log-path` / `cache-path` — type any path (supports `~` for home directory).
5. Click **+ Add new property...** to add any other scheme-langserver option.
6. Click **✓ Done** to save.

The wizard automatically creates `.vscode/magic-scheme.json` (and `.vscode/` if needed) and restarts the language server.

#### Manual Setup: Edit JSON Directly

You can also edit `.vscode/magic-scheme.json` by hand. **On first activation**, Magic Scheme automatically creates this file with a project-local log path:

```json
{
  "log-path": ".vscode/scheme-langserver.log"
}
```

All fields are optional — omitted options use scheme-langserver's own defaults.

| Option | Description | scheme-langserver default |
|--------|-------------|---------------------------|
| `log-path` | Path to the scheme-langserver log file (supports `~` expansion) | `./.scheme-langserver.log` |
| `multi-thread` | `enable` or `disable` multi-threading | `enable` |
| `type-inference` | `enable` or `disable` type inference | `enable` |
| `auto-expand` | `enable` or `disable` automatic macro resolution (IR auto-route + macro type inference) | `disable` |
| `top-environment` | `r6rs`, `r7rs`, `s7`, `goldfish`, `fluent`, ... | `r6rs` |
| `cache-path` | Directory for the workspace FASL cache (scheme-langserver >= 2.1.3). Only passed to the server when the detected version supports it. | disabled |
| `file-filter` | Extension string or list; can be repeated, e.g. `[".ss", ".scm"]`. Mutually exclusive with `package-manager`. | akku file list |
| `package-manager` | Preset: `akku` or `txt` | `akku` |
| `args` | Extra command-line arguments appended verbatim, e.g. `["-a", "enable"]`. Appended after all other options, so they win if duplicated. | `[]` |

Values may be strings, booleans (`true`/`false` become `enable`/`disable`), or arrays (repeat the flag). Legacy camelCase keys from older Magic Scheme versions (`topEnvironment`, `multiThread`, `logPath`, `cachePath`, ...) are still accepted and converted automatically.

When you save changes to this file, Magic Scheme automatically restarts the language server to apply them.

> **Unknown-option warnings**: when the language server starts, Magic Scheme asks the installed `scheme-langserver` for its own `--help` output and checks every key in `.vscode/magic-scheme.json` against it. Unrecognized keys (usually a typo, or an option newer than your server) trigger a warning with an **Open Config** button — the check is fully derived from the server, so it stays correct across server versions.

> **Version-aware feature gating**: Magic Scheme detects the installed `scheme-langserver` version by running `--version`, falling back to `-v` and then `--help` for older binaries. The `cache-path` option is only passed when the detected version is `>= 2.1.3`, so older server versions continue to work without crashing on the unknown `--cache-path` flag.

## For Developer

### Setup (NixOS)

1. For Nixos, after install yo and generator-code, should 
```bash 
export PATH=$PATH:./node_modules/.bin/
```

### Testing

The project has a 3-layer test suite:

| Suite | File | Description |
|-------|------|-------------|
| Unit | `src/test/utils.test.ts`, `src/test/download.test.ts` | Tests pure logic: `getOrDefault`, `quoteWindowsPath`, config defaults, download progress, and platform detection. |
| Mock LSP | `src/test/lifecycle.test.ts` | Uses a mock Node.js LSP server (`src/test/mock-server/server.ts`) to test extension activation, completions, and hover without a real scheme-langserver. |
| E2E | `src/test/e2e.test.ts` | Tests against a real `scheme-langserver` binary. Auto-detects the binary from `.vscode-test/scheme-langserver`, `./run`, or `$PATH`. |

Run all tests:
```bash
npm run test
```

Run a specific label:
```bash
npx @vscode/test-cli --label unit
npx @vscode/test-cli --label mock-lifecycle
npx @vscode/test-cli --label e2e
```

### Known Issues / Technical Notes

- **`$/setTrace` warning**: VS Code's LSP client sends `$/setTrace` (a standard LSP 3.16+ notification to adjust server trace verbosity). `scheme-langserver` does not implement this and returns `invalid request`. This is harmless and does not affect completions, hover, or any other LSP feature.
- **NixOS `scheme-langserver` binary**: The generic Linux glibc-linked release binary may crash on NixOS. If this happens, install via `nixpkgs` (`nix-shell -p akkuPackages.scheme-langserver`) instead.
- **Test `sleep(2000)`**: `src/test/helper.ts` uses a fixed 2-second delay after opening a document to wait for LSP initialization. This is stable but could be improved by listening for `State.Running`.
- **Mock server edge cases**: The mock LSP server does not handle `stdin` `end`/`error` events. This is acceptable for current test scenarios.
