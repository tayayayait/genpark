"use client";

import React from "react";
import {
  AlertCircle,
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  FileText,
  Globe,
  Loader2,
  MessagesSquare,
  Newspaper,
  ShoppingBag,
} from "lucide-react";
import { cn, formatDelta } from "@/lib/utils";
import type { AiEngineId, CitationChannel, GradeTier } from "@/domain/types";
import { AI_ENGINE_META, CHANNEL_META } from "@/domain/types";
import { Chrome3DSearchEmpty } from "@/components/ui/Chrome3DIcons";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "cobalt" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md" | "lg" | "icon";
  loading?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "primary", size = "md", loading, disabled, children, ...props }, ref) => {
    const variantClasses = {
      primary: "glossy-btn-orange font-bold active:scale-[0.98]",
      cobalt: "glossy-btn-blue font-bold active:scale-[0.98]",
      secondary:
        "bg-white text-[#111111] font-semibold border-[1.5px] border-[#D4D8E2] shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_2px_6px_rgba(17,17,17,0.05)] hover:border-[#0038FF] hover:text-[#0038FF] hover:bg-[#F5F8FF] active:scale-[0.98]",
      ghost:
        "bg-transparent text-[#4B5563] font-semibold hover:bg-[#EFEFE9] hover:text-[#111111]",
      danger:
        "bg-[#FEF2F2] text-[#DC2626] font-bold border border-[#FECACA] hover:bg-[#FEE2E2]",
    }[variant];

    const sizeClasses = {
      sm: "h-9 px-3 text-xs rounded-[10px] gap-1.5 min-w-[36px]",
      md: "h-10 px-4 text-sm rounded-[10px] gap-2 min-w-[40px]",
      lg: "h-12 px-6 text-[15px] rounded-[12px] gap-2",
      icon: "h-10 w-10 p-0 rounded-[10px] justify-center",
    }[size];

    return (
      <button
        ref={ref}
        type={props.type ?? "button"}
        disabled={disabled || loading}
        aria-busy={loading || undefined}
        className={cn(
          "inline-flex items-center justify-center whitespace-nowrap transition-all duration-150 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed",
          variantClasses,
          sizeClasses,
          className
        )}
        {...props}
      >
        {loading && <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />}
        {children}
      </button>
    );
  }
);
Button.displayName = "Button";

export function Card({
  className,
  interactive = false,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & { interactive?: boolean }) {
  return (
    <div
      className={cn(
        "rounded-[18px] chrome-card",
        interactive && "chrome-card-hover",
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

/** Friendly Korean short label for each AI engine (no cryptic acronyms or duplicate '네이버') */
export const ENGINE_FRIENDLY_NAME: Record<AiEngineId, string> = {
  chatgpt: "ChatGPT",
  naver: "네이버 AI 브리핑",
  claude: "Claude",
  gemini: "Gemini",
  google_aio: "구글 AI 요약",
  naver_tab: "네이버 AI 탭",
};

export const ENGINE_LIGHT_COLOR: Record<AiEngineId, string> = {
  chatgpt: "#059669",
  naver: "#16A34A",
  claude: "#FF4D00",
  gemini: "#0038FF",
  google_aio: "#0284C7",
  naver_tab: "#15803D",
};

export function EngineBadge({
  engine,
  compact = false,
}: {
  engine: AiEngineId;
  compact?: boolean;
}) {
  const color = ENGINE_LIGHT_COLOR[engine];
  const label = ENGINE_FRIENDLY_NAME[engine];
  return (
    <span
      className="inline-flex items-center gap-1.5 h-6 px-2.5 rounded-full text-xs font-bold border whitespace-nowrap bg-white"
      style={{
        borderColor: `${color}45`,
        color: "#111111",
      }}
    >
      <span
        className="w-2 h-2 rounded-full shrink-0"
        style={{ backgroundColor: color }}
        aria-hidden="true"
      />
      <span>{compact ? AI_ENGINE_META[engine].shortTag : label}</span>
    </span>
  );
}

const CHANNEL_ICON: Record<CitationChannel, React.ComponentType<{ className?: string }>> = {
  official: Globe,
  media: Newspaper,
  blog: FileText,
  community: MessagesSquare,
  wiki: BookOpen,
  commerce: ShoppingBag,
};

export const CHANNEL_LIGHT_STYLE: Record<
  CitationChannel,
  { text: string; bg: string; border: string; bar: string }
> = {
  official: { text: "#0038FF", bg: "#EDF1FF", border: "#C4D2FF", bar: "#0038FF" },
  media: { text: "#6D28D9", bg: "#F5F3FF", border: "#DDD6FE", bar: "#7C3AED" },
  blog: { text: "#15803D", bg: "#F0FDF4", border: "#BBF7D0", bar: "#16A34A" },
  community: { text: "#D93E00", bg: "#FFF1EB", border: "#FFCBB5", bar: "#FF4D00" },
  wiki: { text: "#334155", bg: "#F1F5F9", border: "#CBD5E1", bar: "#475569" },
  commerce: { text: "#BE185D", bg: "#FDF2F8", border: "#FBCFE8", bar: "#DB2777" },
};

export function ChannelBadge({
  channel,
  short = false,
}: {
  channel: CitationChannel;
  short?: boolean;
}) {
  const meta = CHANNEL_META[channel];
  const st = CHANNEL_LIGHT_STYLE[channel];
  const Icon = CHANNEL_ICON[channel];
  return (
    <span
      className="inline-flex items-center gap-1 h-6 px-2.5 rounded-full text-xs font-bold border whitespace-nowrap"
      style={{
        backgroundColor: st.bg,
        borderColor: st.border,
        color: st.text,
      }}
    >
      <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
      <span>{short ? meta.shortLabel : meta.label}</span>
    </span>
  );
}

export function DeltaBadge({ delta }: { delta: number | null }) {
  const { label, direction } = formatDelta(delta);
  const style =
    direction === "up"
      ? "bg-[#ECFDF5] text-[#059669] border-[#A7F3D0]"
      : direction === "down"
        ? "bg-[#FEF2F2] text-[#DC2626] border-[#FECACA]"
        : direction === "new"
          ? "bg-[#EDF1FF] text-[#0038FF] border-[#C4D2FF]"
          : "bg-[#F3F4F6] text-[#4B5563] border-[#E5E7EB]";
  return (
    <span
      className={cn(
        "inline-flex items-center h-6 px-2.5 rounded-full text-xs font-bold border tabular-nums whitespace-nowrap shrink-0",
        style
      )}
    >
      {label}
    </span>
  );
}

export function SignificanceBadge({
  significance,
}: {
  significance: "solid" | "margin" | "unranked";
}) {
  if (significance === "solid") {
    return (
      <span className="inline-flex items-center gap-1.5 h-7 px-3 rounded-full text-xs font-bold bg-[#EDF1FF] text-[#0038FF] border border-[#B8C9FF] whitespace-nowrap">
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          95% 신뢰구간 분리
      </span>
    );
  }
  if (significance === "margin") {
    return (
      <span className="inline-flex items-center gap-1.5 h-7 px-3 rounded-full text-xs font-bold bg-[#FFF8CC] text-[#92400E] border border-[#FDE047] whitespace-nowrap">
        <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          95% 신뢰구간 겹침
      </span>
    );
  }
  return (
    <span className="inline-flex items-center h-7 px-3 rounded-full text-xs font-semibold bg-[#F3F4F6] text-[#52525B]">
      데이터 수집 중
    </span>
  );
}

export function GradeBadge({ grade, size = "md" }: { grade: GradeTier; size?: "md" | "lg" }) {
  const palette: Record<GradeTier, string> = {
    S: "bg-gradient-to-b from-[#3364FF] to-[#0038FF] text-white border-[#0028C2] shadow-[inset_0_1.5px_1px_rgba(255,255,255,0.45),0_6px_14px_-4px_rgba(0,56,255,0.48)]",
    A: "bg-gradient-to-b from-[#FF702E] to-[#FF4D00] text-white border-[#D63F00] shadow-[inset_0_1.5px_1px_rgba(255,255,255,0.42),0_6px_14px_-4px_rgba(255,77,0,0.45)]",
    B: "bg-gradient-to-b from-[#FFE142] to-[#FFD400] text-[#111111] border-[#EAB308] shadow-[inset_0_1.5px_1px_rgba(255,255,255,0.65),0_6px_14px_-4px_rgba(234,179,8,0.4)]",
    C: "bg-gradient-to-b from-[#FFFFFF] to-[#E9EDF5] text-[#111111] border-[#CBD2DF] shadow-[inset_0_1px_1px_#FFFFFF,0_4px_10px_-4px_rgba(17,17,17,0.16)]",
    D: "bg-[#FFF1EB] text-[#C2410C] border-[#FDBA74]",
    F: "bg-[#FEF2F2] text-[#DC2626] border-[#FCA5A5]",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center justify-center rounded-[14px] border-[1.5px] font-black font-display shrink-0 select-none",
        size === "lg" ? "w-13 h-13 text-2xl" : "w-10 h-10 text-lg",
        palette[grade]
      )}
      aria-label={`AI 추천 종합 등급 ${grade}`}
    >
      {grade}
    </span>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="min-h-[240px] flex flex-col items-center justify-center text-center p-8 rounded-[20px] border-[1.5px] border-dashed border-[#C7CEDD] bg-white shadow-[0_8px_24px_-16px_rgba(17,17,17,0.08)]">
      <Chrome3DSearchEmpty size={68} className="mb-3" />
      <h3 className="text-lg font-extrabold text-[#111111] mb-1.5">{title}</h3>
      <p className="text-sm text-[#52525B] max-w-md mb-5 leading-relaxed">{description}</p>
      {action}
    </div>
  );
}

export function ErrorCard({
  title,
  message,
  onRetry,
}: {
  title: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="p-5 rounded-[16px] border-[1.5px] border-[#FECACA] bg-[#FEF2F2] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
    >
      <div className="flex items-start gap-3">
        <AlertCircle className="h-5 w-5 text-[#DC2626] shrink-0 mt-0.5" aria-hidden="true" />
        <div>
          <h3 className="text-sm font-bold text-[#111111]">{title}</h3>
          <p className="text-[13px] text-[#52525B] mt-0.5">{message}</p>
        </div>
      </div>
      {onRetry && (
        <Button variant="danger" size="sm" onClick={onRetry}>
          다시 시도
        </Button>
      )}
    </div>
  );
}

export function SkeletonBox({ className }: { className?: string }) {
  return <div className={cn("rounded-[14px] skeleton-shimmer", className)} aria-hidden="true" />;
}
