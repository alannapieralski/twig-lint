import js from '@eslint/js';
import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';
import twigParser, { CORE_RULES_OFF } from '../../src/index.js';
import type { Linter } from 'eslint';

async function lint(code: string, rules: Linter.RulesRecord = {}) {
  const eslint = new ESLint({
    overrideConfigFile: true,
    overrideConfig: [{
      files: ['**/*.twig'],
      languageOptions: {
        parser: twigParser 
      },
      rules 
    }],
  });

  const [result] = await eslint.lintText(code, {
    filePath: 'template.html.twig' 
  });

  if (!result) {
    throw new Error('ESLint returned no result.');
  }

  return result;
}

describe('twig-eslint-parser inside ESLint', () => {
  it('does not crash on Drupal docblock comments that contain {{ }}', async () => {
    const result = await lint('{# Use {{ content }} to print everything. #}<p class="flex">x</p>');

    expect(result.messages).toEqual([]);
  });

  it.each([
    '{# eslint-disable no-restricted-syntax #}\n<p></p>',
    '{#- eslint-disable-next-line no-restricted-syntax -#}\n<p></p>',
    '<p></p> {# eslint-disable-line no-restricted-syntax -- a reason #}',
  ])('obeys the directive in %j', async (code) => {
    const result = await lint(code, {
      'no-restricted-syntax': ['error', 'Tag'] 
    });

    expect(result.messages).toEqual([]);
  });

  it.each(['a {# b #} c', '<a title="{# b #}">x</a>', '<script>{# b #}</script>', '<!-- {# b #} -->', '{# a #}{# b #}', '<div {# b #}></div>'])('lints %j with a Twig comment in it', async (code) => {
    expect((await lint(code)).messages).toEqual([]);
  });

  it.each(['{# global styles: see x #}', '{# eslint is run from the theme folder #}', '{# exported from the theme #}'])('does not read the wording of %j as configuration', async (code) => {
    const result = await lint(code);

    expect(result.messages).toEqual([]);
  });

  it('does not look for JavaScript variables in Twig', async () => {
    const result = await lint('{% set a, b = 1, 2 %}{% from "f" import c %}{{ d is not null }}', {
      'no-undef': 'error',
      'no-unused-vars': 'error' 
    });

    expect(result.messages).toEqual([]);
  });

  it('runs no core rule on Twig once CORE_RULES_OFF follows the configs that turn them on', async () => {
    const result = await lint('{% if a == b %}{{ c ~ d }}{% endif %}', {
      ...js.configs.all.rules,
      semi: 'error',
      indent: 'error',
      ...CORE_RULES_OFF 
    });

    expect(result.messages).toEqual([]);
  });

  it('reports invalid Twig as a positioned parsing error', async () => {
    const result = await lint('<p>{{ foo </p>');

    expect(result.messages.map((message) => [message.fatal, message.message])).toEqual([[true, 'Parsing error: Unclosed variable opened at {1:4}.']]);
  });

  it.each(['<div class="a"\n  <p>x</p>\n</div>', '<div{{ attributes }} <p>x</p></div>'])('reads past broken markup in %j instead of failing the file', async (code) => {
    const result = await lint(code);

    expect(result.messages).toEqual([]);
  });
});
