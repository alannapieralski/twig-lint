import type { Chars } from './chars.js';

export class CharsBuffer {
  private charsBuffer: Chars[] = [];

  public concat(chars: Chars): void {
    const last = this.charsBuffer.at(-1);

    if (!last || last.template || chars.template) {
      this.charsBuffer.push(chars);
    } else {
      last.concat(chars);
    }
  }

  public concatBuffer(buffer: CharsBuffer): void {
    for (const chars of buffer.charsBuffer) {
      this.concat(chars);
    }
  }

  public hasTemplate(): boolean {
    return this.charsBuffer.some((chars) => chars.template);
  }

  public getParts(): readonly Chars[] {
    return this.charsBuffer;
  }

  public length(): number {
    return this.charsBuffer.reduce((length, chars) => length + chars.value.length, 0);
  }

  public clear(): void {
    this.charsBuffer = [];
  }

  public value(): string {
    return this.charsBuffer.map((chars) => chars.value).join('');
  }

  public first(): Chars | undefined {
    return this.charsBuffer[0];
  }

  public removeFirst(): void {
    this.charsBuffer.shift();
  }

  public replace(other: CharsBuffer): void {
    this.charsBuffer = [...other.charsBuffer];
  }
}
