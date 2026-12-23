import { analyze as analyseScopes } from 'eslint-scope';
import { unionWith } from 'eslint-visitor-keys';
import { omitInterpolatedAttributes } from './attributes.js';
import { compareDiagnostics } from './diagnostics.js';
import { findMarkupDiagnostics } from './html/diagnostics/find-markup-diagnostics.js';
import { parseMarkup } from './html/parse-markup.js';
import { parseTwigParserOptions } from './options.js';
import { createOffsetLocator } from './source-text.js';
import { blockRangeOf, groupTwigBlocks, summariseTwigBlocks } from './twig/blocks.js';
import { cutCommentsOutOfTokens, findTwigDirectiveComments } from './twig/comments.js';
import { findMisplacedTagDiagnostics, pairTwigTags } from './twig/tag-structure.js';
import { summariseTwigStrings } from './twig/strings.js';
import { parseTwigBlock } from './twig/tag-grammar.js';
import { TwigSyntaxError, tokenizeTwig } from './twig/tokens.js';
import type { Linter } from 'eslint';
import type { OmittedAttribute } from './attributes.js';
import type { TwigDiagnostic } from './diagnostics.js';
import type { EstreeNode } from './estree.js';
import type { MarkupTreeNode } from './html/diagnostics/markup-elements.js';
import type { HtmlProgram } from './html/program.js';
import type { SourcePosition } from './source-text.js';
import type { TwigBlock, TwigBlockSummary } from './twig/blocks.js';
import type { TwigComment } from './twig/comments.js';
import type { TwigStringSummary } from './twig/strings.js';

export type ParserOptions = {
  readonly ignoreInterpolatedAttributes?: readonly string[];
  readonly rawContentTags?: readonly string[] 
} & Record<string, unknown>;

export type TwigParserServices = {
  readonly convertedBlockCount: number;
  readonly ignoredBlockCount: number;
  readonly diagnostics: readonly TwigDiagnostic[];
  readonly unreadableTagStarts: readonly number[];
  readonly omittedAttributes: readonly OmittedAttribute[];
  readonly blocks: readonly TwigBlockSummary[];
  readonly strings: readonly TwigStringSummary[];
};

export type TwigParseResult = Omit<Linter.ESLintParseResult, 'ast' | 'services'> & {
  readonly ast: Linter.ESLintParseResult['ast'] & {
    readonly twigBody: readonly EstreeNode[] 
  };
  readonly services: Record<string, unknown> & {
    readonly twig: TwigParserServices 
  };
};

type TwigExpressions = {
  readonly statements: EstreeNode[];
  readonly convertedBlockCount: number;
  readonly ignoredBlockCount: number;
  readonly unparsedBlockDiagnostics: TwigDiagnostic[];
};

function describeUnparsedBlock(block: TwigBlock, reason: string): TwigDiagnostic {
  return {
    code: 'x-unparsed-twig',
    message: `This Twig block could not be parsed: ${reason}`,
    range: blockRangeOf(block) 
  };
}

function convertTwigBlocks(
  blocks: readonly TwigBlock[],
  openerIndexByBlockIndex: ReadonlyMap<number, number>,
  locate: (offset: number) => SourcePosition,
): TwigExpressions {
  const statements: EstreeNode[] = [];
  const unparsedBlockDiagnostics: TwigDiagnostic[] = [];
  let convertedBlockCount = 0;
  let ignoredBlockCount = 0;

  for (const [index, block] of blocks.entries()) {
    const openerIndex = openerIndexByBlockIndex.get(index);
    const opener = openerIndex === undefined ? undefined : blocks[openerIndex];
    const parsed = parseTwigBlock(block, locate, opener);

    if (parsed === undefined) {
      ignoredBlockCount += 1;
      continue;
    }

    if (!parsed.isParsed) {
      unparsedBlockDiagnostics.push(describeUnparsedBlock(block, parsed.reason));
      continue;
    }

    convertedBlockCount += 1;
    statements.push(...parsed.statements);
  }

  return {
    statements,
    convertedBlockCount,
    ignoredBlockCount,
    unparsedBlockDiagnostics 
  };
}

function addTwigComments(program: HtmlProgram, code: string, blocks: readonly TwigBlock[]) {
  const locate = createOffsetLocator(code);

  const isInHtmlComment = ({ range }: TwigComment) => {
    return program.comments.some((comment) => comment.range[0] <= range[0] && range[1] <= comment.range[1]);
  };

  const twigComments = findTwigDirectiveComments(code, blocks, locate).filter((comment) => !isInHtmlComment(comment));
  const comments = [...program.comments, ...twigComments].sort((first, second) => first.range[0] - second.range[0]);

  return {
    comments,
    tokens: cutCommentsOutOfTokens(
      program.tokens as Parameters<typeof cutCommentsOutOfTokens>[0],
      twigComments,
      locate,
    ),
  };
}

function parseMarkupWithinStack(code: string, blocks: readonly TwigBlock[], rawContentTags: ReadonlySet<string>) {
  try {
    return parseMarkup(code, blocks, rawContentTags);
  } catch (error) {
    if (error instanceof RangeError && /call stack/i.test(error.message)) {
      throw new Error('twig-eslint-parser could not parse this file because its markup is nested too deeply.', {
        cause: error 
      });
    }

    throw error;
  }
}

export function parseForESLint(code: string, options: ParserOptions = {}): TwigParseResult {
  const { ignoreInterpolatedAttributes, rawContentTags } = parseTwigParserOptions(options);
  const tokens = tokenizeTwig(code);
  const blocks = groupTwigBlocks(tokens);
  const blockSummaries = summariseTwigBlocks(blocks);
  const tagPairs = pairTwigTags(blockSummaries);

  if (!tagPairs.isPaired) {
    const { line, column } = createOffsetLocator(code)(tagPairs.unpairedTag.block.range[0]);
    throw new TwigSyntaxError(tagPairs.unpairedTag.message, line, column + 1);
  }

  const misplacedTagDiagnostics = findMisplacedTagDiagnostics(blockSummaries, tagPairs.openerIndexByBlockIndex);

  const markup = parseMarkupWithinStack(code, blocks, rawContentTags);

  const { diagnostics: markupDiagnostics, unreadableTagStarts } = findMarkupDiagnostics({
    errors: markup.errors,
    document: markup.ast.body[0] as MarkupTreeNode,
    text: code,
    blocks: blockSummaries 
  });

  const omittedAttributes = omitInterpolatedAttributes(markup.ast, ignoreInterpolatedAttributes);
  const locate = createOffsetLocator(code);
  const convertedBlocks = convertTwigBlocks(blocks, tagPairs.openerIndexByBlockIndex, locate);
  const { statements, unparsedBlockDiagnostics, ...blockCounts } = convertedBlocks;
  const allDiagnostics = [...markupDiagnostics, ...misplacedTagDiagnostics, ...unparsedBlockDiagnostics];
  const diagnostics = allDiagnostics.sort(compareDiagnostics);
  const visitorKeys = unionWith(markup.visitorKeys);

  const ast = {
    ...markup.ast,
    ...addTwigComments(markup.ast, code, blocks),
    twigBody: statements 
  } as unknown as TwigParseResult['ast'];

  const scopeManager = analyseScopes({
    type: 'Program',
    body: [],
    range: ast.range,
    sourceType: 'script' 
  } as unknown as Parameters<typeof analyseScopes>[0]);

  return {
    ast,
    scopeManager,
    visitorKeys: {
      ...visitorKeys,
      Program: [...(visitorKeys['Program'] ?? []), 'twigBody'] 
    },
    services: {
      twig: {
        ...blockCounts,
        diagnostics,
        unreadableTagStarts,
        omittedAttributes,
        blocks: blockSummaries,
        strings: summariseTwigStrings(tokens) 
      } 
    },
  };
}
