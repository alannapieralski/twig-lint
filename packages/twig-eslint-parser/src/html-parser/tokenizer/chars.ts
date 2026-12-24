import type { Range, TemplateInfo } from '../types/index.js';

/** A run of source text read as one unit: HTML characters, or one whole Twig block when it has a template. */
export class Chars {
  public constructor(
    public value: string,
    public range: Range,
    public readonly template?: TemplateInfo
  ) {}

  public concat(chars: Chars): void {
    this.value += chars.value;
    this.range[1] = chars.range[1];
  }
}
