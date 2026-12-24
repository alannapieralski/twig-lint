import { parseForESLint } from 'twig-eslint-parser';
import type { TwigStringSummary } from 'twig-eslint-parser';

export type FileSpans = {
  readonly text: string;
  readonly lineStarts: readonly number[];
  readonly twigStrings: readonly TwigStringSummary[];
  readonly hasParseErrors: boolean;
};

const ESLINT_LINE_BREAK = /\r\n|[\r\n\u2028\u2029]/gu;

function findLineStarts(text: string): number[] {
  return [0, ...[...text.matchAll(ESLINT_LINE_BREAK)].map((match) => (match.index as number) + match[0].length)];
}

/** Reads the Twig strings and parse errors of a template. ESLint reports a template that cannot be parsed itself. */
function readTwig(text: string): Pick<FileSpans, 'twigStrings' | 'hasParseErrors'> {
  try {
    const { strings, diagnostics } = parseForESLint(text).services.twig;

    return {
      twigStrings: strings,
      hasParseErrors: diagnostics.length > 0 
    };
  } catch {
    return {
      twigStrings: [],
      hasParseErrors: true 
    };
  }
}

export function readFileSpans(text: string): FileSpans {
  return {
    text,
    lineStarts: findLineStarts(text),
    ...readTwig(text) 
  };
}

export function offsetOf(spans: FileSpans, line: number, column: number): number | undefined {
  const lineStart = spans.lineStarts[line - 1];

  if (lineStart === undefined) {
    return undefined;
  }

  return lineStart + column - 1;
}
