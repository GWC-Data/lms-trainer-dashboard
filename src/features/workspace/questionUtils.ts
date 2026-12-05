import { labelFor, type Row } from './resources';

export const QUESTION_TYPE_OPTIONS = [
  { value: 'MCQ', label: 'MCQ' },
  { value: 'MULTI_SELECT', label: 'Multi-select' },
  { value: 'TRUE_FALSE', label: 'True / False' },
  { value: 'SHORT_ANSWER', label: 'Short answer' },
  { value: 'ESSAY', label: 'Essay' },
] as const;

export type QuestionType = (typeof QUESTION_TYPE_OPTIONS)[number]['value'];

export const CHOICE_QUESTION_TYPES = new Set<string>(['MCQ', 'MULTI_SELECT', 'TRUE_FALSE']);

export const MIN_QUESTION_OPTIONS = 2;
export const MAX_QUESTION_OPTIONS = 10;

export interface QuestionOptionItem {
  localKey: string;
  id?: string;
  sequence?: number;
  optionText: string;
  isCorrect: boolean;
}

const QUESTION_TYPE_LABELS: Record<string, string> = {
  MCQ: 'MCQ',
  MULTI_SELECT: 'Multi-select',
  TRUE_FALSE: 'True / False',
  SHORT_ANSWER: 'Short answer',
  ESSAY: 'Essay',
};

export function isChoiceQuestionType(type: string): boolean {
  return CHOICE_QUESTION_TYPES.has(type.toUpperCase());
}

export function isMultiSelectQuestionType(type: string): boolean {
  return type.toUpperCase() === 'MULTI_SELECT';
}

export function formatQuestionType(type: unknown): string {
  if (type == null || type === '') return '—';
  const normalized = String(type).toUpperCase();
  return QUESTION_TYPE_LABELS[normalized] ?? labelFor(normalized.toLowerCase());
}

/**
 * Display whole-number marks cleanly (e.g. 1.00 -> 1) while preserving
 * fractional precision (e.g. 1.50 -> 1.5, 0.25 -> 0.25).
 */
export function formatMarks(value: unknown): string {
  if (value == null || value === '') return '—';
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return String(value);
  return String(Number(parsed.toFixed(2)));
}

export function optionLetter(index: number): string {
  if (index >= 0 && index < 26) {
    return String.fromCharCode(65 + index);
  }
  return String(index + 1);
}

export function normalizeQuestionOptions(raw: unknown, prefix = 'opt'): QuestionOptionItem[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((item, index) => {
    const obj = (typeof item === 'object' && item !== null ? item : {}) as Row;
    const id = typeof obj.id === 'string' && obj.id ? obj.id : undefined;
    const optionText =
      typeof obj.optionText === 'string'
        ? obj.optionText
        : typeof obj.option_text === 'string'
          ? obj.option_text
          : typeof item === 'string'
            ? item
            : '';
    const isCorrect = obj.isCorrect === true || obj.is_correct === true;
    const sequence = typeof obj.sequence === 'number' ? obj.sequence : index + 1;

    return {
      localKey: id ?? `${prefix}-${index}`,
      id,
      sequence,
      optionText,
      isCorrect,
    };
  });
}

export function readQuestionText(row: Row): string {
  if (typeof row.questionText === 'string') return row.questionText;
  if (typeof row.question_text === 'string') return row.question_text;
  return '';
}

export function readExpectedAnswer(row: Row): string {
  if (typeof row.expectedAnswer === 'string') return row.expectedAnswer;
  if (typeof row.expected_answer === 'string') return row.expected_answer;
  return '';
}

export function readExplanation(row: Row): string {
  if (typeof row.explanation === 'string') return row.explanation;
  return '';
}
