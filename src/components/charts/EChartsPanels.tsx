"use client";

import React, { useEffect, useRef } from "react";
import * as echarts from "echarts/core";
import type { EChartsOption } from "echarts";
import { BarChart, CustomChart, LineChart } from "echarts/charts";
import { GridComponent, TooltipComponent } from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";
import type { EngineRankMetric } from "@/domain/types";
import { ENGINE_FRIENDLY_NAME, ENGINE_LIGHT_COLOR } from "@/components/ui/primitives";

echarts.use([BarChart, CustomChart, LineChart, GridComponent, TooltipComponent, CanvasRenderer]);

function useEChart(option: EChartsOption, deps: unknown[]) {
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!ref.current) return;
    const chart = echarts.init(ref.current, undefined, { renderer: "canvas" });
    chart.setOption(option);

    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (Math.round(width) !== chart.getWidth() || Math.round(height) !== chart.getHeight()) {
        chart.resize();
      }
    });
    observer.observe(ref.current);

    return () => {
      observer.disconnect();
      chart.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return ref;
}

/**
 * Light Studio Wilson Score 95% Confidence Interval Error-Bar + Mention Rate Chart.
 */
export function ConfidenceIntervalChart({
  engines,
  brand,
}: {
  engines: EngineRankMetric[];
  brand: string;
}) {
  const active = engines.filter((e) => e.available);
  const labels = active.map((e) => ENGINE_FRIENDLY_NAME[e.engine]);
  const rates = active.map((e) => ({
    value: e.mentionRate,
    itemStyle: { color: ENGINE_LIGHT_COLOR[e.engine] },
  }));
  const errorData = active.map((e, idx) => [idx, e.ciLow, e.ciHigh]);

  const option: EChartsOption = {
    backgroundColor: "transparent",
    grid: { left: 108, right: 24, top: 20, bottom: 32 },
    tooltip: {
      trigger: "axis",
      backgroundColor: "#FFFFFF",
      borderColor: "#CFD5E2",
      borderWidth: 1.5,
      textStyle: { color: "#111111", fontSize: 12 },
      formatter: (params: unknown) => {
        const list = Array.isArray(params) ? params : [params];
        const idx = (list[0] as { dataIndex: number })?.dataIndex ?? 0;
        const eng = active[idx];
        if (!eng) return "";
        return `<div style="font-weight:800;margin-bottom:4px;color:#111111">${ENGINE_FRIENDLY_NAME[eng.engine]}</div>
          <div>4주 추천률: <b style="color:#0038FF">${eng.mentionRate}%</b> (${eng.mentions}/${eng.trials}회)</div>
          <div>95% 신뢰구간: <b>${eng.ciLow}% ~ ${eng.ciHigh}%</b></div>`;
      },
    },
    xAxis: {
      type: "value",
      min: 0,
      max: 100,
      axisLabel: { color: "#5C6370", fontSize: 11, fontWeight: 600, formatter: "{value}%" },
      splitLine: { lineStyle: { color: "#ECEEF4" } },
    },
    yAxis: {
      type: "category",
      data: labels,
      inverse: true,
      axisLabel: { color: "#111111", fontSize: 12, fontWeight: 700 },
      axisLine: { lineStyle: { color: "#D9DEE8" } },
    },
    series: [
      {
        name: "추천률",
        type: "bar",
        barWidth: 16,
        data: rates,
        itemStyle: { borderRadius: [0, 6, 6, 0] },
      },
      {
        name: "95% 신뢰 범위",
        type: "custom",
        renderItem: (_params, api) => {
          const yIndex = api.value(0) as number;
          const lowPoint = api.coord([api.value(1) as number, yIndex]);
          const highPoint = api.coord([api.value(2) as number, yIndex]);
          const cap = 6;
          return {
            type: "group",
            children: [
              {
                type: "line",
                shape: { x1: lowPoint[0], y1: lowPoint[1], x2: highPoint[0], y2: highPoint[1] },
                style: { stroke: "#111111", lineWidth: 2.2 },
              },
              {
                type: "line",
                shape: {
                  x1: lowPoint[0],
                  y1: lowPoint[1] - cap,
                  x2: lowPoint[0],
                  y2: lowPoint[1] + cap,
                },
                style: { stroke: "#111111", lineWidth: 2.2 },
              },
              {
                type: "line",
                shape: {
                  x1: highPoint[0],
                  y1: highPoint[1] - cap,
                  x2: highPoint[0],
                  y2: highPoint[1] + cap,
                },
                style: { stroke: "#111111", lineWidth: 2.2 },
              },
            ],
          };
        },
        data: errorData,
        z: 5,
      },
    ],
  };

  const ref = useEChart(option, [engines, brand]);
  const summaryLabel = `${brand}의 6개 AI 서비스별 추천률 및 95% 신뢰구간 차트: ${active
    .map((e) => `${ENGINE_FRIENDLY_NAME[e.engine]} ${e.mentionRate}%`)
    .join(", ")}`;

  return <div ref={ref} role="img" aria-label={summaryLabel} className="w-full h-[265px]" />;
}

/**
 * Weekly Rank Trajectory Chart (Light Studio Cobalt Blue).
 */
export function WeeklyRankChart({
  history,
  brand,
}: {
  history: Array<{ edition: string; rank: number | null; competitorRank: number | null }>;
  brand: string;
}) {
  const weeks = history.map((h) => h.edition.slice(5));
  const ranks = history.map((h) => h.rank);
  const maxRank = Math.max(5, ...ranks.filter((r): r is number => r !== null)) + 1;

  const option: EChartsOption = {
    backgroundColor: "transparent",
    grid: { left: 46, right: 20, top: 24, bottom: 32 },
    tooltip: {
      trigger: "axis",
      backgroundColor: "#FFFFFF",
      borderColor: "#CFD5E2",
      borderWidth: 1.5,
      textStyle: { color: "#111111", fontSize: 12 },
      valueFormatter: (val) => (val === null || val === undefined ? "미집계" : `${val}위`),
    },
    xAxis: {
      type: "category",
      data: weeks,
      axisLabel: { color: "#5C6370", fontSize: 11, fontWeight: 600 },
      axisLine: { lineStyle: { color: "#D9DEE8" } },
    },
    yAxis: {
      type: "value",
      inverse: true,
      min: 1,
      max: maxRank,
      minInterval: 1,
      axisLabel: { color: "#5C6370", fontSize: 11, fontWeight: 700, formatter: "{value}위" },
      splitLine: { lineStyle: { color: "#ECEEF4" } },
    },
    series: [
      {
        name: brand,
        type: "line",
        data: ranks,
        smooth: 0.25,
        symbolSize: 10,
        lineStyle: { width: 3.5, color: "#0038FF" },
        itemStyle: { color: "#FF4D00", borderColor: "#FFFFFF", borderWidth: 2.5 },
        areaStyle: {
          color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
            { offset: 0, color: "rgba(0, 56, 255, 0.18)" },
            { offset: 1, color: "rgba(0, 56, 255, 0.01)" },
          ]),
        },
      },
    ],
  };

  const ref = useEChart(option, [history, brand]);

  return (
    <div
      ref={ref}
      role="img"
      aria-label={`${brand} 최근 주간 순위 변화 차트`}
      className="w-full h-[210px]"
    />
  );
}
