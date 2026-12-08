"use client";

import { useMemo, useState, type ReactNode } from 'react';
import { Archive, ChevronLeft, ChevronRight, Eye, Pencil, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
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
  /** Optional client-side page size (e.g. 10). When > 0 and rows exceed pageSize, shows compact pagination. */
  pageSize?: number;
  /** Hide the right-side actions column (useful for read-only review summaries). */
  hideActions?: boolean;
  /** Render without its own border/radius when nested in a parent card. */
  bare?: boolean;
  /** Icon for the remove action (defaults to archive). */
  removeIcon?: 'archive' | 'trash';
  onView?: (row: Row) => void;
  onEdit?: (row: Row) => void;
  onArchive?: (row: Row) => void;
}

const ACTION_BTN_BASE =
  'inline-flex h-8 w-8 max-sm:h-10 max-sm:w-10 cursor-pointer items-center justify-center rounded-[6px] text-[#64748B] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A] disabled:cursor-not-allowed disabled:opacity-40 motion-reduce:transition-none';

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
  pageSize = 0,
  hideActions = false,
  bare = false,
  removeIcon = 'archive',
  onView,
  onEdit,
  onArchive,
}: AssessmentQuestionsTableProps) {
  const [page, setPage] = useState(1);

  const paginated = pageSize > 0;
  const totalPages = paginated ? Math.max(1, Math.ceil(rows.length / pageSize)) : 1;
  const safePage = Math.min(page, totalPages);

  const visibleRows = useMemo(() => {
    if (!paginated) return rows;
    const start = (safePage - 1) * pageSize;
    return rows.slice(start, start + pageSize);
  }, [paginated, rows, safePage, pageSize]);

  const startIndex = paginated ? (safePage - 1) * pageSize + 1 : 1;
  const endIndex = paginated ? Math.min(safePage * pageSize, rows.length) : rows.length;

  return (
    <div className={bare ? "overflow-hidden bg-white" : "overflow-hidden rounded-[8px] border border-[#E5E7EB] bg-white"}>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[520px] border-collapse">
          <colgroup>
            <col className="w-[56px]" />
            <col />
            <col className="w-[116px]" />
            <col className="w-[80px]" />
            {!hideActions && <col className="w-[120px]" />}
          </colgroup>
          <thead className="border-b border-[#E5E7EB] bg-[#F8FAFC]">
            <tr className="h-[40px]">
              <th
                scope="col"
                className="whitespace-nowrap px-3 text-center text-[13px] font-medium text-[#64748B]"
              >
                No.
              </th>
              <th
                scope="col"
                className="whitespace-nowrap px-3.5 text-left text-[13px] font-medium text-[#64748B]"
              >
                Question
              </th>
              <th
                scope="col"
                className="whitespace-nowrap px-3 text-center text-[13px] font-medium text-[#64748B]"
              >
                Type
              </th>
              <th
                scope="col"
                className="whitespace-nowrap px-3 text-center text-[13px] font-medium text-[#64748B]"
              >
                Marks
              </th>
              {!hideActions && (
                <th
                  scope="col"
                  className="whitespace-nowrap px-3.5 text-right text-[13px] font-medium text-[#64748B]"
                >
                  Actions
                </th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F1F5F9]">
            {loading &&
              rows.length === 0 &&
              [0, 1, 2].map((index) => (
                <tr key={`skeleton-${index}`} className="h-[52px] animate-pulse">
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
                  {!hideActions && (
                    <td className="px-3.5 py-2.5 text-right">
                      <div className="ml-auto h-6 w-24 rounded bg-slate-100" />
                    </td>
                  )}
                </tr>
              ))}
            {visibleRows.map((row) => {
              const questionText = readQuestionText(row) || '—';
              const sequenceValue = row.sequence != null && row.sequence !== '' ? String(row.sequence) : '—';
              return (
                <tr
                  key={String(row.id)}
                  className="form-reveal h-[52px] transition-colors duration-150 hover:bg-[#F8FAFC] motion-reduce:transition-none"
                >
                  <td className="px-3 py-2.5 text-center align-middle text-[13px] font-medium text-[#64748B] tabular-nums">
                    {sequenceValue}
                  </td>
                  <td className="px-3.5 py-2.5 align-middle">
                    <p className="line-clamp-2 break-words text-[14px] font-medium leading-5 text-[#142B49]" title={questionText}>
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
                  <td className="px-3 py-2.5 text-center align-middle text-[13px] font-medium text-[#142B49] tabular-nums">
                    {formatMarks(row.marks)}
                  </td>
                  {!hideActions && (
                    <td className="whitespace-nowrap px-3.5 py-2 text-right align-middle">
                      <div className="inline-flex items-center justify-end gap-1">
                        {onView && (
                          <ActionTooltipButton
                            label="Preview question"
                            onClick={() => onView(row)}
                            className={`${ACTION_BTN_BASE} hover:bg-[#F1F5F9] hover:text-[#8C4438]`}
                          >
                            <Eye className="h-4 w-4" aria-hidden="true" />
                          </ActionTooltipButton>
                        )}
                        {canUpdate && onEdit && (
                          <ActionTooltipButton
                            label="Edit question"
                            onClick={() => onEdit(row)}
                            className={`${ACTION_BTN_BASE} hover:bg-[#F1F5F9] hover:text-[#8C4438]`}
                          >
                            <Pencil className="h-4 w-4" aria-hidden="true" />
                          </ActionTooltipButton>
                        )}
                        {canDelete && onArchive && (
                          <ActionTooltipButton
                            label={archiveLabel}
                            onClick={() => onArchive(row)}
                            disabled={saving}
                            className={`${ACTION_BTN_BASE} hover:bg-red-50 hover:text-red-600`}
                          >
                            {removeIcon === 'trash' ? (
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            ) : (
                              <Archive className="h-4 w-4" aria-hidden="true" />
                            )}
                          </ActionTooltipButton>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {!loading && rows.length === 0 && (
        <div className="px-6 py-10 text-center">
          <p className="text-[14px] font-semibold text-[#142B49]">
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
      {paginated && rows.length > pageSize && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E7EB] bg-[#F8FAFC] px-4 py-2.5 text-[12px] text-[#64748B]">
          <span className="tabular-nums">
            Showing {startIndex}–{endIndex} of {rows.length} questions
          </span>
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={safePage <= 1}
              onClick={() => setPage(safePage - 1)}
              className="h-7 rounded-[6px] bg-white px-2 text-[12px] font-medium"
            >
              <ChevronLeft className="mr-0.5 h-3.5 w-3.5" aria-hidden="true" />
              Previous
            </Button>
            <span className="px-2 font-medium text-[#142B49] tabular-nums">
              {safePage} / {totalPages}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={safePage >= totalPages}
              onClick={() => setPage(safePage + 1)}
              className="h-7 rounded-[6px] bg-white px-2 text-[12px] font-medium"
            >
              Next
              <ChevronRight className="ml-0.5 h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
