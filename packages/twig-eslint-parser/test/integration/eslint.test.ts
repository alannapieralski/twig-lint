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

async function rulesReportedBy(code: string) {
  const { messages } = await lint(code, {
    'no-restricted-syntax': ['error', 'Program'] 
  });

  return messages.map((message) => message.ruleId);
}

describe('twig-eslint-parser inside ESLint', () => {
  it('runs rules on a template whose Drupal docblock contains {{ }}', async () => {
    const code = '{# Use {{ content }} to print everything. #}<p class="flex">x</p>';

    expect(await rulesReportedBy(code)).toEqual(['no-restricted-syntax']);
  });

  it.each([
    '{# eslint-disable no-restricted-syntax #}\n<p></p>',
    '{#- eslint-disable-next-line no-restricted-syntax -#}\n<p></p>',
    '<p></p> {# eslint-disable-line no-restricted-syntax -- a reason #}',
    '<!-- eslint-disable no-restricted-syntax -->\n<p></p>',
  ])('obeys the directive in %j', async (code) => {
    const result = await lint(code, {
      'no-restricted-syntax': ['error', 'Tag'] 
    });

    expect(result.messages).toEqual([]);
  });

  it.each(['a {# b #} c', '<a title="{# b #}">x</a>', '<script>{# b #}</script>', '<!-- {# b #} -->', '{# a #}{# b #}', '<div {# b #}></div>'])('runs rules on %j, which has a Twig comment in it', async (code) => {
    expect(await rulesReportedBy(code)).toEqual(['no-restricted-syntax']);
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

  it.each(['<div class="a"\n  <p>x</p>\n</div>', '<div{{ attributes }} <p>x</p></div>'])('runs rules on %j instead of failing the file over its broken markup', async (code) => {
    expect(await rulesReportedBy(code)).toEqual(['no-restricted-syntax']);
  });
});
