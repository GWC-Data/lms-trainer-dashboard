"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { Check, Lightbulb, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/Dialog';
import { Input } from '@/components/ui/Input';
import { DropdownSelect } from '@/components/ui/Select';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import type { Row } from './resources';
import {
  formatMarks,
  isChoiceQuestionType,
  isMultiSelectQuestionType,
  MAX_QUESTION_OPTIONS,
  MIN_QUESTION_OPTIONS,
  normalizeQuestionOptions,
  optionLetter,
  QUESTION_TYPE_OPTIONS,
  readExpectedAnswer,
  readExplanation,
  readQuestionText,
  type QuestionOptionItem,
} from './questionUtils';
import styles from './AssessmentQuestions.module.css';

export interface QuestionSavePayload {
  questionText: string;
  type: string;
  marks: number;
  sequence: number;
  options?: Array<{ optionText: string; isCorrect: boolean }>;
  expectedAnswer?: string;
  explanation?: string;
}

interface QuestionEditorDialogProps {
  open: boolean;
  mode: 'create' | 'edit';
  question: Row | null;
  assessmentTitle?: string;
  nextSequence: number;
  saving: boolean;
  serverError: string;
  onClose: () => void;
  onSave: (payload: QuestionSavePayload) => Promise<void>;
}

interface AutoResizeTextareaProps
  extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  value: string;
}

function AutoResizeTextarea({ value, className, style, ...props }: AutoResizeTextareaProps) {
  const ref = useRef<HTMLTextAreaElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);

  useEffect(() => {
    const handleResize = () => {
      const el = ref.current;
      if (!el) return;
      el.style.height = 'auto';
      el.style.height = `${el.scrollHeight}px`;
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  return (
    <textarea
      ref={ref}
      value={value}
      className={className}
      style={{ overflow: 'hidden', resize: 'none', ...style }}
      {...props}
    />
  );
}

let optionKeyCounter = 0;
const nextOptionKey = () => {
  optionKeyCounter += 1;
  return `aq-opt-${optionKeyCounter}`;
};

const createBlankOptions = (count: number): QuestionOptionItem[] =>
  Array.from({ length: count }, () => ({
    localKey: nextOptionKey(),
    optionText: '',
    isCorrect: false,
  }));

const createTrueFalseOptions = (): QuestionOptionItem[] => [
  { localKey: nextOptionKey(), optionText: 'True', isCorrect: false },
  { localKey: nextOptionKey(), optionText: 'False', isCorrect: false },
];

export function QuestionEditorDialog({
  open,
  mode,
  question,
  assessmentTitle,
  nextSequence,
  saving,
  serverError,
  onClose,
  onSave,
}: QuestionEditorDialogProps) {
  const formId = useId();
  const radioGroupName = useId();
  const alertRef = useRef<HTMLDivElement>(null);

  const [type, setType] = useState<string>('MCQ');
  const [marks, setMarks] = useState<string>('1');
  const [sequence, setSequence] = useState<string>('1');
  const [questionText, setQuestionText] = useState<string>('');
  const [options, setOptions] = useState<QuestionOptionItem[]>(() => createBlankOptions(4));
  const [expectedAnswer, setExpectedAnswer] = useState<string>('');
  const [explanation, setExplanation] = useState<string>('');
  const [newlyAddedKeys, setNewlyAddedKeys] = useState<Set<string>>(() => new Set());
  const [validationError, setValidationError] = useState<string>('');

  // Hydrate editor state only when dialog opens or target question changes.
  useEffect(() => {
    if (!open) return;
    setValidationError('');
    setNewlyAddedKeys(new Set());

    if (mode === 'edit' && question) {
      const hydratedType = String(question.type ?? 'MCQ').toUpperCase();
      setType(hydratedType);
      setMarks(question.marks != null && question.marks !== '' ? formatMarks(question.marks) : '1');
      setSequence(
        question.sequence != null && question.sequence !== '' ? String(question.sequence) : '1'
      );
      setQuestionText(readQuestionText(question));
      setExpectedAnswer(readExpectedAnswer(question));
      setExplanation(readExplanation(question));

      const hydratedOptions = normalizeQuestionOptions(question.options, `edit-${String(question.id ?? 'q')}`);
      if (isChoiceQuestionType(hydratedType)) {
        if (hydratedOptions.length >= MIN_QUESTION_OPTIONS) {
          setOptions(hydratedOptions);
        } else if (hydratedOptions.length > 0) {
          setOptions([
            ...hydratedOptions,
            ...createBlankOptions(MIN_QUESTION_OPTIONS - hydratedOptions.length),
          ]);
        } else if (hydratedType === 'TRUE_FALSE') {
          setOptions(createTrueFalseOptions());
        } else {
          setOptions(createBlankOptions(4));
        }
      } else {
        setOptions(hydratedOptions);
      }
      return;
    }

    setType('MCQ');
    setMarks('1');
    setSequence(String(Math.max(1, nextSequence)));
    setQuestionText('');
    setExpectedAnswer('');
    setExplanation('');
    setOptions(createBlankOptions(4));
  }, [open, mode, question, nextSequence]);

  const isChoice = isChoiceQuestionType(type);
  const isMultiSelect = isMultiSelectQuestionType(type);
  const showExpectedAnswer = !isChoice || expectedAnswer.trim().length > 0;
  const activeError = validationError || serverError;

  const handleTypeChange = (nextType: string) => {
    setValidationError('');
    setType(nextType);

    if (!isChoiceQuestionType(nextType)) {
      return;
    }

    setOptions((prev) => {
      if (prev.length === 0) {
        return nextType === 'TRUE_FALSE' ? createTrueFalseOptions() : createBlankOptions(4);
      }

      const allBlank = prev.every((opt) => opt.optionText.trim() === '' && !opt.isCorrect);
      if (nextType === 'TRUE_FALSE' && allBlank) {
        return createTrueFalseOptions();
      }

      // Single-correct types allow at most one checked option.
      if (!isMultiSelectQuestionType(nextType)) {
        let foundCorrect = false;
        return prev.map((opt) => {
          if (opt.isCorrect && !foundCorrect) {
            foundCorrect = true;
            return opt;
          }
          return opt.isCorrect ? { ...opt, isCorrect: false } : opt;
        });
      }

      return prev;
    });
  };

  const handleOptionTextChange = (localKey: string, nextText: string) => {
    setValidationError('');
    setOptions((prev) =>
      prev.map((opt) => (opt.localKey === localKey ? { ...opt, optionText: nextText } : opt))
    );
  };

  const handleSelectCorrect = (localKey: string) => {
    setValidationError('');
    setOptions((prev) =>
      prev.map((opt) => {
        if (isMultiSelect) {
          return opt.localKey === localKey ? { ...opt, isCorrect: !opt.isCorrect } : opt;
        }
        return { ...opt, isCorrect: opt.localKey === localKey };
      })
    );
  };

  const handleAddOption = () => {
    setValidationError('');
    if (options.length >= MAX_QUESTION_OPTIONS) return;
    const key = nextOptionKey();
    setNewlyAddedKeys((prev) => {
      const next = new Set(prev);
      next.add(key);
      return next;
    });
    setOptions((prev) => [
      ...prev,
      { localKey: key, optionText: '', isCorrect: false },
    ]);
  };

  const handleRemoveOption = (localKey: string) => {
    setValidationError('');
    if (options.length <= MIN_QUESTION_OPTIONS) return;
    setOptions((prev) => prev.filter((opt) => opt.localKey !== localKey));
  };

  const scrollToAlert = () => {
    requestAnimationFrame(() => {
      alertRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  };

  const validate = (): QuestionSavePayload | null => {
    const trimmedQuestion = questionText.trim();
    if (!trimmedQuestion) {
      setValidationError('Question text is required.');
      return null;
    }
    if (trimmedQuestion.length > 4000) {
      setValidationError('Question text must be 4,000 characters or fewer.');
      return null;
    }

    const parsedMarks = Number(marks);
    if (!marks.trim() || !Number.isFinite(parsedMarks) || parsedMarks < 0.25 || parsedMarks > 1000) {
      setValidationError('Marks must be a number between 0.25 and 1000.');
      return null;
    }

    const parsedSequence = Number(sequence);
    if (
      !sequence.trim() ||
      !Number.isInteger(parsedSequence) ||
      parsedSequence < 1 ||
      parsedSequence > 999
    ) {
      setValidationError('Sequence must be a whole number between 1 and 999.');
      return null;
    }

    const payload: QuestionSavePayload = {
      questionText: trimmedQuestion,
      type,
      marks: parsedMarks,
      sequence: parsedSequence,
    };

    if (isChoice) {
      if (options.length < MIN_QUESTION_OPTIONS) {
        setValidationError(`Add at least ${MIN_QUESTION_OPTIONS} answer options.`);
        return null;
      }
      if (options.length > MAX_QUESTION_OPTIONS) {
        setValidationError(`At most ${MAX_QUESTION_OPTIONS} answer options are allowed.`);
        return null;
      }

      const cleanOptions: Array<{ optionText: string; isCorrect: boolean }> = [];
      for (let i = 0; i < options.length; i += 1) {
        const text = options[i].optionText.trim();
        const letter = optionLetter(i);
        if (!text) {
          setValidationError(`Option ${letter} cannot be empty. Enter text or remove the row.`);
          return null;
        }
        if (text.length > 1000) {
          setValidationError(`Option ${letter} must be 1,000 characters or fewer.`);
          return null;
        }
        cleanOptions.push({ optionText: text, isCorrect: Boolean(options[i].isCorrect) });
      }

      const correctCount = cleanOptions.filter((opt) => opt.isCorrect).length;
      if (correctCount === 0) {
        setValidationError(
          isMultiSelect
            ? 'Select at least one correct answer.'
            : 'Select the correct answer.'
        );
        return null;
      }
      if (!isMultiSelect && correctCount > 1) {
        setValidationError('Single-choice questions can only have one correct answer.');
        return null;
      }

      payload.options = cleanOptions;
    }

    const trimmedExpected = expectedAnswer.trim();
    if (trimmedExpected.length > 1000) {
      setValidationError('Expected answer must be 1,000 characters or fewer.');
      return null;
    }
    if (trimmedExpected) {
      payload.expectedAnswer = trimmedExpected;
    }

    const trimmedExplanation = explanation.trim();
    if (trimmedExplanation.length > 2000) {
      setValidationError('Explanation must be 2,000 characters or fewer.');
      return null;
    }
    if (trimmedExplanation) {
      payload.explanation = trimmedExplanation;
    }

    return payload;
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const payload = validate();
    if (!payload) {
      scrollToAlert();
      return;
    }
    await onSave(payload);
  };

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next && !saving) onClose(); }}>
      <DialogContent
        className={`${styles.dialogEnter} flex max-h-[90dvh] w-[calc(100%-1.5rem)] max-w-[800px] flex-col overflow-hidden rounded-[8px] p-0 sm:w-[calc(100%-2rem)]`}
      >
        <DialogHeader className="shrink-0 border-b border-[#E5E7EB] bg-white px-5 py-4 pr-12">
          <DialogTitle className="text-[18px] font-semibold leading-[24px] text-[#102747]">
            {mode === 'edit' ? 'Edit question' : 'Add question'}
          </DialogTitle>
          <DialogDescription className="mt-0.5 truncate text-[12px] font-normal text-[#64748B]">
            {assessmentTitle?.trim() || 'Configure question details, scoring, and answer key'}
          </DialogDescription>
        </DialogHeader>

        <form id={formId} onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <DialogBody className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-5">
            {activeError && (
              <div
                ref={alertRef}
                role="alert"
                className="rounded-[6px] border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] text-red-700 form-reveal"
              >
                {activeError}
              </div>
            )}

            <fieldset disabled={saving} className="space-y-4">
              {/* Row 1: Type, Marks, Sequence in 3 balanced columns */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <label
                    htmlFor={`${formId}-type`}
                    className="block text-[13px] font-medium text-[#102747]"
                  >
                    Question type
                  </label>
                  <DropdownSelect
                    id={`${formId}-type`}
                    aria-label="Question type"
                    value={type}
                    onValueChange={handleTypeChange}
                    className="h-9 max-sm:min-h-11 rounded-[6px] text-[14px]"
                    options={QUESTION_TYPE_OPTIONS.map((item) => ({
                      value: item.value,
                      label: item.label,
                    }))}
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor={`${formId}-marks`}
                    className="block text-[13px] font-medium text-[#102747]"
                  >
                    Marks <span className="text-red-500">*</span>
                  </label>
                  <Input
                    id={`${formId}-marks`}
                    type="number"
                    step="any"
                    min="0.25"
                    max="1000"
                    required
                    value={marks}
                    onChange={(e) => {
                      setValidationError('');
                      setMarks(e.target.value);
                    }}
                    placeholder="1"
                    className="h-9 max-sm:min-h-11 rounded-[6px] text-[14px] tabular-nums"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor={`${formId}-sequence`}
                    className="block text-[13px] font-medium text-[#102747]"
                  >
                    Sequence <span className="text-red-500">*</span>
                  </label>
                  <Input
                    id={`${formId}-sequence`}
                    type="number"
                    step="1"
                    min="1"
                    max="999"
                    required
                    value={sequence}
                    onChange={(e) => {
                      setValidationError('');
                      setSequence(e.target.value);
                    }}
                    placeholder="1"
                    className="h-9 max-sm:min-h-11 rounded-[6px] text-[14px] tabular-nums"
                  />
                </div>
              </div>

              {/* Row 2: Full-width auto-resizing Question textarea */}
              <div className="space-y-1.5">
                <label
                  htmlFor={`${formId}-question`}
                  className="block text-[13px] font-medium text-[#102747]"
                >
                  Question <span className="text-red-500">*</span>
                </label>
                <AutoResizeTextarea
                  id={`${formId}-question`}
                  rows={3}
                  required
                  maxLength={4000}
                  value={questionText}
                  onChange={(e) => {
                    setValidationError('');
                    setQuestionText(e.target.value);
                  }}
                  placeholder="Enter the question prompt clearly..."
                  className="min-h-[84px] w-full rounded-[6px] border border-[#E5E7EB] bg-white px-3 py-2.5 text-[14px] font-medium leading-[21px] text-[#102747] placeholder:font-normal placeholder:text-[#64748B] focus-visible:border-[#DE896A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]/15 transition-colors max-sm:text-base"
                />
              </div>

              {/* Section 3: Interactive Answer Option Editor (choice types) */}
              {isChoice && (
                <section
                  className="space-y-3 rounded-[8px] border border-[#E5E7EB] bg-[#F8FAFC] p-4"
                  aria-label="Answer options"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-[16px] font-semibold leading-[22px] text-[#102747]">
                        Answer options
                      </h3>
                      <p className="mt-0.5 text-[12px] text-[#64748B]">
                        {isMultiSelect
                          ? 'Check every option that counts as a correct answer.'
                          : 'Select the radio button next to the single correct answer.'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <span className="text-[12px] font-medium text-[#64748B] tabular-nums">
                        {options.length}/{MAX_QUESTION_OPTIONS} options
                      </span>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={handleAddOption}
                        disabled={options.length >= MAX_QUESTION_OPTIONS}
                        className="h-9 max-sm:min-h-11 gap-1.5 rounded-[6px] bg-white px-3 text-[13px] font-medium"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Add option</span>
                      </Button>
                    </div>
                  </div>

                  <div className="space-y-2">
                    {options.map((option, index) => {
                      const letter = optionLetter(index);
                      const canRemove = options.length > MIN_QUESTION_OPTIONS;
                      const isNew = newlyAddedKeys.has(option.localKey);

                      return (
                        <div
                          key={option.localKey}
                          className={`flex items-start gap-2.5 rounded-[6px] border p-2.5 transition-colors duration-150 motion-reduce:transition-none ${
                            isNew ? styles.optionEnter : ''
                          } ${
                            option.isCorrect
                              ? 'border-emerald-300 bg-emerald-50/80'
                              : 'border-[#E5E7EB] bg-white'
                          }`}
                        >
                          {/* Radio (single correct) or Checkbox (multi-select) */}
                          <label className="flex h-9 max-sm:min-h-11 cursor-pointer items-center gap-2 pl-1 select-none">
                            <input
                              type={isMultiSelect ? 'checkbox' : 'radio'}
                              name={isMultiSelect ? undefined : radioGroupName}
                              checked={option.isCorrect}
                              onChange={() => handleSelectCorrect(option.localKey)}
                              aria-label={`Mark option ${letter} as correct`}
                              className="sr-only"
                            />
                            <span
                              aria-hidden="true"
                              className={`flex h-[18px] w-[18px] shrink-0 items-center justify-center border transition-colors duration-150 motion-reduce:transition-none ${
                                isMultiSelect ? 'rounded-[4px]' : 'rounded-full'
                              } ${
                                option.isCorrect
                                  ? 'border-emerald-600 bg-emerald-600 text-white'
                                  : 'border-[#CBD5E1] bg-white hover:border-[#DE896A]'
                              }`}
                            >
                              {option.isCorrect &&
                                (isMultiSelect ? (
                                  <Check className="h-3 w-3 stroke-[2.5]" />
                                ) : (
                                  <span className="h-2 w-2 rounded-full bg-white" />
                                ))}
                            </span>
                            <span
                              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-[6px] border text-[12px] font-semibold tabular-nums transition-colors duration-150 motion-reduce:transition-none ${
                                option.isCorrect
                                  ? 'border-emerald-300 bg-emerald-600 text-white'
                                  : 'border-[#E5E7EB] bg-[#F8FAFC] text-[#475569]'
                              }`}
                            >
                              {letter}
                            </span>
                          </label>

                          {/* Auto-resizing option text input */}
                          <div className="min-w-0 flex-1">
                            <AutoResizeTextarea
                              rows={1}
                              maxLength={1000}
                              aria-label={`Option ${letter} text`}
                              value={option.optionText}
                              onChange={(e) => handleOptionTextChange(option.localKey, e.target.value)}
                              placeholder={`Option ${letter}`}
                              className="min-h-[36px] max-sm:min-h-[44px] w-full rounded-[6px] border border-transparent bg-transparent px-2 py-1.5 text-[14px] font-normal leading-[20px] text-[#102747] placeholder:text-[#64748B] focus-visible:border-[#DE896A] focus-visible:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]/15 transition-colors max-sm:text-base"
                            />
                          </div>

                          {option.isCorrect && (
                            <span className="form-reveal inline-flex h-9 shrink-0 items-center gap-1 text-[12px] font-medium text-emerald-700 max-sm:h-11">
                              <Check className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" />
                              <span className="max-sm:sr-only">Correct</span>
                            </span>
                          )}

                          {/* Remove option action */}
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <button
                                type="button"
                                aria-label={`Remove option ${letter}`}
                                onClick={() => handleRemoveOption(option.localKey)}
                                disabled={!canRemove}
                                className="inline-flex h-9 w-9 max-sm:h-11 max-sm:w-11 shrink-0 cursor-pointer items-center justify-center rounded-[6px] text-[#64748B] transition-colors duration-150 hover:bg-red-50 hover:text-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A] disabled:cursor-not-allowed disabled:opacity-35 motion-reduce:transition-none"
                              >
                                <Trash2 className="h-4 w-4" aria-hidden="true" />
                              </button>
                            </TooltipTrigger>
                            <TooltipContent side="top">
                              {canRemove
                                ? `Remove option ${letter}`
                                : `At least ${MIN_QUESTION_OPTIONS} options are required`}
                            </TooltipContent>
                          </Tooltip>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* Section 4: Expected Answer (for non-choice types or preserved existing value) */}
              {showExpectedAnswer && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor={`${formId}-expected`}
                      className="block text-[13px] font-medium text-[#102747]"
                    >
                      Expected answer
                    </label>
                    <span className="text-[12px] text-[#64748B]">
                      {type === 'SHORT_ANSWER'
                        ? 'Optional · reference / auto-match key'
                        : 'Optional · grading reference'}
                    </span>
                  </div>
                  <AutoResizeTextarea
                    id={`${formId}-expected`}
                    rows={2}
                    maxLength={1000}
                    value={expectedAnswer}
                    onChange={(e) => {
                      setValidationError('');
                      setExpectedAnswer(e.target.value);
                    }}
                    placeholder={
                      type === 'SHORT_ANSWER'
                        ? 'Enter the expected short answer...'
                        : 'Optional model answer or key grading points...'
                    }
                    className="min-h-[64px] w-full rounded-[6px] border border-[#E5E7EB] bg-white px-3 py-2 text-[14px] font-normal leading-[20px] text-[#102747] placeholder:text-[#64748B] focus-visible:border-[#DE896A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]/15 transition-colors max-sm:text-base"
                  />
                </div>
              )}

              {/* Section 5: Explanation */}
              <div className="space-y-1.5 rounded-[8px] border border-[#E5E7EB] bg-[#F8FAFC] p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor={`${formId}-explanation`}
                    className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#102747]"
                  >
                    <Lightbulb className="h-3.5 w-3.5 text-[#DE896A]" aria-hidden="true" />
                    <span>Explanation</span>
                  </label>
                  <span className="text-[12px] text-[#64748B]">Optional</span>
                </div>
                <AutoResizeTextarea
                  id={`${formId}-explanation`}
                  rows={2}
                  maxLength={2000}
                  value={explanation}
                  onChange={(e) => {
                    setValidationError('');
                    setExplanation(e.target.value);
                  }}
                  placeholder="Add an explanation shown during review..."
                  className="min-h-[68px] w-full rounded-[6px] border border-[#E5E7EB] bg-white px-3 py-2 text-[14px] font-normal leading-[20px] text-[#102747] placeholder:text-[#64748B] focus-visible:border-[#DE896A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A]/15 transition-colors max-sm:text-base"
                />
              </div>
            </fieldset>
          </DialogBody>

          <DialogFooter className="shrink-0 border-t border-[#E5E7EB] bg-white px-5 py-3.5">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={saving}
              className="h-9 max-sm:min-h-11 px-4 text-[13px] font-medium"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              isLoading={saving}
              disabled={saving}
              className="h-9 max-sm:min-h-11 px-4 text-[13px] font-medium"
            >
              {saving ? 'Saving…' : mode === 'edit' ? 'Save changes' : 'Add question'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
