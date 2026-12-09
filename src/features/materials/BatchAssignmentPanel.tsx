"use client";

import { DropdownSelect, type DropdownOption } from "@/components/ui/Select";

export interface PanelBatch {
  id: string;
  name: string;
  code?: string;
}

export interface PanelInstitution {
  id: string;
  name: string;
  batches: PanelBatch[];
}

export interface BatchModuleRow {
  batchId: string;
  batchName: string;
  options: DropdownOption[];
  value: string;
}

export function ModuleChoice({
  loading,
  disabled,
  singleBatch,
  sharedOptions,
  sharedValue,
  onShared,
  batchRows,
  onBatchModule,
  lockedLabel,
}: {
  loading: boolean;
  disabled?: boolean;
  singleBatch?: {
    options: DropdownOption[];
    value: string;
    onChange: (value: string) => void;
  };
  sharedOptions: DropdownOption[];
  sharedValue: string;
  onShared: (value: string) => void;
  batchRows: BatchModuleRow[];
  onBatchModule: (batchId: string, value: string) => void;
  lockedLabel?: string;
}) {
  if (lockedLabel) {
    return (
      <div className="space-y-1.5">
        <span className="block text-[13px] font-medium leading-[18px] text-[#142B49]">Module</span>
        <div
          className="flex min-h-9 items-center justify-between gap-2 rounded-[6px] border border-[#E5E7EB] bg-[#F8FAFC] px-3 py-1.5 text-[14px] text-[#142B49]"
          title={lockedLabel}
        >
          <span className="min-w-0 break-words font-medium">{lockedLabel}</span>
        </div>
      </div>
    );
  }

  const emptyLabel = loading ? "Loading modules..." : "No module";

  if (singleBatch) {
    return (
      <div className="space-y-1.5">
        <label htmlFor="m-module" className="block text-[13px] font-medium leading-[18px] text-[#142B49]">
          Module <span className="font-normal text-[#64748B]">(optional)</span>
        </label>
        <DropdownSelect
          id="m-module"
          disabled={disabled || loading || singleBatch.options.length === 0}
          value={singleBatch.value}
          onValueChange={singleBatch.onChange}
          placeholder={emptyLabel}
          className="h-9 rounded-[6px] bg-white text-[14px] max-sm:min-h-11 max-sm:text-base"
          options={[{ value: "", label: emptyLabel }, ...singleBatch.options]}
        />
      </div>
    );
  }

  return (
    <div className="space-y-3.5">
      <div className="space-y-1.5">
        <label htmlFor="m-module" className="block text-[13px] font-medium leading-[18px] text-[#142B49]">
          Shared module <span className="font-normal text-[#64748B]">(optional)</span>
        </label>
        <DropdownSelect
          id="m-module"
          disabled={disabled || loading || sharedOptions.length === 0}
          value={sharedValue}
          onValueChange={onShared}
          placeholder={emptyLabel}
          className="h-9 rounded-[6px] bg-white text-[14px] max-sm:min-h-11 max-sm:text-base"
          options={[{ value: "", label: emptyLabel }, ...sharedOptions]}
        />
      </div>

      {batchRows.length > 0 && (
        <div className="space-y-2 border-t border-[#F1F5F9] pt-3">
          <p className="text-[13px] font-medium leading-[18px] text-[#142B49]">
            Batch-specific overrides <span className="font-normal text-[#64748B]">(optional)</span>
          </p>
          <div className="space-y-2">
            {batchRows.map((row) => (
              <div
                key={row.batchId}
                className="grid grid-cols-1 gap-1.5 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] sm:items-center sm:gap-2.5"
              >
                <span className="min-w-0 break-words text-[13px] font-medium text-[#142B49]">
                  {row.batchName}
                </span>
                <DropdownSelect
                  aria-label={`Module override for ${row.batchName}`}
                  disabled={disabled}
                  value={row.value}
                  onValueChange={(v) => onBatchModule(row.batchId, v)}
                  placeholder="Use shared / none"
                  className="h-9 rounded-[6px] bg-white text-[14px] max-sm:min-h-11 max-sm:text-base"
                  options={[{ value: "", label: "Use shared / none" }, ...row.options]}
                />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
