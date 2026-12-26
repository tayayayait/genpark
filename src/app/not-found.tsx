import Link from "next/link";
import { ScanSearch } from "lucide-react";
import { Chrome3DSearchEmpty } from "@/components/ui/Chrome3DIcons";

export default function NotFound() {
  return (
    <div className="max-w-[680px] mx-auto px-4 py-24 text-center space-y-5">
      <div className="flex justify-center">
        <Chrome3DSearchEmpty size={76} />
      </div>
      <p className="inline-flex px-3 py-1 rounded-full bg-[#EDF1FF] font-mono-code text-xs font-extrabold text-[#0038FF]">
        404 PAGE NOT FOUND
      </p>
      <h1 className="text-3xl font-black font-display text-[#111111]">
        요청하신 페이지를 찾을 수 없습니다
      </h1>
      <p className="text-sm text-[#52525B] font-medium">
        주소가 변경되었거나 존재하지 않는 화면입니다. 홈 또는 브랜드 AI 추천 분석 화면으로 이동해
        주세요.
      </p>
      <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
        <Link
          href="/xray?brand=%ED%86%A0%EC%8A%A4"
          className="inline-flex items-center gap-2 h-11 px-5 rounded-[12px] glossy-btn-orange font-bold text-sm"
        >
          <ScanSearch className="w-4 h-4" aria-hidden="true" />
          AI 추천 분석 시작
        </Link>
        <Link
          href="/"
          className="inline-flex items-center h-11 px-5 rounded-[12px] bg-white border-[1.5px] border-[#D4D8E2] text-sm font-bold text-[#111111] hover:border-[#0038FF] hover:text-[#0038FF]"
        >
          홈으로 돌아가기
        </Link>
      </div>
    </div>
  );
}
