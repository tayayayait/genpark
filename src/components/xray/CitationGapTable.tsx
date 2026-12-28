"use client";

import React, { useMemo, useState } from "react";
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  type SortingState,
  useReactTable,
} from "@tanstack/react-table";
import { ArrowUpDown, Download, ExternalLink, Search } from "lucide-react";
import type { CitationChannel, CitationGapItem } from "@/domain/types";
import { CHANNEL_META } from "@/domain/types";
import { Button, ChannelBadge } from "@/components/ui/primitives";
import { cn, formatDomainDisplay } from "@/lib/utils";

const columnHelper = createColumnHelper<CitationGapItem>();

export function CitationGapTable({
  gaps,
  brand,
  competitorBrand,
}: {
  gaps: CitationGapItem[];
  brand: string;
  competitorBrand: string;
}) {
  const [sorting, setSorting] = useState<SortingState>([
    { id: "gapImpactScore", desc: true },
  ]);
  const [channelFilter, setChannelFilter] = useState<CitationChannel | "all">("all");
  const [search, setSearch] = useState("");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return gaps.filter((item) => {
      if (channelFilter !== "all" && item.channel !== channelFilter) return false;
      const decoded = formatDomainDisplay(item.domain).toLowerCase();
      if (q && !item.domain.toLowerCase().includes(q) && !decoded.includes(q)) return false;
      return true;
    });
  }, [gaps, channelFilter, search]);

  const columns = useMemo(
    () => [
      columnHelper.accessor("domain", {
        header: "참고 사이트",
        cell: (info) => (
          <a
            href={info.row.original.sampleUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 font-mono-code text-xs font-bold text-[#111111] hover:text-[#0038FF]"
          >
            <span className="truncate max-w-[190px]">{formatDomainDisplay(info.getValue())}</span>
            <ExternalLink className="w-3 h-3 text-[#5C6370] shrink-0" aria-hidden="true" />
          </a>
        ),
      }),
      columnHelper.accessor("channel", {
        header: "채널",
        cell: (info) => <ChannelBadge channel={info.getValue()} short />,
      }),
      columnHelper.accessor("competitorCount", {
        header: `${competitorBrand} 참고`,
        cell: (info) => (
          <span className="font-mono-code tabular-nums text-xs text-[#FF4D00] font-extrabold">
            {info.getValue()}회
          </span>
        ),
      }),
      columnHelper.accessor("myCount", {
        header: `${brand} 참고`,
        cell: (info) => (
          <span className="font-mono-code tabular-nums text-xs text-[#52525B] font-semibold">
            {info.getValue() ? `${info.getValue()}회` : "목록에 없음"}
          </span>
        ),
      }),
      columnHelper.accessor("gapImpactScore", {
        header: "중요도",
        cell: (info) => {
          const val = info.getValue();
          return (
            <div className="flex items-center justify-end gap-2">
              <div className="w-16 h-2 rounded-full bg-[#ECEEF4] overflow-hidden">
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${val}%`,
                    backgroundColor: val >= 70 ? "#FF4D00" : val >= 45 ? "#FFD400" : "#0038FF",
                  }}
                />
              </div>
              <span className="font-mono-code tabular-nums text-xs font-extrabold text-[#111111] w-7 text-right">
                {val}
              </span>
            </div>
          );
        },
      }),
    ],
    [brand, competitorBrand]
  );

  const table = useReactTable({
    data: filtered,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: { pagination: { pageSize: 8 } },
  });

  const handleDownloadCsv = () => {
    const header = ["domain", "channel", "competitor_count", "my_count", "gap_impact", "engines"];
    const rows = filtered.map((g) => [
      formatDomainDisplay(g.domain),
      g.channel,
      g.competitorCount,
      g.myCount || "",
      g.gapImpactScore,
      g.engines.join("|"),
    ]);
    const csv = [header, ...rows].map((r) => r.join(",")).join("\n");
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `citeray-citation-gap-${brand}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (gaps.length === 0) {
    return (
      <div className="p-8 text-center rounded-[16px] border-[1.5px] border-dashed border-[#D4D8E2] bg-[#FAF9F6]">
        <h3 className="text-base font-extrabold text-[#111111]">
          표시할 인용 차이가 없습니다
        </h3>
        <p className="text-xs text-[#3F4450] mt-1 font-medium">
          같은 측정 주에 두 브랜드의 출처가 모두 있고 비교 브랜드의 인용 횟수가 더 많은 경우에 표시합니다.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {(["all", "blog", "media", "commerce", "community", "wiki", "official"] as const).map(
            (ch) => (
              <button
                key={ch}
                type="button"
                onClick={() => setChannelFilter(ch)}
                className={cn(
                  "h-8 px-3 rounded-full text-xs font-bold cursor-pointer transition-colors",
                  channelFilter === ch
                    ? "bg-[#111111] text-white"
                    : "bg-[#F3F4F8] text-[#3F4450] hover:bg-[#E6E9F2] hover:text-[#111111]"
                )}
              >
                {ch === "all" ? `전체 (${gaps.length})` : CHANNEL_META[ch].shortLabel}
              </button>
            )
          )}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <Search
              className="w-3.5 h-3.5 text-[#5C6370] absolute left-2.5 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="사이트 이름 검색..."
              aria-label="참고 사이트 검색"
              className="h-9 pl-8 pr-2.5 w-[165px] rounded-[10px] bg-white border-[1.5px] border-[#D4D8E2] text-xs font-medium text-[#111111] placeholder:text-[#7C8391]"
            />
          </div>
          <Button variant="secondary" size="sm" onClick={handleDownloadCsv}>
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            CSV 저장
          </Button>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-[14px] border border-[#E2E5EE] bg-white">
        <table className="w-full border-collapse text-sm max-md:block">
          <thead className="bg-[#FAF9F6] md:sticky top-0 z-10 max-md:block">
            {table.getHeaderGroups().map((hg) => (
              <tr key={hg.id} className="border-b border-[#E2E5EE] max-md:flex max-md:flex-wrap max-md:items-center">
                {hg.headers.map((header) => {
                  const isNumeric = ["competitorCount", "myCount", "gapImpactScore"].includes(
                    header.column.id
                  );
                  return (
                    <th
                      key={header.id}
                      aria-sort={
                        header.column.getIsSorted() === "asc"
                          ? "ascending"
                          : header.column.getIsSorted() === "desc"
                            ? "descending"
                            : "none"
                      }
                      className={cn(
                        "h-10 px-3.5 text-xs font-extrabold text-[#52525B] max-md:px-2 max-md:flex max-md:items-center",
                        isNumeric ? "text-right" : "text-left"
                      )}
                    >
                      {header.column.getCanSort() ? (
                        <button
                          type="button"
                          onClick={header.column.getToggleSortingHandler()}
                          className={cn(
                            "inline-flex items-center gap-1 hover:text-[#0038FF] cursor-pointer",
                            isNumeric && "flex-row-reverse"
                          )}
                        >
                          {flexRender(header.column.columnDef.header, header.getContext())}
                          <ArrowUpDown className="w-3 h-3" aria-hidden="true" />
                        </button>
                      ) : (
                        flexRender(header.column.columnDef.header, header.getContext())
                      )}
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody className="max-md:block">
            {table.getRowModel().rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-8 text-center text-xs font-medium text-[#5C6370]">
                  선택한 조건에 맞는 사이트가 없습니다.{" "}
                  <button
                    type="button"
                    onClick={() => {
                      setChannelFilter("all");
                      setSearch("");
                    }}
                    className="text-[#0038FF] font-bold underline ml-1 cursor-pointer"
                  >
                    필터 초기화
                  </button>
                </td>
              </tr>
            ) : (
              table.getRowModel().rows.map((row) => (
                <tr
                  key={row.id}
                  className="md:h-11 max-md:grid max-md:py-2 border-b border-[#E2E5EE] hover:bg-[#F5F8FF] transition-colors"
                >
                  {row.getVisibleCells().map((cell) => {
                    const isNumeric = ["competitorCount", "myCount", "gapImpactScore"].includes(
                      cell.column.id
                    );
                    return (
                      <td
                        key={cell.id}
                        className={cn("px-3.5 py-2 max-md:flex max-md:items-center max-md:justify-between max-md:gap-2 max-md:py-1.5", isNumeric ? "text-right" : "text-left")}
                      >
                        <span className="md:hidden text-xs font-semibold text-[#5C6370] text-left">
                          {String(cell.column.columnDef.header)}
                        </span>
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    );
                  })}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      <div className="flex items-center justify-between text-xs font-semibold text-[#5C6370] tabular-nums">
        <span>
          총 {filtered.length}곳 중{" "}
          {filtered.length === 0 ? 0 : table.getState().pagination.pageIndex * 8 + 1}–
          {Math.min(filtered.length, (table.getState().pagination.pageIndex + 1) * 8)} 표시
        </span>
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            disabled={!table.getCanPreviousPage()}
            onClick={() => table.previousPage()}
          >
            이전
          </Button>
          <span className="font-mono-code font-bold text-[#111111]">
            {table.getState().pagination.pageIndex + 1} / {Math.max(1, table.getPageCount())}
          </span>
          <Button
            variant="secondary"
            size="sm"
            disabled={!table.getCanNextPage()}
            onClick={() => table.nextPage()}
          >
            다음
          </Button>
        </div>
      </div>
    </div>
  );
}
