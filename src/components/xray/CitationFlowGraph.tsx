"use client";

import React, { useMemo, useState } from "react";
import {
  Background,
  Controls,
  Edge,
  Handle,
  MarkerType,
  Node,
  Position,
  ReactFlow,
  type NodeProps,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { ExternalLink, Network, Table as TableIcon } from "lucide-react";
import type { AiEngineId, CitationChannel, EngineRankMetric } from "@/domain/types";
import { CHANNEL_META } from "@/domain/types";
import {
  CHANNEL_LIGHT_STYLE,
  ChannelBadge,
  ENGINE_FRIENDLY_NAME,
  ENGINE_LIGHT_COLOR,
} from "@/components/ui/primitives";
import { cleanMarkdownForDisplay, cn, formatDomainDisplay } from "@/lib/utils";

interface CustomNodeData extends Record<string, unknown> {
  kind: "engine" | "excerpt" | "domain";
  title: string;
  subtitle: string;
  badgeText?: string;
  accentColor: string;
  engineId?: AiEngineId;
  channel?: CitationChannel;
  dimmed?: boolean;
  selected?: boolean;
}

function XRayFlowNode({ data }: NodeProps<Node<CustomNodeData>>) {
  return (
    <div
      className={cn(
        "rounded-[14px] px-3.5 py-3 border-[1.5px] transition-all duration-150 bg-white text-left shadow-[0_6px_16px_-10px_rgba(17,17,17,0.18)]",
        data.kind === "engine" && "w-[196px]",
        data.kind === "excerpt" && "w-[324px]",
        data.kind === "domain" && "w-[214px]",
        data.selected
          ? "ring-2 ring-[#0038FF] bg-[#F5F8FF]"
          : "hover:border-[#0038FF]",
        data.dimmed ? "opacity-30" : "opacity-100"
      )}
      style={{
        borderColor: data.selected ? "#0038FF" : `${data.accentColor}66`,
      }}
    >
      {data.kind !== "engine" && (
        <Handle
          type="target"
          position={Position.Left}
          className="!w-2.5 !h-2.5 !bg-[#0038FF] !border-2 !border-white"
        />
      )}

      <div className="flex items-center justify-between gap-2 mb-1.5">
        <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#111111] truncate">
          <span
            className="w-2.5 h-2.5 rounded-full shrink-0"
            style={{ backgroundColor: data.accentColor }}
          />
          {data.title}
        </span>
        {data.badgeText && (
          <span
            className="text-[11px] font-mono-code font-bold px-1.5 py-0.5 rounded-md shrink-0 tabular-nums"
            style={{
              backgroundColor: `${data.accentColor}1A`,
              color: data.accentColor,
            }}
          >
            {data.badgeText}
          </span>
        )}
      </div>
      <p
        className={cn(
          "text-[12px] text-[#3F4450] leading-[1.5] font-medium whitespace-normal break-keep",
          data.kind === "domain" && "text-[11.5px]"
        )}
      >
        {data.subtitle}
      </p>

      {data.kind !== "domain" && (
        <Handle
          type="source"
          position={Position.Right}
          className="!w-2.5 !h-2.5 !bg-[#FF4D00] !border-2 !border-white"
        />
      )}
    </div>
  );
}

const nodeTypes = { xray: XRayFlowNode };

export function CitationFlowGraph({
  engines,
  selectedEngine,
  onSelectEngine,
}: {
  engines: EngineRankMetric[];
  selectedEngine: AiEngineId;
  onSelectEngine: (engine: AiEngineId) => void;
}) {
  const [engineFilter, setEngineFilter] = useState<AiEngineId | "all">("all");
  const [channelFilter, setChannelFilter] = useState<CitationChannel | "all">("all");
  const [viewMode, setViewMode] = useState<"graph" | "table">("graph");
  const [activeNodeId, setActiveNodeId] = useState<string | null>(null);

  const visibleEngines = useMemo(() => {
    const active = engines.filter((e) => e.available);
    if (engineFilter === "all") return active;
    return active.filter((e) => e.engine === engineFilter);
  }, [engines, engineFilter]);

  const { nodes, edges, domainRows } = useMemo(() => {
    const domainAgg = new Map<
      string,
      {
        domain: string;
        channel: CitationChannel;
        count: number;
        engines: Set<AiEngineId>;
        sampleUrl: string;
      }
    >();

    for (const eng of visibleEngines) {
      for (const cit of eng.citations) {
        if (!cit.domain || cit.domain === "genrank.com") continue;
        if (channelFilter !== "all" && cit.channel !== channelFilter) continue;
        const prev = domainAgg.get(cit.domain) || {
          domain: cit.domain,
          channel: cit.channel,
          count: 0,
          engines: new Set<AiEngineId>(),
          sampleUrl: cit.url,
        };
        prev.count += cit.count || 1;
        prev.engines.add(eng.engine);
        domainAgg.set(cit.domain, prev);
      }
    }

    const topDomains = Array.from(domainAgg.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 9);

    const rawEdges: Edge[] = [];
    visibleEngines.forEach((eng) => {
      const eId = `eng-${eng.engine}`;
      const exId = `ex-${eng.engine}`;
      rawEdges.push({
        id: `${eId}->${exId}`,
        source: eId,
        target: exId,
        type: "smoothstep",
      });
      topDomains.forEach((dom) => {
        if (dom.engines.has(eng.engine)) {
          rawEdges.push({
            id: `${exId}->dom-${dom.domain}`,
            source: exId,
            target: `dom-${dom.domain}`,
            type: "smoothstep",
          });
        }
      });
    });

    const connected = new Set<string>();
    if (activeNodeId) {
      connected.add(activeNodeId);
      for (let hop = 0; hop < 2; hop++) {
        for (const ed of rawEdges) {
          if (connected.has(ed.source)) connected.add(ed.target);
          if (connected.has(ed.target)) connected.add(ed.source);
        }
      }
    }

    const builtNodes: Node<CustomNodeData>[] = [];
    visibleEngines.forEach((eng, idx) => {
      const color = ENGINE_LIGHT_COLOR[eng.engine];
      const y = 40 + idx * 124;
      const eId = `eng-${eng.engine}`;
      const exId = `ex-${eng.engine}`;
      const cleanExcerpt = cleanMarkdownForDisplay(
        eng.evidenceExcerpt.replace(/^\[요약 데이터\]\s*/, "")
      );

      builtNodes.push({
        id: eId,
        type: "xray",
        position: { x: 16, y: y + 12 },
        data: {
          kind: "engine",
          title: ENGINE_FRIENDLY_NAME[eng.engine],
          subtitle: `4주 추천률 ${eng.mentionRate}% (${eng.mentions}/${eng.trials}회)`,
          badgeText: eng.rank ? `${eng.rank}위` : `${eng.mentionRate}%`,
          accentColor: color,
          engineId: eng.engine,
          selected: activeNodeId === eId || (!activeNodeId && selectedEngine === eng.engine),
          dimmed: Boolean(activeNodeId && !connected.has(eId)),
        },
      });

      builtNodes.push({
        id: exId,
        type: "xray",
        position: { x: 256, y },
        data: {
          kind: "excerpt",
          title: "AI 추천 이유 요약",
          subtitle: cleanExcerpt,
          badgeText: eng.answerText.startsWith("[요약 데이터]") ? "집계" : "발췌",
          accentColor: color,
          engineId: eng.engine,
          selected: activeNodeId === exId,
          dimmed: Boolean(activeNodeId && !connected.has(exId)),
        },
      });
    });

    topDomains.forEach((dom, idx) => {
      const chStyle = CHANNEL_LIGHT_STYLE[dom.channel];
      const chMeta = CHANNEL_META[dom.channel];
      const dId = `dom-${dom.domain}`;
      builtNodes.push({
        id: dId,
        type: "xray",
        position: { x: 626, y: 36 + idx * 80 },
        data: {
          kind: "domain",
          title: formatDomainDisplay(dom.domain),
          subtitle: `${chMeta.label} · ${dom.engines.size}개 AI 참고`,
          badgeText: `${dom.count}회`,
          accentColor: chStyle.bar,
          channel: dom.channel,
          selected: activeNodeId === dId,
          dimmed: Boolean(activeNodeId && !connected.has(dId)),
        },
      });
    });

    const styledEdges: Edge[] = rawEdges.map((ed) => {
      const isActive =
        !activeNodeId || (connected.has(ed.source) && connected.has(ed.target));
      const engMatch = ed.source.replace("eng-", "").replace("ex-", "") as AiEngineId;
      const color = ENGINE_LIGHT_COLOR[engMatch] || "#0038FF";
      return {
        ...ed,
        animated: Boolean(activeNodeId && isActive),
        style: {
          stroke: isActive ? color : "#CBD5E1",
          strokeWidth: activeNodeId && isActive ? 2.6 : 1.6,
          opacity: isActive ? 0.9 : 0.25,
        },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          width: 12,
          height: 12,
          color: isActive ? color : "#CBD5E1",
        },
      };
    });

    return { nodes: builtNodes, edges: styledEdges, domainRows: topDomains };
  }, [visibleEngines, channelFilter, activeNodeId, selectedEngine]);

  return (
    <div className="flex flex-col h-full">
      {/* Toolbar */}
      <div className="px-4 py-3 bg-[#FAF9F6] border-b border-[#E6E8EF] flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-extrabold text-[#111111] mr-1">
            AI 추천 근거 흐름도
          </span>
          {(["all", "chatgpt", "naver", "claude", "gemini", "google_aio", "naver_tab"] as const).map(
            (id) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setEngineFilter(id);
                  setActiveNodeId(null);
                  if (id !== "all") onSelectEngine(id);
                }}
                className={cn(
                  "h-8 px-3 rounded-full text-xs font-bold transition-colors cursor-pointer",
                  engineFilter === id
                    ? "bg-[#0038FF] text-white shadow-sm"
                    : "bg-white border border-[#D4D8E2] text-[#3F4450] hover:border-[#0038FF] hover:text-[#0038FF]"
                )}
              >
                {id === "all" ? "전체 AI (6)" : ENGINE_FRIENDLY_NAME[id]}
              </button>
            )
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <select
            aria-label="출처 채널 필터"
            value={channelFilter}
            onChange={(e) => setChannelFilter(e.target.value as CitationChannel | "all")}
            className="h-8 px-2.5 rounded-[8px] bg-white border border-[#D4D8E2] text-xs font-semibold text-[#111111]"
          >
            <option value="all">모든 출처 유형</option>
            {(Object.keys(CHANNEL_META) as CitationChannel[]).map((ch) => (
              <option key={ch} value={ch}>
                {CHANNEL_META[ch].label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setViewMode((v) => (v === "graph" ? "table" : "graph"))}
            aria-label={viewMode === "graph" ? "표로 전환" : "흐름도로 전환"}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-[8px] bg-white border border-[#D4D8E2] text-xs font-bold text-[#111111] hover:border-[#0038FF] hover:text-[#0038FF] cursor-pointer"
          >
            {viewMode === "graph" ? (
              <>
                <TableIcon className="w-3.5 h-3.5" aria-hidden="true" />
                <span>표로 보기</span>
              </>
            ) : (
              <>
                <Network className="w-3.5 h-3.5" aria-hidden="true" />
                <span>흐름도 보기</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Desktop React Flow Canvas / Mobile Accordion & Accessible Table */}
      {viewMode === "graph" ? (
        <>
          <div
            className={cn(
              "hidden md:block relative w-full bg-[#FAF9F6]",
              visibleEngines.length > 4 ? "h-[740px]" : "h-[560px]"
            )}
          >
            <div className="absolute top-3 left-5 right-28 z-10 grid grid-cols-12 items-center text-[11px] font-extrabold text-[#52525B] pointer-events-none">
              <div className="col-span-3">
                <span className="px-2.5 py-1 rounded-full bg-white/95 border border-[#E2E5EE]">
                  ① AI 서비스 (클릭)
                </span>
              </div>
              <div className="col-span-5 text-center">
                <span className="px-2.5 py-1 rounded-full bg-white/95 border border-[#E2E5EE]">
                  ② 답변 내 추천 이유
                </span>
              </div>
              <div className="col-span-4 text-right">
                <span className="px-2.5 py-1 rounded-full bg-white/95 border border-[#E2E5EE]">
                  ③ 참고한 사이트
                </span>
              </div>
            </div>
            {activeNodeId && (
              <button
                type="button"
                onClick={() => setActiveNodeId(null)}
                className="absolute top-3 right-4 z-10 h-8 px-3 rounded-full bg-[#111111] text-white text-xs font-bold cursor-pointer shadow-md"
              >
                선택 초기화
              </button>
            )}
            <ReactFlow
              nodes={nodes}
              edges={edges}
              nodeTypes={nodeTypes}
              fitView
              fitViewOptions={{ padding: 0.12 }}
              minZoom={0.55}
              maxZoom={1.5}
              nodesDraggable={false}
              nodesConnectable={false}
              onNodeClick={(_, node) => {
                setActiveNodeId((prev) => (prev === node.id ? null : node.id));
                const d = node.data as CustomNodeData;
                if (d.engineId) {
                  onSelectEngine(d.engineId);
                }
              }}
              onPaneClick={() => setActiveNodeId(null)}
              proOptions={{ hideAttribution: true }}
            >
              <Background color="#CBD5E1" gap={22} size={1.2} />
              <Controls showInteractive={false} />
            </ReactFlow>
          </div>

          {/* Mobile-native Vertical Causal Cards (< 768px) */}
          <div className="md:hidden p-4 space-y-3 bg-[#FAF9F6]">
            {visibleEngines.map((eng) => {
              const color = ENGINE_LIGHT_COLOR[eng.engine];
              const cleanExcerpt = cleanMarkdownForDisplay(
                eng.evidenceExcerpt.replace(/^\[요약 데이터\]\s*/, "")
              );
              return (
                <button
                  key={eng.engine}
                  type="button"
                  onClick={() => onSelectEngine(eng.engine)}
                  className={cn(
                    "w-full text-left p-4 rounded-[14px] bg-white border-[1.5px] space-y-2 transition-colors cursor-pointer",
                    selectedEngine === eng.engine
                      ? "border-[#0038FF] ring-2 ring-[#EDF1FF]"
                      : "border-[#E2E5EE]"
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-extrabold text-[#111111] flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-full"
                        style={{ backgroundColor: color }}
                      />
                      {ENGINE_FRIENDLY_NAME[eng.engine]}
                    </span>
                    <span className="font-mono-code text-xs font-extrabold text-[#0038FF] tabular-nums whitespace-nowrap">
                      {eng.rank ? `${eng.rank}위 · ` : ""}
                      {eng.mentionRate}%
                    </span>
                  </div>
                  <p className="text-xs text-[#3F4450] leading-relaxed">{cleanExcerpt}</p>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {eng.citations.slice(0, 3).map((c) => (
                      <span
                        key={c.url + c.domain}
                        className="text-[11px] font-mono-code font-semibold px-2 py-0.5 rounded-md bg-[#F3F4F8] text-[#3F4450]"
                      >
                        {formatDomainDisplay(c.domain)}
                      </span>
                    ))}
                  </div>
                </button>
              );
            })}
          </div>
        </>
      ) : (
        <div className="p-4 overflow-x-auto max-h-[520px] overflow-y-auto bg-white">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#E2E5EE] text-xs font-bold text-[#5C6370]">
                <th className="py-2.5 px-3">참고 사이트</th>
                <th className="py-2.5 px-3">출처 유형</th>
                <th className="py-2.5 px-3 text-right">참고 횟수</th>
                <th className="py-2.5 px-3">참고한 AI</th>
              </tr>
            </thead>
            <tbody>
              {domainRows.map((row) => (
                <tr
                  key={row.domain}
                  className="border-b border-[#F1F2F6] hover:bg-[#F5F8FF]"
                >
                  <td className="py-3 px-3 font-mono-code text-xs font-bold text-[#111111]">
                    <a
                      href={row.sampleUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 hover:text-[#0038FF]"
                    >
                      {formatDomainDisplay(row.domain)}
                      <ExternalLink className="w-3 h-3 text-[#5C6370]" aria-hidden="true" />
                    </a>
                  </td>
                  <td className="py-3 px-3">
                    <ChannelBadge channel={row.channel} short />
                  </td>
                  <td className="py-3 px-3 text-right font-mono-code font-bold tabular-nums text-[#111111]">
                    {row.count}회
                  </td>
                  <td className="py-3 px-3 text-xs font-medium text-[#3F4450]">
                    {Array.from(row.engines)
                      .map((id) => ENGINE_FRIENDLY_NAME[id])
                      .join(", ")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
