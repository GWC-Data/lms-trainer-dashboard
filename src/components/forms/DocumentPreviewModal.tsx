"use client";

import React, { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/Dialog";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import {
  Download,
  FileText,
  FileSpreadsheet,
  BookOpen,
  Layers,
  Loader2,
  AlertCircle,
  ExternalLink,
} from "lucide-react";
import { formatFileSize } from "@/components/ui/FileDropzone";
import { triggerDownload, cleanDisplayString } from "@/lib/utils";
import { downloadDocumentFileApi } from "@/services/api/trainerCoursesApi";
import type { BackendDocumentItem } from "@/services/types/trainerCourses.types";

interface DocumentPreviewModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  document: BackendDocumentItem | null;
  onDownload?: (document: BackendDocumentItem) => void;
}

const fileToneMap: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
  PDF: "destructive",
  DOCX: "default",
  DOC: "default",
  PPTX: "secondary",
  PPT: "secondary",
  XLSX: "secondary",
  XLS: "secondary",
  CSV: "secondary",
  TXT: "outline",
};

function getFileExtension(fileUrl?: string, fileType?: string): string {
  if (fileUrl) {
    try {
      const cleanUrl = fileUrl.split("?")[0].split("#")[0];
      const ext = cleanUrl.split(".").pop()?.toUpperCase().trim();
      if (ext && ["PDF", "DOCX", "DOC", "XLSX", "XLS", "PPTX", "PPT", "CSV", "TXT"].includes(ext)) {
        return ext;
      }
    } catch {
      // fallback
    }
  }

  if (fileType) {
    const ft = fileType.toLowerCase();
    if (ft.includes("pdf")) return "PDF";
    if (ft.includes("spreadsheetml") || ft.includes("xlsx")) return "XLSX";
    if (ft.includes("excel") || ft.endsWith("/xls")) return "XLS";
    if (ft.includes("wordprocessingml") || ft.includes("docx")) return "DOCX";
    if (ft.includes("msword") || ft.endsWith("/doc")) return "DOC";
    if (ft.includes("presentationml") || ft.includes("pptx")) return "PPTX";
    if (ft.includes("csv")) return "CSV";
    if (ft.includes("text")) return "TXT";
  }

  return "DOC";
}

export default function DocumentPreviewModal({
  open,
  onOpenChange,
  document,
  onDownload,
}: DocumentPreviewModalProps) {
  const [loadingBlob, setLoadingBlob] = useState(false);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const ext = getFileExtension(document?.fileUrl, document?.fileType);
  const isPdf = ext === "PDF";
  const isImage = ["PNG", "JPG", "JPEG", "GIF", "WEBP"].includes(ext);

  useEffect(() => {
    if (!open || !document) {
      setBlobUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      setError(null);
      return;
    }

    let isMounted = true;
    let localUrl: string | null = null;

    const fetchBlob = async () => {
      try {
        setLoadingBlob(true);
        setError(null);
        const blob = await downloadDocumentFileApi(document.id, true);
        if (isMounted) {
          localUrl = URL.createObjectURL(blob);
          setBlobUrl(localUrl);
        }
      } catch (err: any) {
        if (isMounted) {
          setError(
            err?.response?.data?.message ||
              "Could not stream preview from storage. You can still download the file."
          );
        }
      } finally {
        if (isMounted) setLoadingBlob(false);
      }
    };

    fetchBlob();
    return () => {
      isMounted = false;
      if (localUrl) {
        URL.revokeObjectURL(localUrl);
      }
    };
  }, [open, document]);

  const handleDownloadClick = async () => {
    if (!document) return;
    if (onDownload) {
      onDownload(document);
      return;
    }

    try {
      if (blobUrl) {
        const fileName = document.originalFileName || `${document.title}.${ext.toLowerCase()}`;
        triggerDownload(blobUrl, fileName);
      } else {
        const blob = await downloadDocumentFileApi(document.id, false);
        const url = URL.createObjectURL(blob);
        const fileName = document.originalFileName || `${document.title}.${ext.toLowerCase()}`;
        triggerDownload(url, fileName);
        setTimeout(() => URL.revokeObjectURL(url), 2000);
      }
    } catch (err) {
      console.error("Download failed:", err);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-4xl max-h-[92vh] flex flex-col p-6">
        <DialogHeader className="pb-3 border-b border-[#F0EAE6]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-2">
                <Badge variant={fileToneMap[ext] || "outline"}>{ext}</Badge>
                {document?.fileSize && (
                  <span className="text-xs text-[#8C7A70]">
                    {formatFileSize(document.fileSize)}
                  </span>
                )}
              </div>
              <DialogTitle className="text-lg font-bold text-[#233047] truncate">
                {document?.title}
              </DialogTitle>
              <DialogDescription className="text-xs text-[#8C7A70] flex flex-wrap items-center gap-3">
                {document?.courseName && (
                  <span className="flex items-center gap-1">
                    <BookOpen className="h-3 w-3 text-[#DE896A]" />
                    {cleanDisplayString(document.courseName)}
                  </span>
                )}
                {document?.moduleName && (
                  <span className="flex items-center gap-1">
                    <Layers className="h-3 w-3 text-[#DE896A]" />
                    {cleanDisplayString(document.moduleName)}
                  </span>
                )}
              </DialogDescription>
            </div>

            <Button
              size="sm"
              onClick={handleDownloadClick}
              className="rounded-xl bg-[#DE896A] text-xs font-semibold text-white hover:bg-[#C87556] flex items-center gap-1.5"
            >
              <Download className="h-3.5 w-3.5" /> Download File
            </Button>
          </div>
        </DialogHeader>

        {/* Preview Container */}
        <div className="flex-1 min-h-[420px] max-h-[600px] overflow-hidden rounded-xl border border-[#F0EAE6] bg-[#FFFBF9] mt-3 flex flex-col items-center justify-center p-4">
          {loadingBlob ? (
            <div className="flex flex-col items-center justify-center space-y-2 py-12">
              <Loader2 className="h-8 w-8 animate-spin text-[#DE896A]" />
              <p className="text-xs font-medium text-[#8C7A70]">Loading material preview...</p>
            </div>
          ) : error ? (
            <div className="text-center p-6 space-y-3">
              <AlertCircle className="mx-auto h-10 w-10 text-amber-500" />
              <p className="text-sm font-semibold text-[#233047]">Preview Restricted</p>
              <p className="text-xs text-[#8C7A70] max-w-md">{error}</p>
              <Button
                size="sm"
                variant="outline"
                onClick={handleDownloadClick}
                className="rounded-xl text-xs"
              >
                <Download className="h-3.5 w-3.5 mr-1" /> Download File Instead
              </Button>
            </div>
          ) : isPdf && blobUrl ? (
            <iframe
              src={blobUrl}
              title={document?.title || "Document Preview"}
              className="w-full h-full min-h-[480px] rounded-lg border-0"
            />
          ) : isImage && blobUrl ? (
            <div className="flex items-center justify-center h-full w-full overflow-auto">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={blobUrl}
                alt={document?.title || "Image Preview"}
                className="max-h-full max-w-full object-contain rounded-lg shadow-sm"
              />
            </div>
          ) : (
            <div className="text-center p-8 space-y-3">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FAF3EF] text-[#DE896A]">
                {ext === "XLSX" || ext === "CSV" ? (
                  <FileSpreadsheet className="h-8 w-8" />
                ) : (
                  <FileText className="h-8 w-8" />
                )}
              </div>
              <h4 className="text-base font-bold text-[#233047]">{document?.title}</h4>
              <p className="text-xs text-[#8C7A70] max-w-md">
                Direct in-browser interactive rendering for {ext} files is not supported. Please
                download the document to view its complete content.
              </p>
              <Button
                size="sm"
                onClick={handleDownloadClick}
                className="rounded-xl bg-[#DE896A] text-xs font-semibold text-white hover:bg-[#C87556]"
              >
                <Download className="h-3.5 w-3.5 mr-1" /> Download {ext}
              </Button>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
