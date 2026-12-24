import { pairingKeyOf } from '../../html-parser/utils/tag-name.js';
import { isRangeWithin } from '../../range.js';
import { findTwigBranchSpans, isInsideTwigBranch, isSameOnEveryTwigBranch } from '../../twig/balance.js';
import { openTagRangeOf } from './markup-elements.js';
import type { ParseError } from '../../html-parser/types/index.js';
import type { Range } from '../../range.js';
import type { TwigBlockSummary } from '../../twig/blocks.js';
import type { MarkupElement } from './markup-elements.js';

export type TwigPolicySource = {
  readonly blocks: readonly TwigBlockSummary[];
  readonly elements: readonly MarkupElement[];
  readonly elementsByTagStart: ReadonlyMap<number, MarkupElement>;
};

type TwigPolicy = {
  readonly blocks: readonly TwigBlockSummary[];
  readonly branchSpans: readonly Range[];
  readonly elementsByTagStart: ReadonlyMap<number, MarkupElement>;
  readonly firstCloseAcrossBranchesByName: ReadonlyMap<string, number>;
};

type StrayEndTag = Extract<ParseError, {
  code: 'x-invalid-end-tag' 
}>;
type DuplicateAttribute = Extract<ParseError, {
  code: 'duplicate-attribute' 
}>;

function findFirstCloseAcrossBranchesByName(
  elements: readonly MarkupElement[],
  blocks: readonly TwigBlockSummary[],
): Map<string, number> {
  const firstCloseByName = new Map<string, number>();
  const unclosedElements = elements.filter((element) => !element.close && !element.selfClosing);

  const pairedAcrossBranches = elements.filter(
    (element) => element.close && !isSameOnEveryTwigBranch(element.range, blocks),
  );

  for (const element of pairedAcrossBranches) {
    const closeStart = element.close?.range[0] ?? element.range[1];
    const closedWithIt = unclosedElements.filter((inner) => isRangeWithin(inner.range, element.range));

    for (const closed of [element, ...closedWithIt]) {
      const name = pairingKeyOf(closed.name ?? '');

      firstCloseByName.set(name, Math.min(firstCloseByName.get(name) ?? Infinity, closeStart));
    }
  }

  return firstCloseByName;
}

function isOpenTagSameOnEveryBranch(tagStart: number, policy: TwigPolicy): boolean {
  const element = policy.elementsByTagStart.get(tagStart);

  return !element?.openEnd || isSameOnEveryTwigBranch(openTagRangeOf(element), policy.blocks);
}

function isEndTagKept(error: StrayEndTag, policy: TwigPolicy): boolean {
  const isInBranch = isInsideTwigBranch(error.range[0], policy.branchSpans);
  const closedAcrossBranchesAt = policy.firstCloseAcrossBranchesByName.get(pairingKeyOf(error.name)) ?? Infinity;
  const wasClosedAcrossBranchesBefore = closedAcrossBranchesAt < error.range[0];

  return !isInBranch && !wasClosedAcrossBranchesBefore;
}

function isUnclosedElementKept(error: Extract<ParseError, {
  code: 'x-unclosed-element' 
}>, policy: TwigPolicy): boolean {
  return isSameOnEveryTwigBranch(error.element.range, policy.blocks);
}

function isKeptByPolicy(error: Exclude<ParseError, DuplicateAttribute>, policy: TwigPolicy): boolean {
  switch (error.code) {
    case 'eof-in-comment':
      return true;
    case 'eof-in-tag':
    case 'unexpected-character-in-attribute-name':
    case 'unexpected-character-in-unquoted-attribute-value':
    case 'unexpected-equals-sign-before-attribute-name':
      return isOpenTagSameOnEveryBranch(error.tagStart, policy);
    case 'x-invalid-end-tag':
      return isEndTagKept(error, policy);
    case 'x-unclosed-element':
      return isUnclosedElementKept(error, policy);
  }
}

/** Reports each repeat against the first attribute of that name that renders on every Twig branch. */
function findRepeatsOutsideBranches(
  errors: readonly DuplicateAttribute[],
  branchSpans: readonly Range[],
): DuplicateAttribute[] {
  const firstOutsideByOriginal = new Map<number, DuplicateAttribute['firstRange']>();
  const repeats: DuplicateAttribute[] = [];

  for (const error of errors) {
    const original = error.firstRange[0];

    if (!isInsideTwigBranch(original, branchSpans)) {
      firstOutsideByOriginal.set(original, error.firstRange);
    }

    if (isInsideTwigBranch(error.range[0], branchSpans)) {
      continue;
    }

    const firstRange = firstOutsideByOriginal.get(original);

    if (firstRange) {
      repeats.push({
        ...error,
        firstRange 
      });
    } else {
      firstOutsideByOriginal.set(original, error.range);
    }
  }

  return repeats;
}

/**
 * Keeps the markup errors whose truth does not depend on which Twig branch renders.
 *
 * @param errors - The errors the HTML parser raised, in any order.
 * @param source - The template's Twig blocks and elements.
 * @returns The errors to report.
 */
export function applyTwigPolicy(errors: readonly ParseError[], source: TwigPolicySource): ParseError[] {
  const policy: TwigPolicy = {
    blocks: source.blocks,
    branchSpans: findTwigBranchSpans(source.blocks),
    elementsByTagStart: source.elementsByTagStart,
    firstCloseAcrossBranchesByName: findFirstCloseAcrossBranchesByName(source.elements, source.blocks),
  };

  const duplicates = errors.filter((error) => error.code === 'duplicate-attribute');
  const otherErrors = errors.filter((error) => error.code !== 'duplicate-attribute');
  const keptErrors = otherErrors.filter((error) => isKeptByPolicy(error, policy));

  return [...keptErrors, ...findRepeatsOutsideBranches(duplicates, policy.branchSpans)];
}
