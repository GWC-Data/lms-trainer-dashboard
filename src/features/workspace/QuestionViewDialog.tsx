"use client";

import { Check, CheckCircle2, Lightbulb, Pencil } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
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
import type { Row } from './resources';
import {
  formatMarks,
  formatQuestionType,
  isChoiceQuestionType,
  normalizeQuestionOptions,
  optionLetter,
  readExpectedAnswer,
  readExplanation,
  readQuestionText,
} from './questionUtils';
import styles from './AssessmentQuestions.module.css';

interface QuestionViewDialogProps {
  open: boolean;
  question: Row | null;
  assessmentTitle?: string;
  canUpdate: boolean;
  assessmentNoun?: string;
  onClose: () => void;
  onEdit: (question: Row) => void;
}

export function QuestionViewDialog({
  open,
  question,
  assessmentTitle,
  canUpdate,
  assessmentNoun = 'Assessment',
  onClose,
  onEdit,
}: QuestionViewDialogProps) {
  if (!question) return null;

  const type = String(question.type ?? 'MCQ').toUpperCase();
  const sequence = question.sequence != null && question.sequence !== '' ? String(question.sequence) : '—';
  const marksDisplay = formatMarks(question.marks);
  const marksNumeric = Number(question.marks);
  const marksLabel = marksNumeric === 1 ? '1 mark' : `${marksDisplay} marks`;
  const questionText = readQuestionText(question);
  const options = normalizeQuestionOptions(question.options);
  const expectedAnswer = readExpectedAnswer(question).trim();
  const explanation = readExplanation(question).trim();
  const isChoice = isChoiceQuestionType(type);

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) onClose(); }}>
      <DialogContent
        className={`${styles.dialogEnter} flex max-h-[90dvh] w-[calc(100%-1.5rem)] max-w-[780px] flex-col overflow-hidden rounded-[10px] p-0 sm:w-[calc(100%-2rem)]`}
      >
        <DialogHeader className="shrink-0 border-b border-[#E5E7EB] bg-white px-5 py-4 pr-12">
          <DialogTitle className="text-[18px] font-semibold leading-[24px] text-[#102747]">
            Question details
          </DialogTitle>
          <DialogDescription className="mt-0.5 truncate text-[12px] font-normal text-[#64748B]">
            {assessmentTitle?.trim() || `${assessmentNoun} question preview`}
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-5">
          {/* Compact metadata row */}
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="neutral" className="h-6 rounded-[6px] px-2.5 text-[12px] font-medium tabular-nums">
              No. {sequence}
            </Badge>
            <Badge tone="neutral" className="h-6 rounded-[6px] px-2.5 text-[12px] font-medium">
              {formatQuestionType(type)}
            </Badge>
            <Badge tone="orange" className="h-6 rounded-[6px] px-2.5 text-[12px] font-medium tabular-nums">
              {marksLabel}
            </Badge>
          </div>

          {/* Full-width question content */}
          <div className="rounded-[8px] border border-[#E5E7EB] bg-white p-4">
            <p className="text-[12px] font-medium text-[#64748B]">Question</p>
            <p className="mt-1.5 whitespace-pre-wrap break-words text-[14px] font-medium leading-[22px] text-[#102747]">
              {questionText || '—'}
            </p>
          </div>

          {/* Answer options for choice-based questions */}
          {(isChoice || options.length > 0) && (
            <section className="space-y-2.5" aria-label="Answer options">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[16px] font-semibold leading-[22px] text-[#102747]">
                  Answer options
                </h3>
                <span className="text-[12px] text-[#64748B]">
                  {options.length} {options.length === 1 ? 'option' : 'options'}
                </span>
              </div>

              {options.length === 0 ? (
                <p className="rounded-[8px] border border-dashed border-[#E5E7EB] bg-[#FDF3F0] px-4 py-3 text-[13px] text-[#64748B]">
                  No answer options configured for this question.
                </p>
              ) : (
                <ul className="space-y-2">
                  {options.map((opt, index) => {
                    const letter = optionLetter(index);
                    const correct = opt.isCorrect;
                    return (
                      <li
                        key={opt.localKey}
                        className={`flex items-start gap-3 rounded-[8px] border px-3.5 py-2.5 transition-colors duration-150 motion-reduce:transition-none ${
                          correct
                            ? 'border-emerald-200 bg-emerald-50/75'
                            : 'border-[#E5E7EB] bg-white'
                        }`}
                      >
                        <span
                          className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-[6px] border text-[12px] font-semibold tabular-nums ${
                            correct
                              ? 'border-emerald-300 bg-emerald-600 text-white'
                              : 'border-[#E5E7EB] bg-[#F8FAFC] text-[#475569]'
                          }`}
                        >
                          {letter}
                        </span>
                        <span
                          className={`min-w-0 flex-1 whitespace-pre-wrap break-words pt-0.5 text-[13px] leading-[20px] ${
                            correct ? 'font-medium text-emerald-950' : 'font-normal text-[#102747]'
                          }`}
                        >
                          {opt.optionText}
                        </span>
                        {correct && (
                          <span className="mt-0.5 inline-flex shrink-0 items-center gap-1 rounded-[6px] border border-emerald-200 bg-white px-2 py-0.5 text-[11.5px] font-medium text-emerald-700">
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Correct</span>
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          )}

          {/* Expected answer for non-choice questions (or when present) */}
          {(!isChoice || Boolean(expectedAnswer)) && (
            <section className="space-y-2" aria-label="Expected answer">
              <h3 className="text-[16px] font-semibold leading-[22px] text-[#102747]">
                Expected answer
              </h3>
              {expectedAnswer ? (
                <div className="flex items-start gap-2.5 rounded-[8px] border border-emerald-200 bg-emerald-50/60 px-3.5 py-3">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
                  <p className="whitespace-pre-wrap break-words text-[13px] font-medium leading-[20px] text-emerald-950">
                    {expectedAnswer}
                  </p>
                </div>
              ) : (
                <p className="rounded-[8px] border border-[#E5E7EB] bg-[#FDF3F0] px-3.5 py-2.5 text-[13px] text-[#64748B]">
                  No expected answer provided (evaluated manually).
                </p>
              )}
            </section>
          )}

          {/* Explanation section */}
          {explanation && (
            <section
              className="rounded-[8px] border border-[#E5E7EB] bg-[#FDF3F0] px-4 py-3"
              aria-label="Explanation"
            >
              <div className="flex items-center gap-2 text-[12.5px] font-semibold text-[#102747]">
                <Lightbulb className="h-4 w-4 shrink-0 text-[#DE896A]" aria-hidden="true" />
                <span>Explanation</span>
              </div>
              <p className="mt-1.5 whitespace-pre-wrap break-words text-[13px] font-normal leading-[20px] text-[#475569]">
                {explanation}
              </p>
            </section>
          )}
        </DialogBody>

        <DialogFooter className="shrink-0 border-t border-[#E5E7EB] bg-white px-5 py-3.5">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            className="h-9 max-sm:min-h-11 px-4 text-[13px] font-medium"
          >
            Close
          </Button>
          {canUpdate && (
            <Button
              type="button"
              onClick={() => onEdit(question)}
              className="h-9 max-sm:min-h-11 gap-1.5 px-4 text-[13px] font-medium"
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Edit question</span>
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
