import type { NodeTypes } from '../constants/index.js';
import type { SourceLocation } from './source-location.js';
import type { Range } from './range.js';

export interface BaseNode {
  type: NodeTypes;
  range: Range;
  loc: SourceLocation;
}
