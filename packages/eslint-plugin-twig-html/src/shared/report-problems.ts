import { readTwigServices } from 'twig-eslint-parser';
import type { Rule } from 'eslint';
import type { Edit, Problem } from './problem.js';

const fixFor = (edits: readonly Edit[]) => (fixer: Rule.RuleFixer) => {
  return edits.map((edit) => fixer.replaceTextRange([...edit.range], edit.text));
};

/**
 * Reports each problem, with its fix only when the parser read the whole template without a parse error.
 *
 * @param context - The context of the rule that found the problems.
 * @param problems - The problems to report.
 */
export function reportProblems(context: Rule.RuleContext, problems: readonly Problem[]): void {
  const { sourceCode } = context;
  const isFixable = readTwigServices(sourceCode, context.id).diagnostics.length === 0;

  for (const { range, messageId, data, edits } of problems) {
    context.report({
      loc: {
        start: sourceCode.getLocFromIndex(range[0]),
        end: sourceCode.getLocFromIndex(range[1]) 
      },
      messageId,
      data,
      ...(edits && isFixable && {
        fix: fixFor(edits) 
      }),
    });
  }
}
