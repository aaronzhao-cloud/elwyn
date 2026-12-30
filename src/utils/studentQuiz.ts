export const STUDENT_QUIZ_URL = 'https://elwyn.app/tests/';

export const STUDENT_ANSWER_CODE = {
  focuser: 'f',
  connector: 'c',
  maker: 'm',
  planner: 'p',
} as const;

export type StudentTypeKey = keyof typeof STUDENT_ANSWER_CODE;

export const STUDENT_CODE_ANSWER: Record<string, StudentTypeKey> = {
  f: 'focuser',
  c: 'connector',
  m: 'maker',
  p: 'planner',
};

/** Encodes 12 answer keys as a short URL-safe token, e.g. "p.f.p...". Unknown keys become empty slots and fail decode. */
export function encodeStudentAnswers(answers: string[]): string {
  return answers.map((key) => STUDENT_ANSWER_CODE[key as StudentTypeKey] ?? '').join('.');
}

/** Decodes the ?a= deep link. Returns null for wrong length or any unknown token, so the caller can fall back to Q1. */
export function decodeStudentAnswers(raw: string | null | undefined, total = 12): StudentTypeKey[] | null {
  if (!raw) return null;
  const tokens = raw.split('.');
  if (tokens.length !== total) return null;
  const decoded: StudentTypeKey[] = [];
  for (const token of tokens) {
    const key = STUDENT_CODE_ANSWER[token] ?? (token in STUDENT_ANSWER_CODE ? (token as StudentTypeKey) : null);
    if (!key) return null;
    decoded.push(key);
  }
  return decoded;
}

export function buildStudentShareUrl(answers: string[]): string {
  const encoded = encodeStudentAnswers(answers);
  return encoded ? `${STUDENT_QUIZ_URL}?a=${encoded}` : STUDENT_QUIZ_URL;
}

export function buildStudentResultFilename(topKey: string): string {
  const safe = topKey in STUDENT_ANSWER_CODE ? topKey : 'result';
  return `elwyn-student-personality-${safe}.png`;
}
