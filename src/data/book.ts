import type { Route } from '../types';
import { UNITS } from './curriculum.ts';

/* ------------------------------------------------------------------ */
/*  WCA Phonics Workbook — front matter and closing pages               */
/* ------------------------------------------------------------------ */

export const BOOK = {
  title: 'Libro de pronunciación ekio',
  subtitle: 'Libro guiado de entrenamiento de voz para hispanohablantes',
  program: 'ekio',
  institution: 'ekio',
  tagline: 'Tu acento es identidad. Tu claridad es oportunidad.',
  website: 'wcahn.org',
  weeks: 12,
  model: 'General American',
};

export const WELCOME = {
  kicker: 'Bienvenido a ekio',
  title: 'Tu voz se puede entrenar',
  paragraphs: [
    'Este libro entrena la pronunciación del inglés con una idea simple: la claridad se puede practicar. No necesitas borrar tu acento. Tu acento es parte de tu identidad. Tu claridad es parte de tu oportunidad.',
    'Cada unidad sigue los mismos cinco pasos. Estos pasos conectan el libro, el LMS y el Voice Lab en una sola experiencia de aprendizaje.',
  ],
  idea: 'Cada página hace obvia la siguiente acción: leer, escuchar, repetir, grabar, comparar o reflexionar.',
  checklist: [
    'Completa una unidad por semana.',
    'Usa primero el libro; después las tareas del LMS y el Voice Lab.',
    'Usa un espejo en las actividades de posición de boca.',
    'Grábate aunque se sienta incómodo: las grabaciones son evidencia, no juicio.',
    'Haz primero las actividades Starter; completa las Core; usa Pro Voice si quieres más reto.',
    'Lleva tus preguntas y grabaciones al taller guiado.',
  ],
};

export interface MethodStep {
  id: 'hear' | 'see' | 'build' | 'connect' | 'prove';
  number: number;
  en: string;
  es: string;
  description: string;
}

export const METHOD: MethodStep[] = [
  { id: 'hear', number: 1, en: 'HEAR', es: 'Escucha', description: 'Escucha el sonido, el contraste o el ritmo.' },
  { id: 'see', number: 2, en: 'SEE', es: 'Observa', description: 'Observa la boca, el aire, la vibración o el acento.' },
  { id: 'build', number: 3, en: 'BUILD', es: 'Construye', description: 'Practica en palabras y frases controladas.' },
  { id: 'connect', number: 4, en: 'CONNECT', es: 'Conecta', description: 'Úsalo en oraciones y situaciones profesionales.' },
  { id: 'prove', number: 5, en: 'PROVE', es: 'Demuestra', description: 'Grábate y compara tu progreso.' },
];

export interface RouteInfo {
  id: Route;
  label: string;
  forWhom: string;
  meaning: string;
}

export const ROUTES: RouteInfo[] = [
  { id: 'starter', label: 'Starter', forWhom: 'A1–A2 o estudiantes que se sienten nerviosos al hablar.', meaning: 'Palabras simples, práctica lenta y más apoyo en español.' },
  { id: 'core', label: 'Core', forWhom: 'Todos los estudiantes.', meaning: 'Ruta obligatoria de ekio.' },
  { id: 'pro', label: 'Pro Voice', forWhom: 'B1–B2, estudiantes VA o aprendices motivados.', meaning: 'Oraciones profesionales, contexto de cliente/entrevista y velocidad natural.' },
];

export const ROUTE_BY_ID: Record<Route, RouteInfo> = Object.fromEntries(ROUTES.map((route) => [route.id, route])) as Record<Route, RouteInfo>;

export const WEEKLY_PLAN = [
  { component: 'Estudio del libro', time: '30–45 min/semana', purpose: 'Entender el concepto y completar la práctica escrita.' },
  { component: 'Práctica de audio', time: '20–30 min/semana', purpose: 'Entrenar el oído y la repetición.' },
  { component: 'Actividad LMS', time: '15–25 min/semana', purpose: 'Practicar y comprobar comprensión.' },
  { component: 'Grabación Voice Lab', time: '10–15 min/semana', purpose: 'Demostrar progreso con evidencia de voz.' },
];

export const CONSENT = {
  title: 'Aviso sobre tus grabaciones',
  text:
    'Tus grabaciones largas del Voice Lab se guardan solo en este dispositivo: ekio no las recibe de forma automática. Las tomas cortas de pronunciación se envían para transcribirlas y no se almacenan. Tú decides cuándo mostrar o compartir tus grabaciones con tu instructor, en clase o descargando el archivo desde el Voice Lab.',
  uses: [
    'Tu práctica y tu evidencia de progreso',
    'Retroalimentación de tu instructor cuando tú se las compartas',
    'Comparar tu voz de la Semana 1 con la de la Semana 12',
  ],
  forbidden: 'ekio no publicará tus grabaciones sin tu autorización por escrito.',
  speech:
    'Cuando grabas en el Laboratorio, el Karaoke o un ejercicio de pronunciación, el audio se envía a Vercel AI Gateway y se transcribe con ElevenLabs Scribe para compararlo con el modelo. Solo se usa para devolverte una puntuación y una pista de mejora; ekio no almacena ese audio en el servidor. No hay autoevaluación: la app te muestra lo que el sistema entendió.',
  minors: 'Si el estudiante es menor de 18 años, se requiere autorización de padre, madre o tutor legal.',
};

/* ------------------------------------------------------------------ */
/*  Diagnóstico inicial de voz (p.12) — baseline before Unit 1          */
/* ------------------------------------------------------------------ */

export const DIAGNOSTIC = {
  kicker: 'Antes de la Unidad 1',
  title: 'Diagnóstico inicial de voz',
  instructions:
    'Grábate antes de empezar la Unidad 1. No practiques demasiado: este es tu punto de partida, y lo vas a comparar en la Semana 6 y en la Semana 12.',
  wordTable: [
    { area: 'Sonidos generales', words: ['phone', 'make', 'school', 'teacher', 'student', 'about'] },
    { area: 'Boca / voz', words: ['voice', 'air', 'vibration', 'mirror', 'teeth', 'tongue'] },
    { area: 'Vocales cortas', words: ['sit', 'bed', 'cat', 'hot', 'cup', 'book'] },
  ],
  pairs: [
    ['sit', 'seat'],
    ['bed', 'bad'],
    ['cup', 'cap'],
    ['full', 'fool'],
  ] as [string, string][],
  reading: {
    heading: 'Lectura de oraciones · en inglés',
    sentences: [
      'Hello, my name is ________.',
      'I am a student at World Connect Academy.',
      'I want to improve my English pronunciation because I want to speak with more clarity and confidence.',
      'I will practice sounds, mouth position, air, vibration, vowels and professional speaking.',
      'This is my first recording.',
    ],
  },
  selfAssessment: {
    heading: 'Autoevaluación · 1 = aún no · 5 = con confianza',
    skills: [
      'Puedo escuchar el sonido objetivo.',
      'Puedo producir el sonido despacio.',
      'Puedo usarlo en palabras.',
      'Puedo usarlo en oraciones.',
      'Me siento con más confianza.',
    ],
  },
};

/** Every word the diagnostic reads aloud (for the audio build and the "listen" buttons). */
export const DIAGNOSTIC_WORDS: string[] = [
  ...DIAGNOSTIC.wordTable.flatMap((row) => row.words),
  ...DIAGNOSTIC.pairs.flat(),
];

export const DIAGNOSTIC_SENTENCES: string[] = DIAGNOSTIC.reading.sentences.map((sentence) =>
  sentence.replace('________', 'Ana'),
);

/* ------------------------------------------------------------------ */
/*  Voice Lab score dimensions (p.8) and the final project rubric       */
/* ------------------------------------------------------------------ */

export const VOICE_LAB_FLOW = ['Listen', 'Practice', 'Record', 'Submit'];
export const VOICE_LAB_SCORE = ['Clarity', 'Pronunciation', 'Rhythm'];

export const RUBRIC = [
  'Claridad de vocales',
  'Consonantes y finales',
  'Ritmo y acento',
  'Entonación y conexión',
  'Confianza comunicativa',
];

export const CHECKPOINT = {
  title: 'Checkpoint de mitad de curso',
  unitId: 'u06',
  text: 'Graba las mismas palabras y la misma lectura del diagnóstico inicial. Compara: ¿qué cambió en tu voz en seis semanas?',
};

/* ------------------------------------------------------------------ */
/*  Badges — one per unit (p.13)                                        */
/* ------------------------------------------------------------------ */

export interface BookBadge {
  id: string;
  unitId: string;
  name: string;
  week: number;
  requirement: string;
}

export const BADGES: BookBadge[] = UNITS.map((unit) => ({
  id: `badge-${unit.id}`,
  unitId: unit.id,
  name: unit.badge,
  week: unit.week,
  requirement: 'Se desbloquea con la misión Build (≥ 1 estrella) y tu entrega del Voice Lab.',
}));

/* ------------------------------------------------------------------ */
/*  Ruta de certificación (p.202)                                       */
/* ------------------------------------------------------------------ */

export interface CertificationRequirement {
  id: string;
  label: string;
  minimum: string;
}

export const CERTIFICATION: CertificationRequirement[] = [
  { id: 'diagnostic', label: 'Diagnóstico inicial', minimum: 'Guardado' },
  { id: 'workbook', label: 'Unidades completadas', minimum: 'Al menos 10 de 12 (con estrella en Build)' },
  { id: 'lms', label: 'Actividades LMS', minimum: 'Al menos 3 de 4 módulos' },
  { id: 'voicelab', label: 'Grabaciones Voice Lab semanales', minimum: 'Al menos 8 de 12' },
  { id: 'checkpoint', label: 'Checkpoint de mitad de curso', minimum: 'Guardado' },
  { id: 'final', label: 'Proyecto final de pronunciación', minimum: 'Guardado (lo revisa tu instructor)' },
  { id: 'instructor', label: 'Validación del instructor', minimum: 'En clase' },
];

export const CERTIFICATION_INTRO =
  'La elegibilidad para el certificado se basa en evidencia, no solo en asistencia. Tus grabaciones quedan en este dispositivo: muéstralas a tu instructor en clase o descárgalas desde el Voice Lab para compartirlas.';

export const CLOSING_NOTE = {
  title: 'Nota final',
  text: 'Tu acento es identidad. Tu claridad es oportunidad. Doce semanas de evidencia valen más que cualquier opinión sobre tu inglés.',
};
