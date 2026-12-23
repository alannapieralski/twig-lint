import { containsGroupDelimiter, isGroupDelimiter } from './class-groups.js';
import { offsetOf } from './file-spans.js';
import type { Linter } from 'eslint';
import type { TwigStringSummary } from 'twig-eslint-parser';
import type { FileSpans } from './file-spans.js';

const SILENCED_RULE_PREFIX = 'better-tailwindcss/';
const LINE_WRAPPING_RULE = 'better-tailwindcss/enforce-consistent-line-wrapping';

function twigStringsAround(message: Linter.LintMessage, spans: FileSpans): readonly TwigStringSummary[] {
  const offset = offsetOf(spans, message.line, message.column);

  if (offset === undefined) {
    return [];
  }

  return spans.twigStrings.filter(({ range: [start, end] }) => offset >= start && offset < end);
}

function isUnsafeInsideTwigString(message: Linter.LintMessage, spans: FileSpans): boolean {
  const enclosingStrings = twigStringsAround(message, spans);

  if (message.ruleId === LINE_WRAPPING_RULE) {
    return enclosingStrings.length > 0;
  }

  return enclosingStrings.some((string) => string.isInterpolated);
}

function isAboutAGroupDelimiter(message: Linter.LintMessage, spans: FileSpans): boolean {
  if (message.endLine === undefined || message.endColumn === undefined) {
    return false;
  }

  const start = offsetOf(spans, message.line, message.column);
  const end = offsetOf(spans, message.endLine, message.endColumn);

  return start !== undefined && end !== undefined && isGroupDelimiter(spans.text.slice(start, end));
}

function isAboutAGroupedClassList(message: Linter.LintMessage, spans: FileSpans): boolean {
  if (isAboutAGroupDelimiter(message, spans)) {
    return true;
  }

  return message.fix !== undefined && containsGroupDelimiter(spans.text.slice(...message.fix.range));
}

export function isSilencedMessage(message: Linter.LintMessage, spans: FileSpans): boolean {
  if (!message.ruleId?.startsWith(SILENCED_RULE_PREFIX)) {
    return false;
  }

  return isUnsafeInsideTwigString(message, spans) || isAboutAGroupedClassList(message, spans);
}
