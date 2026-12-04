
export const ParserRuntimeMode = {
  Auto: 'auto',
  Packrat: 'packrat',
  BottomUp: 'bottom-up',
} as const;

export type ParserRuntimeMode = (typeof ParserRuntimeMode)[keyof typeof ParserRuntimeMode];
