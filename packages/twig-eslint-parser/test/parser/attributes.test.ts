import { describe, expect, it } from 'vitest';
import { omitInterpolatedAttributes } from '../../src/attributes.js';

const DEPTH = 50_000;

function nestElements(depth: number) {
  let element: Record<string, unknown> = {
    type: 'Tag',
    children: [] 
  };

  for (let start = depth - 1; start >= 0; start -= 1) {
    element = {
      type: 'Tag',
      attributes: [
        {
          type: 'Attribute',
          range: [start, start + 1],
          key: {
            value: 'class' 
          },
          value: {
            parts: [
              {
                type: 'Template' 
              },
            ] 
          } 
        },
      ],
      children: [element] 
    };
  }

  return element;
}

describe('omitInterpolatedAttributes', () => {
  it('reads elements nested deeper than the call stack, in source order', () => {
    const omitted = omitInterpolatedAttributes(nestElements(DEPTH), new Set(['class']));

    expect(omitted.map(({ range }) => range[0])).toEqual(Array.from({
      length: DEPTH 
    }, (_, index) => index));
  });
});
