import { parseForESLint } from '../../src/index.js';
import { isClosingTag, isMiddleTag } from '../../src/twig/block-roles.js';
import { CONVERTED_TAGS } from '../../src/twig/tag-grammar.js';
import { describeTree } from './describe-tree.js';
import type { EstreeNode } from '../../src/estree.js';
import type { Range } from '../../src/range.js';
import type { TwigBlockSummary } from '../../src/twig/blocks.js';

export type TwigBlockVerdict = {
  readonly source: string;
  readonly error: string | null;
  readonly tree?: string 
};

export type BlockVerdictComparison = {
  readonly disagreements: readonly {
    readonly range: Range;
    readonly description: string 
  }[];
  readonly rejectedByBoth: readonly {
    readonly range: Range;
    readonly twigError: string 
  }[];
};

const UNPARSED_MESSAGE_PREFIX = 'This Twig block could not be parsed: ';

function isJudgedByTheParser(block: TwigBlockSummary): boolean {
  return block.kind === 'print' || (block.kind === 'tag' && CONVERTED_TAGS.has(block.tagName ?? ''));
}

function describeOurTree(statements: readonly EstreeNode[], block: TwigBlockSummary): string | undefined {
  const statement = statements.find(({ start, end }) => block.range[0] <= start && end <= block.range[1]);

  return statement && describeTree(statement, block.tagName);
}

/**
 * Checks that the parser reads every block Twig accepts, and builds the same tree. A block Twig rejects may be read or
 * reported.
 *
 * @param code - The template source.
 * @param twigVerdicts - Twig's verdict and tree per block source, from tools/twig-oracle/parse.php.
 * @returns The accepted blocks we cannot read or read differently, and the blocks both reject.
 */
export function compareBlockVerdictsWithTwig(
  code: string,
  twigVerdicts: readonly TwigBlockVerdict[],
): BlockVerdictComparison {
  const { ast, services } = parseForESLint(code);
  const twigErrorBySource = new Map(twigVerdicts.map((verdict) => [verdict.source, verdict.error]));
  const twigTreeBySource = new Map(twigVerdicts.map((verdict) => [verdict.source, verdict.tree]));

  const ourReasonBySource = new Map(services.twig.diagnostics
    .filter((diagnostic) => diagnostic.code === 'x-unparsed-twig')
    .map((diagnostic) => [code.slice(...diagnostic.range), diagnostic.message.replace(UNPARSED_MESSAGE_PREFIX, '')]));

  const judgedBlocks = services.twig.blocks.filter(isJudgedByTheParser);
  const disagreements: BlockVerdictComparison['disagreements'][number][] = [];
  const rejectedByBoth: BlockVerdictComparison['rejectedByBoth'][number][] = [];

  for (const block of judgedBlocks) {
    const source = code.slice(...block.range);
    const twigError = twigErrorBySource.get(source);
    const canTwigLeaveItUnjudged = isClosingTag(block) || isMiddleTag(block);

    if (twigError === undefined && canTwigLeaveItUnjudged) {
      continue;
    }

    if (twigError === undefined) {
      disagreements.push({
        range: block.range,
        description: `no verdict from Twig: ${source}` 
      });

      continue;
    }

    const ourReason = ourReasonBySource.get(source);

    if (twigError !== null && ourReason !== undefined) {
      rejectedByBoth.push({
        range: block.range,
        twigError 
      });
    }

    if (twigError === null && ourReason !== undefined) {
      disagreements.push({
        range: block.range,
        description: `Twig accepts it where we say "${ourReason}": ${source}` 
      });
    }

    const twigTree = twigTreeBySource.get(source);

    if (twigTree === undefined || ourReason !== undefined) {
      continue;
    }

    const ourTree = describeOurTree(ast.twigBody, block);

    if (ourTree !== twigTree) {
      disagreements.push({
        range: block.range,
        description: `Twig reads ${twigTree} where we read ${ourTree}: ${source}` 
      });
    }
  }

  return {
    disagreements,
    rejectedByBoth 
  };
}
