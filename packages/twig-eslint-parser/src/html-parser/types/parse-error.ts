import type { OpenRawTextElement, OpenTag } from './open-node.js';
import type { Range } from './range.js';

export type CommentEnd = '-->' | ']]>' | '?>' | '>';

export type ParseError =
  | {
    code: 'eof-in-comment';
    end: CommentEnd;
    range: Range 
  }
  | {
    code: 'eof-in-tag';
    tagStart: number;
    range: Range 
  }
  | {
    code: OpenTagCharacterErrorCode;
    tagStart: number;
    range: Range 
  }
  | {
    code: 'duplicate-attribute';
    tagStart: number;
    range: Range;
    firstRange: Range 
  }
  | {
    code: 'x-invalid-end-tag';
    range: Range;
    name: string;
    openElement?: OpenTag | undefined;
    selfClosedElement?: OpenTag | undefined 
  }
  | {
    code: 'x-unclosed-element';
    range: Range;
    element: OpenTag | OpenRawTextElement 
  };

export type OpenTagCharacterErrorCode =
  | 'unexpected-character-in-attribute-name'
  | 'unexpected-character-in-unquoted-attribute-value'
  | 'unexpected-equals-sign-before-attribute-name';
