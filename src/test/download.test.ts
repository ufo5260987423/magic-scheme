import * as assert from 'assert';
import { suite, test } from 'mocha';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import * as vscode from 'vscode';
import {
  isExecutable,
  isExecutableAsync,
  canAutoDownload,
  findPreviouslyDownloaded,
} from '../discovery';
import {
  downloadLangserver,
} from '../download';
import {
  readLocalVersion,
  writeLocalVersion,
  shouldCheckForUpdate,
  getLatestRemoteVersion,
  getLangserverVersion,
  isVersionAtLeast,
  parseLongOptions,
  getLangserverLongOptions,
} from '../version';

suite('Download Unit Tests', () => {
  suite('canAutoDownload', () => {
    test('returns correct value for current platform', () => {
      const result = canAutoDownload();
      const expected = process.platform === 'linux' && process.arch === 'x64';
      assert.strictEqual(result, expected);
    });
  });

  suite('isExecutable', () => {
    test('returns false for non-existent file', () => {
      assert.strictEqual(isExecutable('/nonexistent/path/to/binary'), false);
    });

    test('returns true for a valid shell script', () => {
      const tmpScript = path.join(os.tmpdir(), 'magic-scheme-test-exec.sh');
      fs.writeFileSync(tmpScript, '#!/bin/sh\necho "help"\n');
      fs.chmodSync(tmpScript, 0o755);
      try {
        assert.strictEqual(isExecutable(tmpScript), true);
      } finally {
        fs.unlinkSync(tmpScript);
      }
    });

    test('returns false for a file that exits with error', () => {
      const tmpScript = path.join(os.tmpdir(), 'magic-scheme-test-fail.sh');
      fs.writeFileSync(tmpScript, '#!/bin/sh\nexit 1\n');
      fs.chmodSync(tmpScript, 0o755);
      try {
        assert.strictEqual(isExecutable(tmpScript), false);
      } finally {
        fs.unlinkSync(tmpScript);
      }
    });
  });

  suite('isExecutableAsync', () => {
    test('returns false for non-existent file', async () => {
      const result = await isExecutableAsync('/nonexistent/path/to/binary');
      assert.strictEqual(result, false);
    });

    test('returns true for a valid shell script', async () => {
      const tmpScript = path.join(os.tmpdir(), 'magic-scheme-test-exec-async.sh');
      fs.writeFileSync(tmpScript, '#!/bin/sh\necho "help"\n');
      fs.chmodSync(tmpScript, 0o755);
      try {
        const result = await isExecutableAsync(tmpScript);
        assert.strictEqual(result, true);
      } finally {
        fs.unlinkSync(tmpScript);
      }
    });

    test('returns false for a file that exits with error', async () => {
      const tmpScript = path.join(os.tmpdir(), 'magic-scheme-test-fail-async.sh');
      fs.writeFileSync(tmpScript, '#!/bin/sh\nexit 1\n');
      fs.chmodSync(tmpScript, 0o755);
      try {
        const result = await isExecutableAsync(tmpScript);
        assert.strictEqual(result, false);
      } finally {
        fs.unlinkSync(tmpScript);
      }
    });

    test('returns false for a hanging script', async function () {
      this.timeout(10000);
      const tmpScript = path.join(os.tmpdir(), 'magic-scheme-test-hang-async.sh');
      fs.writeFileSync(tmpScript, '#!/bin/sh\nsleep 60\n');
      fs.chmodSync(tmpScript, 0o755);
      const start = Date.now();
      try {
        const result = await isExecutableAsync(tmpScript);
        assert.strictEqual(result, false);
        assert.ok(Date.now() - start < 7000, 'should not hang for 60 seconds');
      } finally {
        fs.unlinkSync(tmpScript);
      }
    });
  });

  suite('findPreviouslyDownloaded', () => {
    test('returns undefined when file does not exist', async () => {
      const result = await findPreviouslyDownloaded('/nonexistent/storage');
      assert.strictEqual(result, undefined);
    });

    test('returns path when valid executable exists', async () => {
      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'magic-scheme-test-'));
      const binaryPath = path.join(tmpDir, 'scheme-langserver');
      fs.writeFileSync(binaryPath, '#!/bin/sh\necho "help"\n');
      fs.chmodSync(binaryPath, 0o755);
      try {
        const result = await findPreviouslyDownloaded(tmpDir);
        assert.strictEqual(result, binaryPath);
      } finally {
        fs.unlinkSync(binaryPath);
        fs.rmdirSync(tmpDir);
      }
    });

    test('returns undefined for non-executable file', async () => {
      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'magic-scheme-test-'));
      const binaryPath = path.join(tmpDir, 'scheme-langserver');
      fs.writeFileSync(binaryPath, 'not a script');
      fs.chmodSync(binaryPath, 0o644);
      try {
        const result = await findPreviouslyDownloaded(tmpDir);
        assert.strictEqual(result, undefined);
      } finally {
        fs.unlinkSync(binaryPath);
        fs.rmdirSync(tmpDir);
      }
    });
  });

  suite('downloadLangserver', () => {
    test('downloads and writes binary correctly', async () => {
      const tmpFile = path.join(os.tmpdir(), 'magic-scheme-test-download');

      const originalFetch = global.fetch;
      const mockBuffer = Buffer.from('fake-binary-content');
      global.fetch = async () =>
        ({
          ok: true,
          status: 200,
          statusText: 'OK',
          headers: {
            get: (name: string) => (name.toLowerCase() === 'content-length' ? String(mockBuffer.length) : null),
          },
          body: {
            getReader: () => {
              let done = false;
              return {
                read: async () => {
                  if (done) {
                    return { done: true, value: undefined };
                  }
                  done = true;
                  return { done: false, value: new Uint8Array(mockBuffer) };
                },
                cancel: () => {
                  /* no-op */
                },
              };
            },
          },
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
        } as any);

      try {
        await downloadLangserver(tmpFile);
        assert.strictEqual(fs.existsSync(tmpFile), true);
        const content = fs.readFileSync(tmpFile);
        assert.deepStrictEqual(content, mockBuffer);
        // Check permissions
        const stats = fs.statSync(tmpFile);
        assert.ok(stats.mode & 0o111, 'should be executable');
      } finally {
        global.fetch = originalFetch;
        if (fs.existsSync(tmpFile)) {
          fs.unlinkSync(tmpFile);
        }
      }
    });

    test('throws on HTTP error', async () => {
      const originalFetch = global.fetch;
      global.fetch = async () =>
        ({
          ok: false,
          status: 404,
          statusText: 'Not Found',
          body: null,
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
        } as any);

      try {
        await assert.rejects(
          async () => downloadLangserver('/tmp/test-download-404'),
          /Download failed: HTTP 404/
        );
      } finally {
        global.fetch = originalFetch;
      }
    });

    test('supports cancellation token', async () => {
      const tmpFile = path.join(os.tmpdir(), 'magic-scheme-test-cancel');

      const originalFetch = global.fetch;
      let readCount = 0;
      global.fetch = async () =>
        ({
          ok: true,
          status: 200,
          statusText: 'OK',
          headers: {
            get: (name: string) => (name.toLowerCase() === 'content-length' ? '100' : null),
          },
          body: {
            getReader: () => ({
              read: async () => {
                readCount++;
                if (readCount > 1) {
                  // Simulate slow stream that gets cancelled
                  await new Promise((r) => setTimeout(r, 5000));
                }
                return { done: false, value: new Uint8Array([0x01]) };
              },
              cancel: () => {
                /* no-op */
              },
            }),
          },
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
        } as any);

      const mockToken = {
        isCancellationRequested: true,
        onCancellationRequested: () => ({ dispose: () => {} }),
      };

      try {
        await assert.rejects(
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          async () => downloadLangserver(tmpFile, mockToken as any),
          /Download cancelled/
        );
      } finally {
        global.fetch = originalFetch;
        if (fs.existsSync(tmpFile)) {
          fs.unlinkSync(tmpFile);
        }
      }
    });

    test('times out on stalled body stream', async function () {
      this.timeout(10000);
      const tmpFile = path.join(os.tmpdir(), 'magic-scheme-test-stall');
      const originalFetch = global.fetch;
      global.fetch = async () =>
        ({
          ok: true,
          status: 200,
          statusText: 'OK',
          headers: {
            get: (name: string) => (name.toLowerCase() === 'content-length' ? '100' : null),
          },
          body: {
            getReader: () => {
              let cancelled = false;
              return {
                read: async () => {
                  // Wait until cancelled or a very long timeout
                  await new Promise<void>((_, reject) => {
                    const check = setInterval(() => {
                      if (cancelled) {
                        clearInterval(check);
                        reject(new Error('cancelled'));
                      }
                    }, 50);
                  });
                  return { done: false, value: new Uint8Array([0x01]) };
                },
                cancel: () => {
                  cancelled = true;
                },
              };
            },
          },
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
        } as any);

      try {
        const start = Date.now();
        await assert.rejects(
          async () =>
            downloadLangserver(tmpFile, undefined, undefined, { stallTimeoutMs: 1000, maxAttempts: 1 }),
          /Download timed out/
        );
        assert.ok(Date.now() - start < 5000, 'should time out quickly, not hang forever');
      } finally {
        global.fetch = originalFetch;
        if (fs.existsSync(tmpFile)) {
          fs.unlinkSync(tmpFile);
        }
      }
    });

    test('treats abort-resolved read as timeout, not success (regression)', async function () {
      this.timeout(10000);
      const tmpFile = path.join(os.tmpdir(), 'magic-scheme-test-abort-done');
      const originalFetch = global.fetch;
      // Mimics undici: reader.cancel() makes a pending read() resolve with
      // done:true instead of rejecting. The download must NOT treat this as
      // a completed download.
      global.fetch = async () =>
        ({
          ok: true,
          status: 200,
          statusText: 'OK',
          headers: {
            get: (name: string) => (name.toLowerCase() === 'content-length' ? '100' : null),
          },
          body: {
            getReader: () => {
              let cancelled = false;
              let sent = false;
              return {
                read: async () => {
                  if (!sent) {
                    sent = true;
                    return { done: false, value: new Uint8Array(50) };
                  }
                  await new Promise<void>((resolve) => {
                    const check = setInterval(() => {
                      if (cancelled) {
                        clearInterval(check);
                        resolve();
                      }
                    }, 50);
                  });
                  return { done: true, value: undefined };
                },
                cancel: () => {
                  cancelled = true;
                },
              };
            },
          },
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
        } as any);

      try {
        await assert.rejects(
          async () =>
            downloadLangserver(tmpFile, undefined, undefined, { stallTimeoutMs: 1000, maxAttempts: 1 }),
          /Download timed out/
        );
      } finally {
        global.fetch = originalFetch;
        if (fs.existsSync(tmpFile)) {
          fs.unlinkSync(tmpFile);
        }
      }
    });

    test('throws when stream ends before content-length bytes arrive', async () => {
      const tmpFile = path.join(os.tmpdir(), 'magic-scheme-test-truncated');
      const originalFetch = global.fetch;
      global.fetch = async () =>
        ({
          ok: true,
          status: 200,
          statusText: 'OK',
          headers: {
            get: (name: string) => (name.toLowerCase() === 'content-length' ? '100' : null),
          },
          body: {
            getReader: () => {
              let sent = false;
              return {
                read: async () => {
                  if (!sent) {
                    sent = true;
                    return { done: false, value: new Uint8Array(50) };
                  }
                  return { done: true, value: undefined };
                },
                cancel: () => {
                  /* no-op */
                },
              };
            },
          },
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
        } as any);

      try {
        await assert.rejects(
          async () => downloadLangserver(tmpFile, undefined, undefined, { maxAttempts: 1 }),
          /Download incomplete/
        );
      } finally {
        global.fetch = originalFetch;
        if (fs.existsSync(tmpFile)) {
          fs.unlinkSync(tmpFile);
        }
      }
    });

    test('retries after a stalled attempt and succeeds', async function () {
      this.timeout(10000);
      const tmpFile = path.join(os.tmpdir(), 'magic-scheme-test-retry');
      const originalFetch = global.fetch;
      const mockBuffer = Buffer.from('fake-binary-content');
      let fetchCalls = 0;
      global.fetch = async () => {
        fetchCalls++;
        if (fetchCalls === 1) {
          // First attempt: stall forever until cancelled, then resolve done:true.
          return {
            ok: true,
            status: 200,
            statusText: 'OK',
            headers: {
              get: (name: string) => (name.toLowerCase() === 'content-length' ? String(mockBuffer.length) : null),
            },
            body: {
              getReader: () => {
                let cancelled = false;
                return {
                  read: async () => {
                    await new Promise<void>((resolve) => {
                      const check = setInterval(() => {
                        if (cancelled) {
                          clearInterval(check);
                          resolve();
                        }
                      }, 50);
                    });
                    return { done: true, value: undefined };
                  },
                  cancel: () => {
                    cancelled = true;
                  },
                };
              },
            },
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
          } as any;
        }
        // Second attempt: complete content in one chunk.
        return {
          ok: true,
          status: 200,
          statusText: 'OK',
          headers: {
            get: (name: string) => (name.toLowerCase() === 'content-length' ? String(mockBuffer.length) : null),
          },
          body: {
            getReader: () => {
              let sent = false;
              return {
                read: async () => {
                  if (!sent) {
                    sent = true;
                    return { done: false, value: new Uint8Array(mockBuffer) };
                  }
                  return { done: true, value: undefined };
                },
                cancel: () => {
                  /* no-op */
                },
              };
            },
          },
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
        } as any;
      };

      try {
        await downloadLangserver(tmpFile, undefined, undefined, { stallTimeoutMs: 1000, maxAttempts: 2 });
        assert.strictEqual(fetchCalls, 2, 'should have retried once');
        assert.deepStrictEqual(fs.readFileSync(tmpFile), mockBuffer);
      } finally {
        global.fetch = originalFetch;
        if (fs.existsSync(tmpFile)) {
          fs.unlinkSync(tmpFile);
        }
      }
    });

    test('only reports 100% when fully downloaded', async () => {
      const tmpFile = path.join(os.tmpdir(), 'magic-scheme-test-pct');
      const originalFetch = global.fetch;
      global.fetch = async () =>
        ({
          ok: true,
          status: 200,
          statusText: 'OK',
          headers: {
            get: (name: string) => (name.toLowerCase() === 'content-length' ? '1000' : null),
          },
          body: {
            getReader: () => {
              const chunks = [new Uint8Array(999), new Uint8Array(1)];
              let index = 0;
              return {
                read: async () => {
                  if (index < chunks.length) {
                    return { done: false, value: chunks[index++] };
                  }
                  return { done: true, value: undefined };
                },
                cancel: () => {
                  /* no-op */
                },
              };
            },
          },
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
        } as any);

      const reportedMessages: string[] = [];
      const mockProgress: vscode.Progress<{ message?: string; increment?: number }> = {
        report: (value) => {
          if (value.message) {
            reportedMessages.push(value.message);
          }
        },
      };

      try {
        await downloadLangserver(tmpFile, undefined, mockProgress);
        assert.deepStrictEqual(reportedMessages, ['99%', '100%'], `got: ${reportedMessages.join(', ')}`);
      } finally {
        global.fetch = originalFetch;
        if (fs.existsSync(tmpFile)) {
          fs.unlinkSync(tmpFile);
        }
      }
    });

    test('does not retry after user cancellation', async function () {
      this.timeout(10000);
      const tmpFile = path.join(os.tmpdir(), 'magic-scheme-test-cancel-retry');
      const originalFetch = global.fetch;
      let fetchCalls = 0;
      global.fetch = async () => {
        fetchCalls++;
        return {
          ok: true,
          status: 200,
          statusText: 'OK',
          headers: {
            get: () => null,
          },
          body: {
            getReader: () => ({
              read: async () => {
                await new Promise((r) => setTimeout(r, 5000));
                return { done: false, value: new Uint8Array([0x01]) };
              },
              cancel: () => {
                /* no-op */
              },
            }),
          },
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
        } as any;
      };

      const mockToken = {
        isCancellationRequested: true,
        onCancellationRequested: () => ({ dispose: () => {} }),
      };

      try {
        await assert.rejects(
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          async () => downloadLangserver(tmpFile, mockToken as any),
          /Download cancelled/
        );
        assert.strictEqual(fetchCalls, 1, 'should not retry after cancellation');
      } finally {
        global.fetch = originalFetch;
        if (fs.existsSync(tmpFile)) {
          fs.unlinkSync(tmpFile);
        }
      }
    });

    test('reports byte progress when content-length is missing', async () => {
      const tmpFile = path.join(os.tmpdir(), 'magic-scheme-test-nosize');
      const originalFetch = global.fetch;
      const mockBuffer = Buffer.from('fake-binary-content');
      const reportedMessages: string[] = [];
      global.fetch = async () =>
        ({
          ok: true,
          status: 200,
          statusText: 'OK',
          headers: {
            get: () => null,
          },
          body: {
            getReader: () => {
              let done = false;
              return {
                read: async () => {
                  if (done) {
                    return { done: true, value: undefined };
                  }
                  done = true;
                  return { done: false, value: new Uint8Array(mockBuffer) };
                },
                cancel: () => {
                  /* no-op */
                },
              };
            },
          },
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
        } as any);

      const mockProgress: vscode.Progress<{ message?: string; increment?: number }> = {
        report: (value) => {
          if (value.message) {
            reportedMessages.push(value.message);
          }
        },
      };

      try {
        await downloadLangserver(tmpFile, undefined, mockProgress);
        assert.ok(reportedMessages.length > 0, 'should report progress messages');
        assert.ok(
          reportedMessages.some((m) => m.includes('KB downloaded')),
          `should report byte count, got: ${reportedMessages.join(', ')}`
        );
      } finally {
        global.fetch = originalFetch;
        if (fs.existsSync(tmpFile)) {
          fs.unlinkSync(tmpFile);
        }
      }
    });
  });

  suite('Version Management', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'magic-scheme-version-test-'));

    suiteTeardown(() => {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    });

    test('readLocalVersion returns undefined when file does not exist', () => {
      const result = readLocalVersion(tmpDir);
      assert.strictEqual(result, undefined);
    });

    test('writeLocalVersion and readLocalVersion roundtrip', () => {
      writeLocalVersion(tmpDir, '2.1.0');
      const result = readLocalVersion(tmpDir);
      assert.strictEqual(result, '2.1.0');
    });

    test('shouldCheckForUpdate returns true when no lastCheck file', () => {
      const result = shouldCheckForUpdate(tmpDir);
      assert.strictEqual(result, true);
    });

    test('shouldCheckForUpdate returns false within 24h', () => {
      const lastCheckPath = path.join(tmpDir, 'scheme-langserver.lastCheck');
      fs.writeFileSync(lastCheckPath, new Date().toISOString(), 'utf8');
      const result = shouldCheckForUpdate(tmpDir);
      assert.strictEqual(result, false);
    });

    test('shouldCheckForUpdate returns true after 24h', () => {
      const lastCheckPath = path.join(tmpDir, 'scheme-langserver.lastCheck');
      const oldDate = new Date(Date.now() - 25 * 60 * 60 * 1000);
      fs.writeFileSync(lastCheckPath, oldDate.toISOString(), 'utf8');
      const result = shouldCheckForUpdate(tmpDir);
      assert.strictEqual(result, true);
    });
  });

  suite('getLatestRemoteVersion', () => {
    test('extracts version from redirect URL', async () => {
      const originalFetch = global.fetch;
      global.fetch = async () =>
        ({
          url: 'https://github.com/ufo5260987423/scheme-langserver/releases/tag/2.1.0',
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
        } as any);

      try {
        const result = await getLatestRemoteVersion();
        assert.strictEqual(result, '2.1.0');
      } finally {
        global.fetch = originalFetch;
      }
    });

    test('returns undefined when fetch fails', async () => {
      const originalFetch = global.fetch;
      global.fetch = async () => {
        throw new Error('network error');
      };

      try {
        const result = await getLatestRemoteVersion();
        assert.strictEqual(result, undefined);
      } finally {
        global.fetch = originalFetch;
      }
    });
  });

  suite('isVersionAtLeast', () => {
    test('returns true for exact match', () => {
      assert.strictEqual(isVersionAtLeast('2.1.3', '2.1.3'), true);
    });

    test('returns true for greater version', () => {
      assert.strictEqual(isVersionAtLeast('2.1.4', '2.1.3'), true);
      assert.strictEqual(isVersionAtLeast('3.0.0', '2.1.3'), true);
    });

    test('returns false for lesser version', () => {
      assert.strictEqual(isVersionAtLeast('2.1.2', '2.1.3'), false);
      assert.strictEqual(isVersionAtLeast('2.0.0', '2.1.3'), false);
      assert.strictEqual(isVersionAtLeast('1.2.3', '2.1.3'), false);
    });
  });

  suite('getLangserverVersion', () => {
    function makeVersionScript(output: string, exitCode = 0): string {
      const tmpScript = path.join(os.tmpdir(), `magic-scheme-version-test-${Date.now()}-${Math.random().toString(36).slice(2)}.sh`);
      fs.writeFileSync(tmpScript, `#!/bin/sh\necho "${output}"\nexit ${exitCode}\n`);
      fs.chmodSync(tmpScript, 0o755);
      return tmpScript;
    }

    test('parses --version output', async () => {
      const tmpScript = makeVersionScript('scheme-langserver 2.1.3');
      try {
        const result = await getLangserverVersion(tmpScript);
        assert.strictEqual(result, '2.1.3');
      } finally {
        fs.unlinkSync(tmpScript);
      }
    });

    test('parses --version output with v prefix', async () => {
      const tmpScript = makeVersionScript('scheme-langserver v2.1.3');
      try {
        const result = await getLangserverVersion(tmpScript);
        assert.strictEqual(result, '2.1.3');
      } finally {
        fs.unlinkSync(tmpScript);
      }
    });

    test('falls back to -v when --version fails', async () => {
      const tmpScript = path.join(os.tmpdir(), `magic-scheme-version-fallback-test-${Date.now()}.sh`);
      fs.writeFileSync(tmpScript, `#!/bin/sh\nif [ "$1" = "--version" ]; then exit 1; fi\necho "scheme-langserver 2.1.2"\n`);
      fs.chmodSync(tmpScript, 0o755);
      try {
        const result = await getLangserverVersion(tmpScript);
        assert.strictEqual(result, '2.1.2');
      } finally {
        fs.unlinkSync(tmpScript);
      }
    });

    test('falls back to --help when --version and -v fail', async () => {
      const tmpScript = path.join(os.tmpdir(), `magic-scheme-version-help-test-${Date.now()}.sh`);
      fs.writeFileSync(tmpScript, `#!/bin/sh\nif [ "$1" = "--version" ] || [ "$1" = "-v" ]; then exit 1; fi\necho "Usage: scheme-langserver [options] (scheme-langserver 2.1.1)"\n`);
      fs.chmodSync(tmpScript, 0o755);
      try {
        const result = await getLangserverVersion(tmpScript);
        assert.strictEqual(result, '2.1.1');
      } finally {
        fs.unlinkSync(tmpScript);
      }
    });

    test('returns undefined when all version detection attempts fail', async () => {
      const tmpScript = path.join(os.tmpdir(), `magic-scheme-version-fail-test-${Date.now()}.sh`);
      fs.writeFileSync(tmpScript, `#!/bin/sh\nexit 1\n`);
      fs.chmodSync(tmpScript, 0o755);
      try {
        const result = await getLangserverVersion(tmpScript);
        assert.strictEqual(result, undefined);
      } finally {
        fs.unlinkSync(tmpScript);
      }
    });

    test('returns undefined for non-existent file', async () => {
      const result = await getLangserverVersion('/nonexistent/path/to/scheme-langserver');
      assert.strictEqual(result, undefined);
    });
  });

  suite('getLangserverLongOptions', () => {
    const RUN_SS_HELP = `Usage:

  run [option] ...

Options:
  -l, --log-path                Path to write log output.
  -m, --multi-thread            Enable multi thread.
  -t, --type-inference          Enable type inference.
  -a, --auto-expand             Enable automatic macro resolution.
  -c, --cache-path              Directory to read/write workspace FASL cache.
  -p, --package-manager         Package manager preset: akku or txt.
  -f, --file-filter             File extension filter.
  -h, --help                    Print help information.
  -v, --version                 Print version information.
  -e, --top-environment         Switch between different top environments.
`;

    function makeHelpScript(output: string): string {
      const tmpScript = path.join(os.tmpdir(), `magic-scheme-help-test-${Date.now()}-${Math.random().toString(36).slice(2)}.sh`);
      fs.writeFileSync(tmpScript, `#!/bin/sh\ncat <<'EOF'\n${output}\nEOF\n`);
      fs.chmodSync(tmpScript, 0o755);
      return tmpScript;
    }

    test('parseLongOptions extracts long option names from help text', () => {
      const options = parseLongOptions(RUN_SS_HELP);
      for (const expected of ['log-path', 'multi-thread', 'type-inference', 'auto-expand',
        'cache-path', 'package-manager', 'file-filter', 'help', 'version', 'top-environment']) {
        assert.ok(options.includes(expected), `expected --${expected} to be parsed`);
      }
    });

    test('returns options declared by the server --help output', async () => {
      const tmpScript = makeHelpScript(RUN_SS_HELP);
      try {
        const options = await getLangserverLongOptions(tmpScript);
        assert.ok(options);
        assert.ok(options.includes('auto-expand'));
        assert.ok(options.includes('cache-path'));
      } finally {
        fs.unlinkSync(tmpScript);
      }
    });

    test('returns undefined when help output declares no options', async () => {
      const tmpScript = makeHelpScript('hello, no options here');
      try {
        const options = await getLangserverLongOptions(tmpScript);
        assert.strictEqual(options, undefined);
      } finally {
        fs.unlinkSync(tmpScript);
      }
    });

    test('returns undefined for non-existent file', async () => {
      const options = await getLangserverLongOptions('/nonexistent/path/to/scheme-langserver');
      assert.strictEqual(options, undefined);
    });
  });
});
