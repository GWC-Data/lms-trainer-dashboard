"use client";

import type { ReactNode } from 'react';
import { Archive, Eye, Pencil } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import type { Row } from './resources';
import { formatMarks, formatQuestionType, readQuestionText } from './questionUtils';

interface AssessmentQuestionsTableProps {
  rows: Row[];
  loading: boolean;
  hasParent: boolean;
  parentLabel: string;
  search: string;
  emptyTitle?: string;
  emptyHint?: string;
  archiveLabel?: string;
  canUpdate: boolean;
  canDelete: boolean;
  saving: boolean;
  onView: (row: Row) => void;
  onEdit: (row: Row) => void;
  onArchive: (row: Row) => void;
}

const ACTION_BTN_BASE =
  'inline-flex h-8 w-8 max-sm:h-11 max-sm:w-11 cursor-pointer items-center justify-center rounded-[6px] text-[#64748B] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A] disabled:cursor-not-allowed disabled:opacity-40 motion-reduce:transition-none';

function ActionTooltipButton({
  label,
  onClick,
  className,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  className: string;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={label}
          onClick={onClick}
          disabled={disabled}
          className={className}
        >
          {children}
        </button>
      </TooltipTrigger>
      <TooltipContent side="top">{label}</TooltipContent>
    </Tooltip>
  );
}

export function AssessmentQuestionsTable({
  rows,
  loading,
  hasParent,
  parentLabel,
  search,
  emptyTitle,
  emptyHint,
  archiveLabel = 'Archive question',
  canUpdate,
  canDelete,
  saving,
  onView,
  onEdit,
  onArchive,
}: AssessmentQuestionsTableProps) {
  return (
    <div className="overflow-hidden rounded-[8px] border border-[#E5E7EB] bg-white">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[680px] border-collapse">
          <colgroup>
            <col className="w-[72px]" />
            <col className="w-[60%]" />
            <col className="w-[140px]" />
            <col className="w-[88px]" />
            <col className="w-[132px]" />
          </colgroup>
          <thead className="border-b border-[#E5E7EB] bg-[#F6F7F9]">
            <tr className="h-[42px]">
              <th
                scope="col"
                className="whitespace-nowrap px-3 text-center text-[13px] font-medium text-[#475569]"
              >
                No.
              </th>
              <th
                scope="col"
                className="whitespace-nowrap px-3.5 text-left text-[13px] font-medium text-[#475569]"
              >
                Question
              </th>
              <th
                scope="col"
                className="whitespace-nowrap px-3 text-center text-[13px] font-medium text-[#475569]"
              >
                Type
              </th>
              <th
                scope="col"
                className="whitespace-nowrap px-3 text-center text-[13px] font-medium text-[#475569]"
              >
                Marks
              </th>
              <th
                scope="col"
                className="whitespace-nowrap px-3.5 text-right text-[13px] font-medium text-[#475569]"
              >
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F1F5F9]">
            {loading &&
              rows.length === 0 &&
              [0, 1, 2].map((index) => (
                <tr key={`skeleton-${index}`} className="h-[54px] animate-pulse">
                  <td className="px-3 py-2.5 text-center">
                    <div className="mx-auto h-3.5 w-6 rounded bg-slate-100" />
                  </td>
                  <td className="px-3.5 py-2.5">
                    <div className="h-3.5 w-4/5 rounded bg-slate-100" />
                  </td>
                  <td className="px-3 py-2.5 text-center">
                    <div className="mx-auto h-5 w-16 rounded-[6px] bg-slate-100" />
                  </td>
                  <td className="px-3 py-2.5 text-center">
                    <div className="mx-auto h-3.5 w-8 rounded bg-slate-100" />
                  </td>
                  <td className="px-3.5 py-2.5 text-right">
                    <div className="ml-auto h-6 w-24 rounded bg-slate-100" />
                  </td>
                </tr>
              ))}
            {rows.map((row) => {
              const questionText = readQuestionText(row) || '—';
              const sequenceValue = row.sequence != null && row.sequence !== '' ? String(row.sequence) : '—';
              return (
                <tr
                  key={String(row.id)}
                  className="transition-colors duration-150 hover:bg-[#FDF3F0] motion-reduce:transition-none"
                >
                  <td className="px-3 py-2.5 text-center align-middle text-[13px] font-medium text-[#102747] tabular-nums">
                    {sequenceValue}
                  </td>
                  <td className="min-w-[260px] px-3.5 py-2.5 align-middle">
                    <p className="line-clamp-2 break-words text-[13px] font-medium leading-[19px] text-[#102747]">
                      {questionText}
                    </p>
                  </td>
                  <td className="px-3 py-2.5 text-center align-middle">
                    <Badge
                      tone="neutral"
                      className="mx-auto h-[22px] whitespace-nowrap rounded-[6px] px-2 text-[11.5px] font-medium"
                    >
                      {formatQuestionType(row.type)}
                    </Badge>
                  </td>
                  <td className="px-3 py-2.5 text-center align-middle text-[13px] font-medium text-[#475569] tabular-nums">
                    {formatMarks(row.marks)}
                  </td>
                  <td className="whitespace-nowrap px-3.5 py-2 text-right align-middle">
                    <div className="inline-flex items-center justify-end gap-1">
                      <ActionTooltipButton
                        label="View question"
                        onClick={() => onView(row)}
                        className={`${ACTION_BTN_BASE} hover:bg-[#FDF3F0] hover:text-[#DE896A]`}
                      >
                        <Eye className="h-4 w-4" aria-hidden="true" />
                      </ActionTooltipButton>
                      {canUpdate && (
                        <ActionTooltipButton
                          label="Edit question"
                          onClick={() => onEdit(row)}
                          className={`${ACTION_BTN_BASE} hover:bg-[#FDF3F0] hover:text-[#DE896A]`}
                        >
                          <Pencil className="h-4 w-4" aria-hidden="true" />
                        </ActionTooltipButton>
                      )}
                      {canDelete && (
                        <ActionTooltipButton
                          label={archiveLabel}
                          onClick={() => onArchive(row)}
                          disabled={saving}
                          className={`${ACTION_BTN_BASE} hover:bg-red-50 hover:text-red-600`}
                        >
                          <Archive className="h-4 w-4" aria-hidden="true" />
                        </ActionTooltipButton>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {!loading && rows.length === 0 && (
        <div className="px-6 py-12 text-center">
          <p className="text-[14px] font-semibold text-[#102747]">
            {!hasParent
              ? `Select a ${parentLabel.toLowerCase()} to see its questions.`
              : search
                ? 'No questions match this search on the current page.'
                : emptyTitle ?? 'No questions yet'}
          </p>
          {emptyHint && hasParent && !search && (
            <p className="mt-1 text-[13px] text-[#64748B]">{emptyHint}</p>
          )}
        </div>
      )}
    </div>
  );
}
