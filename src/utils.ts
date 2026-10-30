import * as vscode from "vscode";
import { quote } from "shell-quote";
import * as path from "path";
import * as os from "os";
import * as fs from "fs";
import { getLangserverLongOptions } from "./version";

export const isWindowsOS: () => boolean = () => process.platform === "win32";
export const isCmdExeShell: () => boolean = () => vscode.env.shell?.endsWith("cmd.exe") ?? false;
export const isPowershellShell: () => boolean =
  () => ["powershell.exe", "pwsh.exe", "pwsh"].some(p => vscode.env.shell?.endsWith(p) ?? false);

export function quoteWindowsPath(filePath: string, isExecutable: boolean): string {
  // Escape cmd.exe special characters: & | < > ^ % and whitespace
  if (isCmdExeShell()) {
    if (/[\s&|<>^%]/.test(filePath)) {
      return `"${filePath.replace(/"/g, '""').replace(/%/g, '%%')}"`;
    }
    return filePath;
  }
  // Escape PowerShell special characters: $ ` " ' and whitespace
  if (isPowershellShell()) {
    if (/[\s$`"']/.test(filePath)) {
      const escaped = filePath.replace(/'/g, "''");
      if (isExecutable) {
        return `& '${escaped}'`;
      }
      return `'${escaped}'`;
    }
    if (isExecutable) {
      return `& '${filePath}'`;
    }
    return filePath;
  }
  // Generic shell (Git Bash, MSYS2, etc.)
  if (/[\s'"]/.test(filePath)) {
    return quote([filePath]);
  }
  return filePath;
}

export function resolveTilde(filePath: string): string {
  if (filePath === '~' || filePath.startsWith('~/') || filePath.startsWith('~\\')) {
    return path.join(os.homedir(), filePath.slice(filePath.startsWith('~\\') ? 2 : 1));
  }
  return filePath;
}

function normalizeFilePath(filePath: string): string {
  if (isWindowsOS()) {
    return filePath.replace(/\\/g, "/");
  }
  return filePath;
}

/** Project-level config: keys are scheme-langserver long option names
 *  (kebab-case, without `--`), values are passed through generically — no
 *  per-flag code in Magic Scheme. Legacy camelCase keys (topEnvironment,
 *  logPath, ...) are converted automatically. */
export type ProjectConfig = Record<string, unknown>;

export function readProjectConfig(workspacePath: string): ProjectConfig | undefined {
  const configPath = path.join(workspacePath, '.vscode', 'magic-scheme.json');
  if (!fs.existsSync(configPath)) {
    return undefined;
  }
  try {
    const content = fs.readFileSync(configPath, 'utf8');
    return JSON.parse(content) as ProjectConfig;
  } catch {
    vscode.window.showWarningMessage(
      `Failed to parse .vscode/magic-scheme.json in ${workspacePath}. Using hard-coded defaults.`
    );
    return undefined;
  }
}

export function resolveServerPath(command: string): string {
  if (path.isAbsolute(command)) {
    return command;
  }
  if (vscode.workspace.workspaceFolders && vscode.workspace.workspaceFolders.length > 0) {
    return path.join(vscode.workspace.workspaceFolders[0].uri.fsPath, command);
  }
  return command;
}

export function getCurrentWorkspacePath(): string | undefined {
  const editor = vscode.window.activeTextEditor;
  if (editor) {
    const folder = vscode.workspace.getWorkspaceFolder(editor.document.uri);
    if (folder) {
      return folder.uri.fsPath;
    }
  }
  if (vscode.workspace.workspaceFolders && vscode.workspace.workspaceFolders.length > 0) {
    return vscode.workspace.workspaceFolders[0].uri.fsPath;
  }
  return undefined;
}

/** scheme-langserver's own defaults, shown in the config wizard for display
 *  only — they are NOT written to .vscode/magic-scheme.json unless the user
 *  changes them. Keys are the server's long option names. */
export const SERVER_OPTION_DEFAULTS: Record<string, string> = {
  'log-path': './.scheme-langserver.log',
  'multi-thread': 'enable',
  'type-inference': 'enable',
  'auto-expand': 'disable',
  'top-environment': 'r6rs',
  'package-manager': 'akku',
};

// Legacy Magic Scheme configs used camelCase keys (topEnvironment, logPath,
// cachePath, ...). They line up 1:1 with scheme-langserver's kebab-case long
// options, so a mechanical conversion keeps old config files working.
export function toLangserverOptionName(key: string): string {
  return key.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase());
}

function normalizeOptionValues(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.flatMap(normalizeOptionValues);
  }
  if (typeof value === 'boolean') {
    // scheme-langserver boolean options take enable/disable.
    return [value ? 'enable' : 'disable'];
  }
  if (value === undefined || value === null || value === '') {
    return [];
  }
  return [resolveTilde(String(value))];
}

/** Convert a project config into scheme-langserver command-line arguments.
 *  Purely mechanical: every key becomes `--<key> <value>` (arrays repeat the
 *  flag). Special cases: `args` is verbatim passthrough appended last;
 *  cache-path is dropped unless the running server supports it; package-manager
 *  is dropped when file-filter is set (the server rejects that combination). */
export async function buildLangserverArgs(
  options: ProjectConfig,
  extraArgs: string[],
  opts: { enableCachePath: boolean; workspacePath?: string },
): Promise<string[]> {
  const normalized = new Map<string, string[]>();
  for (const [rawKey, value] of Object.entries(options)) {
    if (rawKey === 'args') {
      continue;
    }
    const values = normalizeOptionValues(value);
    if (values.length === 0) {
      continue;
    }
    const key = toLangserverOptionName(rawKey);
    normalized.set(key, [...(normalized.get(key) ?? []), ...values]);
  }

  if (normalized.has('file-filter')) {
    normalized.delete('package-manager');
  }

  const args: string[] = [];
  for (const [key, values] of normalized) {
    if (key === 'cache-path') {
      if (!opts.enableCachePath) {
        continue;
      }
      const resolved = values[0];
      const absolute = path.isAbsolute(resolved)
        ? resolved
        : path.join(opts.workspacePath || '', resolved);
      try {
        await fs.promises.mkdir(absolute, { recursive: true });
      } catch {
        // ignore: scheme-langserver will report if it cannot use the path
      }
      args.push('--cache-path', absolute);
      continue;
    }
    for (const value of values) {
      args.push(`--${key}`, value);
    }
  }

  args.push(...extraArgs);
  return args;
}

export interface EffectiveServerConfig {
  command: string | undefined;
  /** Raw project config (keys as written in the JSON file). */
  options: ProjectConfig;
  /** Verbatim passthrough from the `args` key. */
  args: string[];
  workspacePath: string | undefined;
  projectConfigFound: boolean;
}

export function getEffectiveServerConfig(): EffectiveServerConfig | undefined {
  const vscodeConfig = vscode.workspace.getConfiguration("magicScheme.scheme-langserver");
  const command = vscodeConfig.get<string>("serverPath");

  if (!command) {
    return undefined;
  }

  const workspacePath = getCurrentWorkspacePath();
  const projectConfig = workspacePath ? readProjectConfig(workspacePath) : undefined;
  // Guard against malformed JSON (non-string entries would corrupt the spawn argv).
  const rawArgs = projectConfig?.['args'];

  return {
    command,
    options: projectConfig ?? {},
    args: Array.isArray(rawArgs) ? rawArgs.filter((a) => typeof a === 'string') : [],
    workspacePath,
    projectConfigFound: !!projectConfig,
  };
}

// Warn once per session+offense when .vscode/magic-scheme.json contains keys
// that the installed scheme-langserver does not recognize (usually a typo, or
// an option newer than the installed server). Legitimacy is judged by the
// server's own --help output, so no option list is maintained here.
let warnedUnknownSignature: string | undefined;

async function warnOnUnknownOptions(
  serverPath: string,
  options: ProjectConfig,
  workspacePath: string | undefined,
): Promise<void> {
  const keys = Object.keys(options).filter((k) => k !== 'args');
  if (keys.length === 0) {
    return;
  }
  const known = await getLangserverLongOptions(serverPath);
  if (!known) {
    return;
  }
  const knownSet = new Set(known);
  const unknown = keys.filter((k) => !knownSet.has(toLangserverOptionName(k)));
  if (unknown.length === 0) {
    return;
  }
  const signature = `${serverPath}|${unknown.join(',')}`;
  if (signature === warnedUnknownSignature) {
    return;
  }
  warnedUnknownSignature = signature;
  const configPath = path.join(workspacePath || '', '.vscode', 'magic-scheme.json');
  const picked = await vscode.window.showWarningMessage(
    `Magic Scheme: option(s) not recognized by scheme-langserver: ${unknown.map((k) => `"${k}"`).join(', ')}. ` +
    'The server will reject them — check for typos in .vscode/magic-scheme.json, or upgrade scheme-langserver.',
    'Open Config',
  );
  if (picked === 'Open Config') {
    void vscode.workspace.openTextDocument(configPath).then(
      (doc) => { void vscode.window.showTextDocument(doc); },
      () => { /* ignore */ },
    );
  }
}

export async function withLanguageServer(
  func: (command: string, args: string[]) => void,
  enableCachePath = false
): Promise<void> {
  const effective = getEffectiveServerConfig();
  if (!effective) {
    vscode.window.showErrorMessage(
      'scheme-langserver not found. Please install it or set "magicScheme.scheme-langserver.serverPath".'
    );
    return;
  }

  const command = effective.command;
  if (!command) {
    return;
  }

  // Resolve relative paths against the workspace root so that LanguageClient
  // spawns the binary from the correct CWD.
  let resolvedCommand = command;
  if (!path.isAbsolute(command) && vscode.workspace.workspaceFolders && vscode.workspace.workspaceFolders.length > 0) {
    resolvedCommand = path.join(vscode.workspace.workspaceFolders[0].uri.fsPath, command);
  }

  const args = await buildLangserverArgs(effective.options, effective.args, {
    enableCachePath,
    workspacePath: effective.workspacePath,
  });

  if (effective.projectConfigFound) {
    void warnOnUnknownOptions(resolvedCommand, effective.options, effective.workspacePath).catch(() => {});
  }

  func(resolvedCommand, args);
}

export function withScheme(func: (command: string[]) => void): void {
  const scheme = vscode.workspace.getConfiguration("magicScheme.scheme").get<string>("path");
  if (scheme !== undefined && scheme !== "") {
    func([scheme]);
  } else {
    vscode.window.showErrorMessage(
      "Please configure the path to the scheme executable in settings.",
    );
  }
}

export function withREPL(func: (command: string[]) => void): void {
  const scheme = vscode.workspace.getConfiguration("magicScheme.scheme").get<string>("path");
  const args = vscode.workspace.getConfiguration("magicScheme.scheme").get<string[]>("arguments");
  if (scheme !== undefined && scheme !== "") {
    func(args !== undefined ? [scheme, ...args] : [scheme]);
  } else {
    vscode.window.showErrorMessage(
      "Please configure the path to the scheme executable in settings.",
    );
  }
}

export function withEditor(func: (vscodeEditor: vscode.TextEditor) => void): void {
  const editor = vscode.window.activeTextEditor;
  if (editor) {
    func(editor);
  } else {
    vscode.window.showErrorMessage("A file must be opened before you can do that");
  }
}

export function withFilePath(func: (filePath: string) => void): void {
  withEditor((editor: vscode.TextEditor) => func(normalizeFilePath(editor.document.fileName)));
}

export function withWorkspacePath(func: (workspacePath: string) => void): boolean {
  let found = false;
  withFilePath(
    (filePath: string) => {
      const workspaceFolder = vscode.workspace.getWorkspaceFolder(vscode.Uri.file(filePath));
      if (workspaceFolder) {
        found = true;
        return func(workspaceFolder.uri.fsPath);
      }
      vscode.window.showErrorMessage("The current file is not inside a workspace folder.");
    });
  return found;
}

const MANAGED_ASSOCIATIONS_STATE_KEY = 'magicSchemeManagedAssociations';

export function normalizeExtensionPattern(ext: string): string | undefined {
  const trimmed = ext.trim();
  if (!trimmed) {
    return undefined;
  }
  // Reject path-like or complex globs; only simple extension forms are supported.
  if (trimmed.includes('/') || trimmed.includes('\\')) {
    return undefined;
  }
  if (trimmed.includes('*')) {
    if (trimmed.startsWith('*.') && trimmed.length > 2) {
      return trimmed;
    }
    return undefined;
  }
  const withoutDot = trimmed.startsWith('.') ? trimmed.slice(1) : trimmed;
  if (!withoutDot) {
    return undefined;
  }
  return `*.${withoutDot}`;
}

// Builds a brace-expansion glob matching Scheme files from the configured
// file extensions (e.g. [".scm", "*.ss"] -> "**/*.{scm,ss}").
// Returns undefined when no valid extension pattern remains.
export function buildSchemeFileGlob(extensions: string[]): string | undefined {
  const suffixes = extensions
    .map(normalizeExtensionPattern)
    .filter((p): p is string => p !== undefined)
    .map((p) => p.slice(2)); // strip the leading "*."
  if (suffixes.length === 0) {
    return undefined;
  }
  return `**/*.{${Array.from(new Set(suffixes)).join(',')}}`;
}

// Returns true when the current workspace looks like a Scheme project:
// either a Scheme document is currently open, or at least one Scheme file
// exists inside the workspace folders.
export async function workspaceHasSchemeFiles(): Promise<boolean> {
  // Open (possibly unsaved) documents already recognized as Scheme count too.
  if (vscode.workspace.textDocuments.some((d) => d.languageId === 'scheme')) {
    return true;
  }

  const extensions = vscode.workspace.getConfiguration('magicScheme.scheme').get<string[]>('fileExtensions', []);
  const glob = buildSchemeFileGlob(extensions);
  if (!glob) {
    return false;
  }

  try {
    const matches = await vscode.workspace.findFiles(glob, '**/node_modules/**', 1);
    return matches.length > 0;
  } catch {
    return false;
  }
}

export function computeUpdatedAssociations(
  currentAssociations: Record<string, string>,
  oldManaged: string[],
  extensions: string[],
): { associations: Record<string, string>; managed: string[] } {
  const normalized = extensions
    .map(normalizeExtensionPattern)
    .filter((p): p is string => p !== undefined);
  const managed = Array.from(new Set(normalized));
  const associations: Record<string, string> = { ...currentAssociations };

  // Remove entries that were previously managed by us but are no longer wanted.
  for (const pattern of oldManaged) {
    if (!managed.includes(pattern) && associations[pattern] === 'scheme') {
      delete associations[pattern];
    }
  }

  for (const pattern of managed) {
    associations[pattern] = 'scheme';
  }

  return { associations, managed };
}

function associationsEqual(
  a: Record<string, string>,
  b: Record<string, string>,
): boolean {
  const keysA = Object.keys(a).sort();
  const keysB = Object.keys(b).sort();
  if (keysA.length !== keysB.length) {
    return false;
  }
  return keysA.every((key) => a[key] === b[key]);
}

export async function syncSchemeFileAssociations(context: vscode.ExtensionContext): Promise<void> {
  const raw = vscode.workspace.getConfiguration('magicScheme.scheme').get<string[]>('fileExtensions', []);
  const filesConfig = vscode.workspace.getConfiguration('files');
  const inspection = filesConfig.inspect<Record<string, string>>('associations');
  const hasWorkspace = vscode.workspace.workspaceFolders && vscode.workspace.workspaceFolders.length > 0;

  const useGlobal = !hasWorkspace;
  const currentAssociations = useGlobal
    ? (inspection?.globalValue ?? {})
    : (inspection?.workspaceValue ?? {});
  const state = useGlobal ? context.globalState : context.workspaceState;
  const oldManaged = state.get<string[]>(MANAGED_ASSOCIATIONS_STATE_KEY, []);

  const { associations, managed } = computeUpdatedAssociations(currentAssociations, oldManaged, raw);
  if (associationsEqual(currentAssociations, associations)) {
    return;
  }

  await state.update(MANAGED_ASSOCIATIONS_STATE_KEY, managed);
  await filesConfig.update('associations', associations, useGlobal);
}
