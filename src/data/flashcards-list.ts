/**
 * "Vocabulario ilustrado" of the workbook: the six illustrated words that open
 * the practice page of every unit (exercises 1.1 … 12.1). Each word uses the
 * book's own illustration (`public/img/book/<word>.webp`) and a pre-rendered course clip.
 */
export const FLASHCARD_UNITS: Record<string, readonly string[]> = {
  u01: ['phone', 'cake', 'cat', 'book', 'house', 'car'],
  u02: ['van', 'fan', 'thumb', 'bird', 'cup', 'dog'],
  u03: ['ship', 'bed', 'cat', 'box', 'cup', 'book'],
  u04: ['sheep', 'shoe', 'cake', 'boat', 'key', 'moon'],
  u05: ['banana', 'camera', 'computer', 'umbrella', 'car', 'bird'],
  u06: ['house', 'mouse', 'boat', 'phone', 'cake', 'cat'],
  u07: ['cup', 'cat', 'dog', 'key', 'box', 'bed'],
  u08: ['fan', 'van', 'thumb', 'three', 'fish', 'coffee'],
  u09: ['ship', 'shoe', 'chair', 'cheese', 'watch', 'fish'],
  u10: ['banana', 'computer', 'camera', 'umbrella', 'coffee', 'phone'],
  u11: ['coffee', 'laptop', 'headphones', 'clock', 'bus', 'cup'],
  u12: ['microphone', 'headphones', 'laptop', 'watch', 'star', 'book'],
};

export const FLASHCARD_WORDS: string[] = [...new Set(Object.values(FLASHCARD_UNITS).flat())];
