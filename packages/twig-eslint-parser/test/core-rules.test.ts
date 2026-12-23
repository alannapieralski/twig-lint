import { builtinRules } from 'eslint/use-at-your-own-risk';
import { describe, expect, it } from 'vitest';
import { CORE_RULES_OFF } from '../src/core-rules.js';

describe('CORE_RULES_OFF', () => {
  it('turns off every rule built into the installed ESLint', () => {
    expect([...builtinRules.keys()].filter((ruleName) => CORE_RULES_OFF[ruleName] !== 'off')).toEqual([]);
  });
});
