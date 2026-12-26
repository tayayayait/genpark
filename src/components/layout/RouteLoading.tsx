import { SkeletonBox } from "@/components/ui/primitives";

export default function RouteLoading() {
  return (
    <div role="status" className="mx-auto min-h-[calc(100svh-66px)] w-full max-w-[1380px] space-y-5 px-4 py-8 sm:px-6 xl:px-8">
      <span className="sr-only">화면을 불러오는 중입니다.</span>
      <SkeletonBox className="h-8 w-52" />
      <SkeletonBox className="h-14 w-full" />
      <div className="grid gap-5 lg:grid-cols-2">
        <SkeletonBox className="h-64" />
        <SkeletonBox className="h-64" />
      </div>
    </div>
  );
}
