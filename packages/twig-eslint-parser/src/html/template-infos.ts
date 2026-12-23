import { delimiterEndOf } from '../twig/blocks.js';
import type { TemplateInfo } from '../html-parser/types/index.js';
import type { TwigBlock } from '../twig/blocks.js';

function templateInfoOf(block: TwigBlock): TemplateInfo {
  const end = delimiterEndOf(block);

  return {
    open: [block.start, block.start + 2],
    close: [end - 2, end],
    kind: block.kind 
  };
}

export function templateInfosOf(blocks: readonly TwigBlock[]): TemplateInfo[] {
  return blocks.map(templateInfoOf);
}
