import type Lenis from 'lenis';

let instance: Lenis | null = null;

export const getLenis = (): Lenis | null => instance;
export const setLenis = (lenis: Lenis | null): void => {
  instance = lenis;
};
