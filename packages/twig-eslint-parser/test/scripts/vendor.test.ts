import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

const vendorScript = resolve(import.meta.dirname, '../../scripts/vendor.ts');
const shippedLexer = resolve(import.meta.dirname, '../../src/lexer/Lexer.ts');
const temporaryDirectories: string[] = [];

function createGitRepository(): string {
  const directory = mkdtempSync(join(tmpdir(), 'vendor-test-'));

  temporaryDirectories.push(directory);

  execFileSync('git', ['init', '-q'], {
    cwd: directory 
  });

  return directory;
}

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    rmSync(directory, {
      recursive: true,
      force: true 
    });
  }
});

describe('scripts/vendor.ts --workspace', () => {
  it('applies every patch to a workspace inside another git repository', () => {
    const workspace = join(createGitRepository(), 'workspace');

    execFileSync(process.execPath, [vendorScript, '--workspace', 'twig-lexer', workspace], {
      stdio: 'pipe' 
    });

    const patchedLexer = join(workspace, 'src/main/lib/Lexer.ts');

    expect(existsSync(patchedLexer)).toBe(true);
    expect(readFileSync(patchedLexer, 'utf8')).toBe(readFileSync(shippedLexer, 'utf8'));
  });
});
