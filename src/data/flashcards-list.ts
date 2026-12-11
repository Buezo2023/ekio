/**
 * Vocabulario visual de Ekio. Dos listas conviven:
 *
 * - `FLASHCARD_UNITS`: las seis palabras ilustradas con las que abre la página de
 *   práctica de cada unidad del libro (ejercicios 1.1 … 12.1). Home las usa como
 *   "palabras de la unidad".
 * - `FLASHCARD_CATEGORIES`: el banco del juego "What is this?", agrupado por tema para
 *   poder jugar una sola categoría (animals, food…) o todo mezclado.
 *
 * Este archivo no importa nada a propósito: `scripts/generate-audio.mjs` lo carga con
 * strip-types para saber qué palabras necesitan audio.
 * Las fotos viven en `public/img/vocab/<word>.webp` (4:3, 800×600).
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

export interface FlashcardCategoryDef {
  id: string;
  /** Nombre en inglés: es el que ve el estudiante en grande. */
  en: string;
  /** Apoyo en español, en pequeño. */
  es: string;
  /** Palabra cuya foto sirve de portada del mosaico. */
  cover: string;
  words: readonly string[];
}

export const FLASHCARD_CATEGORIES: readonly FlashcardCategoryDef[] = [
  {
    id: 'animals',
    en: 'Animals',
    es: 'Animales',
    cover: 'elephant',
    words: ['cat', 'dog', 'bird', 'fish', 'sheep', 'mouse', 'horse', 'cow', 'rabbit', 'elephant'],
  },
  {
    id: 'food',
    en: 'Food & drink',
    es: 'Comida y bebida',
    cover: 'pizza',
    words: ['banana', 'cake', 'cheese', 'coffee', 'apple', 'bread', 'egg', 'pizza'],
  },
  {
    id: 'home',
    en: 'Home',
    es: 'En casa',
    cover: 'lamp',
    words: ['bed', 'chair', 'house', 'key', 'clock', 'cup', 'fan', 'box', 'table', 'door', 'lamp'],
  },
  {
    id: 'clothes',
    en: 'Clothes',
    es: 'Ropa y accesorios',
    cover: 'jacket',
    words: ['shoe', 'umbrella', 'watch', 'hat', 'shirt', 'jacket', 'glasses'],
  },
  {
    id: 'transport',
    en: 'Transport',
    es: 'Transporte',
    cover: 'train',
    words: ['car', 'bus', 'boat', 'ship', 'van', 'bike', 'plane', 'train', 'truck'],
  },
  {
    id: 'nature',
    en: 'Nature',
    es: 'Naturaleza',
    cover: 'mountain',
    words: ['moon', 'star', 'sun', 'tree', 'flower', 'mountain'],
  },
  {
    id: 'tech',
    en: 'Tech & office',
    es: 'Tecnología y oficina',
    cover: 'headphones',
    words: [
      'phone',
      'laptop',
      'computer',
      'headphones',
      'microphone',
      'camera',
      'book',
      'keyboard',
      'printer',
      'notebook',
    ],
  },
  {
    id: 'body',
    en: 'Body',
    es: 'El cuerpo',
    cover: 'hand',
    words: ['thumb', 'hand', 'foot', 'eye', 'nose', 'ear'],
  },
  // Una sola palabra: solo aparece dentro de "Mixto" (el selector oculta categorías con menos de 6).
  { id: 'numbers', en: 'Numbers', es: 'Números', cover: 'three', words: ['three'] },
];

/** Todas las palabras con foto (unidades primero, para conservar su orden). */
export const FLASHCARD_WORDS: string[] = [
  ...new Set([
    ...Object.values(FLASHCARD_UNITS).flat(),
    ...FLASHCARD_CATEGORIES.flatMap((category) => category.words),
  ]),
];
