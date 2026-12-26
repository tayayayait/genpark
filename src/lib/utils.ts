import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function sanitizeSearchQuery(raw: string): string {
  return raw
    .replace(/[<>"'`]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 50);
}

/**
 * Selects the grammatically correct Korean particle (조사) based on final consonant (받침).
 */
export function withJosa(
  word: string,
  pair: "은/는" | "이/가" | "을/를" | "과/와"
): string {
  const [withBatchim, withoutBatchim] = pair.split("/") as [string, string];
  const trimmed = word.trim();
  if (!trimmed) return word;
  const lastChar = trimmed[trimmed.length - 1];
  const code = lastChar.charCodeAt(0);

  let hasBatchim = false;
  if (code >= 0xac00 && code <= 0xd7a3) {
    hasBatchim = (code - 0xac00) % 28 !== 0;
  } else if (/[0-9]/.test(lastChar)) {
    hasBatchim = ["0", "1", "3", "6", "7", "8"].includes(lastChar);
  } else if (/[a-zA-Z]/.test(lastChar)) {
    hasBatchim = /[lmnrLMNR]/.test(lastChar);
  }
  return `${word}${hasBatchim ? withBatchim : withoutBatchim}`;
}

/**
 * Cleans raw Markdown formatting from external AI responses into clean, readable plain text
 * without executing or rendering HTML.
 */
export function cleanMarkdownForDisplay(raw: string): string {
  if (!raw) return "";
  return raw
    // Convert markdown links [label](https://...) -> label
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, "$1")
    // Strip parenthesized bare URLs like (https://...)
    .replace(/\(\s*https?:\/\/[^)\s]+\s*\)/g, "")
    // Remove numeric reference brackets like [1] [2]
    .replace(/\[\d+\]/g, "")
    // Strip bold / italic markers (**text**, __text__)
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    // Unescape markdown-escaped characters like \~ or \-
    .replace(/\\([~_*()-])/g, "$1")
    // Normalize markdown heading prefixes
    .replace(/^\s{0,3}#{1,6}\s+/gm, "")
    // Normalize bullet list markers into clean middle-dot bullets
    .replace(/^\s*[-*•]\s+/gm, "• ")
    // Remove leftover stray asterisks around words
    .replace(/(^|\s)\*([^*\n]+)\*(\s|$)/g, "$1$2$3")
    // Collapse excess blank lines
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

/**
 * RFC 3492 Punycode decoder for displaying readable Korean IDN domains (e.g. xn--... -> 한글 도메인).
 */
function decodePunycodeLabel(input: string): string {
  const base = 36;
  const tMin = 1;
  const tMax = 26;
  const skew = 38;
  const damp = 700;
  const initialBias = 72;
  const initialN = 128;

  const adapt = (delta: number, numPoints: number, firstTime: boolean): number => {
    let d = firstTime ? Math.floor(delta / damp) : delta >> 1;
    d += Math.floor(d / numPoints);
    let k = 0;
    while (d > ((base - tMin) * tMax) >> 1) {
      d = Math.floor(d / (base - tMin));
      k += base;
    }
    return Math.floor(k + ((base - tMin + 1) * d) / (d + skew));
  };

  const basicToDigit = (codePoint: number): number => {
    if (codePoint - 48 < 10) return codePoint - 22;
    if (codePoint - 65 < 26) return codePoint - 65;
    if (codePoint - 97 < 26) return codePoint - 97;
    return base;
  };

  try {
    const output: number[] = [];
    const basic = input.lastIndexOf("-");
    let index = 0;
    let n = initialN;
    let bias = initialBias;

    if (basic > 0) {
      for (let j = 0; j < basic; j++) {
        output.push(input.charCodeAt(j));
      }
    }

    let i = basic > 0 ? basic + 1 : 0;
    while (i < input.length) {
      const oldi = index;
      let w = 1;
      for (let k = base; ; k += base) {
        if (i >= input.length) return `xn--${input}`;
        const digit = basicToDigit(input.charCodeAt(i++));
        if (digit >= base) return `xn--${input}`;
        index += digit * w;
        const t = k <= bias ? tMin : k >= bias + tMax ? tMax : k - bias;
        if (digit < t) break;
        w *= base - t;
      }
      const outLen = output.length + 1;
      bias = adapt(index - oldi, outLen, oldi === 0);
      n += Math.floor(index / outLen);
      index %= outLen;
      output.splice(index++, 0, n);
    }

    return String.fromCodePoint(...output);
  } catch {
    return `xn--${input}`;
  }
}

export function formatDomainDisplay(domain: string): string {
  if (!domain) return "";
  const cleaned = domain.replace(/^www\./i, "").trim();
  if (!cleaned.toLowerCase().includes("xn--")) return cleaned;
  return cleaned
    .split(".")
    .map((label) =>
      label.toLowerCase().startsWith("xn--")
        ? decodePunycodeLabel(label.slice(4))
        : label
    )
    .join(".");
}

export function formatDelta(delta: number | null): {
  label: string;
  direction: "up" | "down" | "flat" | "new";
} {
  if (delta === null) return { label: "신규", direction: "new" };
  if (delta > 0) return { label: `▲ ${delta}`, direction: "up" };
  if (delta < 0) return { label: `▼ ${Math.abs(delta)}`, direction: "down" };
  return { label: "순위 유지", direction: "flat" };
}

export function formatPercent(value: number, digits = 1): string {
  if (!Number.isFinite(value)) return "0.0%";
  return `${value.toFixed(digits)}%`;
}

export function formatRank(rank: number | null): string {
  if (rank === null || rank <= 0) return "순위권 외";
  return `#${rank}`;
}
