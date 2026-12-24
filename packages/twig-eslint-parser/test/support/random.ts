const LINEAR_CONGRUENTIAL_MULTIPLIER = 1664525;
const LINEAR_CONGRUENTIAL_INCREMENT = 1013904223;

export function createRandom(seed: number): () => number {
  let state = seed;

  return () => {
    state = (state * LINEAR_CONGRUENTIAL_MULTIPLIER + LINEAR_CONGRUENTIAL_INCREMENT) >>> 0;

    return state / 2 ** 32;
  };
}

export function pick<T>(items: readonly T[], random: () => number): T {
  return items[Math.floor(random() * items.length)] as T;
}
