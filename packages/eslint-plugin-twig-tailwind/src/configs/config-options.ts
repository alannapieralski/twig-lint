import { isSelector } from './selector-validation.js';
import type { ClassSelector } from '../selectors/class-selector.js';

export type ConfigOptions = {
  readonly drupal?: boolean;
  readonly selectors?: readonly ClassSelector[];
  readonly lineWrapping?: Readonly<Record<string, unknown>>;
};

const KNOWN_OPTION_NAMES: ReadonlySet<string> = new Set(['drupal', 'selectors', 'lineWrapping']);

function isOptionsObject(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function parseConfigOptions(options: unknown): Required<ConfigOptions> {
  if (!isOptionsObject(options)) {
    throw new TypeError('createConfig() takes an options object, such as { drupal: true }.');
  }

  const unknownNames = Object.keys(options).filter((optionName) => !KNOWN_OPTION_NAMES.has(optionName));

  if (unknownNames.length > 0) {
    throw new TypeError(`createConfig() has no option named ${unknownNames.join(', ')}. Its options are drupal, selectors and lineWrapping.`);
  }

  const { drupal = false, selectors = [], lineWrapping = {} } = options as ConfigOptions;

  if (typeof drupal !== 'boolean') {
    throw new TypeError('createConfig() option "drupal" must be true or false.');
  }

  if (!Array.isArray(selectors) || !selectors.every(isSelector)) {
    throw new TypeError('createConfig() option "selectors" must be an array of better-tailwindcss selectors, each with a name pattern (or a path pattern for callee and tag), an optional match array of strings, objectKeys or objectValues matchers, and every pattern a valid regular expression.');
  }

  if (!isOptionsObject(lineWrapping)) {
    throw new TypeError('createConfig() option "lineWrapping" must be an object of enforce-consistent-line-wrapping options.');
  }

  return {
    drupal,
    selectors,
    lineWrapping 
  };
}
