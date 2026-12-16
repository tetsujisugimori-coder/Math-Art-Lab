export const measureStart = () => typeof globalThis.mathArtProfile === 'function' ? performance.now() : null;

export function measureEnd(name, start) {
  if (start !== null) globalThis.mathArtProfile?.(name, performance.now() - start);
}
