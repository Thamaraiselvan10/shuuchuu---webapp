// WEB-ONLY. Contexts provided by StackView. Kept apart so hooks can read them without importing the component.
import { createContext, useContext } from 'react';

/** The whole stack: { depth, skipNext() }. depth = frames on the current tab stack (1 = a root, no back). */
export const StackCtx = createContext({ depth: 1, skipNext: () => {} });
/** One frame: { id, isTop }. */
export const FrameCtx = createContext({ id: null, isTop: true });

export const useStack = () => useContext(StackCtx);
export const useFrame = () => useContext(FrameCtx);
