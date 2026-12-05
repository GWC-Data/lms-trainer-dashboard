import React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/Button";

export interface PaginationProps {
  page: number;
  totalPages: number;
  total: number;
  limit: number;
  hasPreviousPage?: boolean;
  hasNextPage?: boolean;
  onPageChange: (newPage: number) => void;
  loading?: boolean;
  itemLabel?: string;
  className?: string;
}

export const Pagination: React.FC<PaginationProps> = ({
  page,
  totalPages,
  total,
  limit,
  hasPreviousPage,
  hasNextPage,
  onPageChange,
  loading = false,
  itemLabel = "items",
  className = "",
}) => {
  if (total <= 0) return null;

  const safeTotalPages = Math.max(1, totalPages);
  const startItem = total > 0 ? (page - 1) * limit + 1 : 0;
  const endItem = Math.min(page * limit, total);
  const isPrevDisabled =
    loading || (hasPreviousPage !== undefined ? !hasPreviousPage : page <= 1);
  const isNextDisabled =
    loading || (hasNextPage !== undefined ? !hasNextPage : page >= safeTotalPages);

  return (
    <div
      className={`flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3 rounded-[8px] border border-[#E5E7EB] bg-white shadow-xs ${className}`}
    >
      <p className="text-[12px] text-[#64748B]">
        Showing <span className="font-medium text-[#102747]">{startItem}</span> to{" "}
        <span className="font-medium text-[#102747]">{endItem}</span> of{" "}
        <span className="font-medium text-[#102747]">{total}</span> {itemLabel}
      </p>

      <div className="flex items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={() => onPageChange(Math.max(1, page - 1))}
          disabled={isPrevDisabled}
          className="px-2.5"
        >
          <ChevronLeft className="h-4 w-4 mr-1" />
          Previous
        </Button>

        <span className="text-[12px] font-medium text-[#102747] px-2">
          Page {page} of {safeTotalPages}
        </span>

        <Button
          variant="outline"
          size="sm"
          onClick={() => onPageChange(Math.min(safeTotalPages, page + 1))}
          disabled={isNextDisabled}
          className="px-2.5"
        >
          Next
          <ChevronRight className="h-4 w-4 ml-1" />
        </Button>
      </div>
    </div>
  );
};

export default Pagination;
