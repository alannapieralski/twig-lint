import type { Position } from './position.js';

export interface SourceLocation {
  start: Position;
  end: Position;
}
