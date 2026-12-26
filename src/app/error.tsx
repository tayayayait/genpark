"use client";

import React from "react";
import Link from "next/link";
import { Home, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/primitives";
import { Chrome3DSearchEmpty } from "@/components/ui/Chrome3DIcons";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="max-w-[680px] mx-auto px-4 py-20 text-center space-y-5">
      <div className="flex justify-center">
        <Chrome3DSearchEmpty size={76} />
      </div>
      <h1 className="text-2xl sm:text-3xl font-black font-display text-[#111111]">
        화면을 불러오는 중 잠시 문제가 생겼습니다
      </h1>
      <p className="text-sm text-[#52525B] font-medium">
        일시적인 네트워크 지연이나 데이터 로딩 오류일 수 있습니다. 아래 버튼을 눌러 다시 시도해
        주세요.
      </p>
      {error.digest && (
        <p className="font-mono-code text-xs text-[#5C6370]">참고 코드: {error.digest}</p>
      )}
      <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
        <Button variant="primary" size="lg" onClick={reset}>
          <RefreshCw className="w-4 h-4" aria-hidden="true" />
          다시 불러오기
        </Button>
        <Link
          href="/"
          className="inline-flex items-center gap-2 h-12 px-5 rounded-[12px] bg-white border-[1.5px] border-[#D4D8E2] text-sm font-bold text-[#111111] hover:border-[#0038FF] hover:text-[#0038FF]"
        >
          <Home className="w-4 h-4" aria-hidden="true" />
          홈으로 이동
        </Link>
      </div>
    </div>
  );
}
