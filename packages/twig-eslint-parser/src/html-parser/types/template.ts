import type { Range } from './range.js';

export type TemplateKind = 'print' | 'tag' | 'comment';

/** Where one Twig block opens and closes in the source, as the ranges of its two delimiters. */
export type TemplateInfo = {
  open: Range;
  close: Range;
  kind: TemplateKind;
};
