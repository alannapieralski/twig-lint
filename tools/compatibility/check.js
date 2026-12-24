import { deepStrictEqual, ok, strictEqual } from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { loadESLint } from 'eslint';
import twigHtml from 'eslint-plugin-twig-html';
import twigTailwind from 'eslint-plugin-twig-tailwind';

const TAILWIND_TEMPLATE = '{% set classes = [\'flex  p-4\', "card--#{variant}"] %}';

const WHOLE_CONFIG_CHECK = 'twig-html/config:recommended';

const [canaryArgument] = process.argv.slice(2);

ok(canaryArgument, 'Usage: node check.js <canaries folder>');

const canaryRoot = resolve(canaryArgument);

const ESLint = await loadESLint({
  useFlatConfig: true
});

function readCanary(file) {
  return readFileSync(join(canaryRoot, file), 'utf8');
}

function createLinter(cwd, config, fix) {
  return new ESLint({
    cwd,
    fix,
    overrideConfigFile: true,
    overrideConfig: [config]
  });
}

function configFor(check) {
  const { recommended } = twigHtml.configs;

  if (check === WHOLE_CONFIG_CHECK) {
    return recommended;
  }

  return {
    ...recommended,
    rules: {
      [check]: 'warn'
    }
  };
}

const expectations = Object.entries(JSON.parse(readCanary('expectations.json')));

const fixes = expectations.flatMap(([file, entries]) => entries
  .filter((entry) => entry.output !== undefined)
  .map(({ check, output }) => ({
    file,
    check,
    output
  })));

ok(fixes.length > 0, 'No canary has an expected output.');

for (const { file, check, output } of fixes) {
  const [result] = await createLinter(canaryRoot, configFor(check), true).lintText(readCanary(file), {
    filePath: join(canaryRoot, file)
  });

  strictEqual(result.output, readCanary(output), `${check} fixes ${file} differently`);
}

const canaryResults = await createLinter(canaryRoot, twigHtml.configs.recommended, false).lintFiles(['**/*.twig']);

strictEqual(canaryResults.length, expectations.length, 'Not every canary was linted.');

const [tailwindResult] = await createLinter(process.cwd(), twigTailwind.configs.drupal, false)
  .lintText(TAILWIND_TEMPLATE, {
    filePath: 'template.html.twig'
  });

const tailwindRuleIds = new Set(tailwindResult.messages.map((message) => message.ruleId));

deepStrictEqual(
  ['better-tailwindcss/no-unnecessary-whitespace', 'twig-tailwind/no-twig-interpolation']
    .filter((ruleId) => !tailwindRuleIds.has(ruleId)),
  [],
  'The tailwind config missed a problem.',
);

process.stdout.write(
  `ESLint ${ESLint.version} on Node ${process.version}: ${fixes.length} fixes, ${canaryResults.length} canaries passed.\n`,
);
