// One shared numbering scheme for the picker, group cards and stored profile choices.
export const portraitCount = 68;

export function portraitSheet(index: number) {
  return index < 4 ? 0 : 1 + Math.floor((index - 4) / 16);
}

// A relative URL selects a tile in an existing image. Never accept a URL from a text input.
export function portraitUrl(index: number) {
  if (!Number.isInteger(index) || index < 0 || index >= portraitCount) throw new RangeError('Unknown portrait');
  return `/faces-${portraitSheet(index)}.webp#portrait-${index + 1}`;
}

export function portraitIndex(url?: string | null) {
  const match = url?.match(/^\/faces-[0-4]\.webp#portrait-([1-9]\d?)$/);
  if (!match) return null;
  const index = Number(match[1]) - 1;
  return index < portraitCount && portraitUrl(index) === url ? index : null;
}
