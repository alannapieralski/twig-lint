import { DIAGNOSTIC_CODES } from 'twig-eslint-parser';
import type { DiagnosticCode } from 'twig-eslint-parser';

export type Options = { [Code in DiagnosticCode]?: boolean };

const EVERY_CODE_ENABLED = DIAGNOSTIC_CODES.map((code) => [code, true]);

export const defaultOptions = Object.fromEntries(EVERY_CODE_ENABLED) as Required<Options>;

export const optionsSchema = {
  type: 'object',
  properties: Object.fromEntries(DIAGNOSTIC_CODES.map((code) => [code, {
    type: 'boolean' 
  }])),
  additionalProperties: false,
} as const;

export function resolveOptions(rawOptions: unknown): Required<Options> {
  return {
    ...defaultOptions,
    ...(rawOptions as Options | undefined) 
  };
}
