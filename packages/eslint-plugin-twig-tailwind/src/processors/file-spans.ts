import { findTwigStrings, TwigSyntaxError } from 'twig-eslint-parser';
import type { TwigStringSummary } from 'twig-eslint-parser';

export type FileSpans = {
  readonly text: string;
  readonly lineStarts: readonly number[];
  readonly twigStrings: readonly TwigStringSummary[];
};

const ESLINT_LINE_BREAK = /\r\n|[\r\n\u2028\u2029]/gu;

function findLineStarts(text: string): number[] {
  return [0, ...[...text.matchAll(ESLINT_LINE_BREAK)].map((match) => (match.index as number) + match[0].length)];
}

function findTwigStringsOrNone(text: string): readonly TwigStringSummary[] {
  try {
    return findTwigStrings(text);
  } catch (error) {
    if (error instanceof TwigSyntaxError) {
      return [];
    }

    throw error;
  }
}

export function readFileSpans(text: string): FileSpans {
  return {
    text,
    lineStarts: findLineStarts(text),
    twigStrings: findTwigStringsOrNone(text) 
  };
}

export function offsetOf(spans: FileSpans, line: number, column: number): number | undefined {
  const lineStart = spans.lineStarts[line - 1];

  if (lineStart === undefined) {
    return undefined;
  }

  return lineStart + column - 1;
}
