import { createOffsetLocator } from '../../source-text.js';
import { Chars } from './chars.js';
import type { Range, TemplateInfo } from '../types/index.js';
import type { SourceLocation } from '../../source-text.js';

function splitIntoChars(source: string, templateInfos: readonly TemplateInfo[]): Chars[] {
  const charsList: Chars[] = [];
  let offset = 0;
  let templateIndex = 0;

  while (offset < source.length) {
    const template = templateInfos[templateIndex];

    if (template && template.open[0] <= offset && offset < template.close[1]) {
      const range: Range = [template.open[0], template.close[1]];

      charsList.push(new Chars(source.slice(...range), range, template));
      templateIndex++;
      offset = range[1];
      continue;
    }

    charsList.push(new Chars(source.charAt(offset), [offset, offset + 1]));
    offset++;
  }

  return charsList;
}

/** The source as a list of single HTML characters and whole Twig blocks, read one at a time. */
export class SourceCode {
  private readonly charsList: readonly Chars[];
  private charsIndex = 0;
  private readonly positionAt: ReturnType<typeof createOffsetLocator>;

  public constructor(
    public readonly source: string,
    templateInfos: readonly TemplateInfo[]
  ) {
    this.charsList = splitIntoChars(source, templateInfos);
    this.positionAt = createOffsetLocator(source);
  }

  public getLocationOf(range: Range): SourceLocation {
    return {
      start: this.positionAt(range[0]),
      end: this.positionAt(range[1]),
    };
  }

  public current(): Chars | undefined {
    return this.charsList[this.charsIndex];
  }

  public next(): void {
    this.charsIndex++;
  }

  /** The offset of the last character read, which at the end of the input is the last one of the source. */
  public index(): number {
    const endOfCurrent = this.current()?.range[1] ?? this.source.length;

    return endOfCurrent - 1;
  }
}
