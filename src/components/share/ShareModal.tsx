"use client";

import React, { useEffect, useState } from "react";
import { Check, Copy, Download, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/primitives";
import { Chrome3DShareCard } from "@/components/ui/Chrome3DIcons";

export function ShareModal({
  open,
  onClose,
  title,
  sharePath,
  ogImageUrl,
  shareText,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  sharePath: string;
  ogImageUrl: string;
  shareText: string;
}) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const fullUrl =
    typeof window !== "undefined" ? `${window.location.origin}${sharePath}` : sharePath;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopied(true);
      toast.success("공유 링크가 복사되었습니다! 카톡·슬랙·SNS에 붙여넣어 보세요.");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("클립보드 복사에 실패했습니다.");
    }
  };

  const xIntentUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(fullUrl)}`;
  const linkedinUrl = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(fullUrl)}`;

  return (
    <div
      className="fixed inset-0 z-[1200] bg-[rgba(17,17,17,0.58)] backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[680px] max-h-[90dvh] overflow-y-auto rounded-[22px] bg-white border-[1.5px] border-[#CFD5E2] p-6 space-y-5 shadow-[0_28px_70px_-18px_rgba(17,17,17,0.35)]"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Chrome3DShareCard size={42} />
            <div>
              <h2 className="text-lg font-black font-display text-[#111111]">{title}</h2>
              <p className="text-xs text-[#5C6370] font-medium">
                링크를 공유하면 아래 결과 카드가 미리보기 이미지로 자동 표시됩니다.
              </p>
            </div>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="공유 창 닫기">
            <X className="w-5 h-5" />
          </Button>
        </div>

        {/* Live Dynamic OG Image Preview */}
        <div className="rounded-[16px] overflow-hidden border-[1.5px] border-[#D9DEE8] bg-[#FAF9F6] aspect-[1200/630] shadow-inner">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={ogImageUrl}
            alt={`${title} 미리보기 카드`}
            className="w-full h-full object-cover"
          />
        </div>

        {/* Copyable URL */}
        <div className="space-y-1.5">
          <label htmlFor="share-url-input" className="text-xs font-bold text-[#3F4450]">
            공유 링크 주소
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              id="share-url-input"
              type="text"
              readOnly
              value={fullUrl}
              className="flex-1 h-11 px-3.5 rounded-[10px] bg-[#FAF9F6] border-[1.5px] border-[#D4D8E2] text-xs font-mono-code text-[#111111]"
            />
            <Button variant="primary" size="md" className="h-11 px-5" onClick={handleCopy}>
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              {copied ? "복사 완료" : "링크 복사"}
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#ECEEF4]">
          <a
            href={ogImageUrl}
            download="citeray-card.png"
            className="inline-flex items-center gap-2 h-10 px-4 rounded-[10px] bg-[#FAF9F6] border-[1.5px] border-[#D4D8E2] text-xs font-bold text-[#111111] hover:border-[#0038FF] hover:text-[#0038FF] transition-colors"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            카드 이미지(PNG) 저장
          </a>
          <div className="flex items-center gap-2">
            <a
              href={xIntentUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center h-10 px-4 rounded-[10px] bg-[#111111] text-xs font-bold text-white hover:bg-[#262626] transition-colors"
            >
              X (트위터) 공유
            </a>
            <a
              href={linkedinUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center h-10 px-4 rounded-[10px] glossy-btn-blue text-xs font-bold"
            >
              LinkedIn 공유
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
