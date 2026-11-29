'use client';

import React, { useState } from 'react';

interface GrowthPoint {
  month: string;
  label: string;
  count: number;
}

interface UserGrowthChartProps {
  data: GrowthPoint[];
  loading?: boolean;
}

export function UserGrowthChart({ data, loading }: UserGrowthChartProps) {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  if (loading) {
    return (
      <div className="h-56 flex items-center justify-center animate-pulse text-xs text-slate-400">
        Loading growth metrics...
      </div>
    );
  }

  if (!data || data.length === 0) {
    return (
      <div className="h-56 flex items-center justify-center text-xs text-slate-400">
        No registration data recorded in the last 6 months.
      </div>
    );
  }

  const maxVal = Math.max(...data.map((d) => d.count), 5);
  // SVG Dimensions
  const width = 360;
  const height = 150;
  const paddingX = 30;
  const paddingY = 24;
  const chartW = width - paddingX * 2;
  const chartH = height - paddingY * 2;

  const points = data.map((d, i) => {
    const x = paddingX + (i / Math.max(data.length - 1, 1)) * chartW;
    const y = height - paddingY - (d.count / maxVal) * chartH;
    return { x, y, ...d };
  });

  const pathD = points.reduce((acc, p, i) => {
    return i === 0 ? `M ${p.x} ${p.y}` : `${acc} L ${p.x} ${p.y}`;
  }, '');

  const areaD = `${pathD} L ${points[points.length - 1].x} ${height - paddingY} L ${points[0].x} ${height - paddingY} Z`;

  return (
    <div className="flex flex-col justify-between h-full">
      <div className="relative">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-44 overflow-visible"
        >
          <defs>
            <linearGradient id="growthAreaGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#2563EB" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#2563EB" stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {/* Horizontal grid lines */}
          {[0, 0.5, 1].map((pct) => {
            const y = height - paddingY - pct * chartH;
            return (
              <line
                key={pct}
                x1={paddingX}
                y1={y}
                x2={width - paddingX}
                y2={y}
                stroke="#F1F5F9"
                strokeWidth="1"
              />
            );
          })}

          {/* Shaded Area */}
          <path d={areaD} fill="url(#growthAreaGradient)" />

          {/* Line Path */}
          <path
            d={pathD}
            fill="none"
            stroke="#2563EB"
            strokeWidth="2.25"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Data Points */}
          {points.map((p, idx) => (
            <g
              key={p.month}
              onMouseEnter={() => setHoveredIndex(idx)}
              onMouseLeave={() => setHoveredIndex(null)}
              className="cursor-pointer"
            >
              <circle
                cx={p.x}
                cy={p.y}
                r={hoveredIndex === idx ? 5 : 3.5}
                fill="#FFFFFF"
                stroke="#2563EB"
                strokeWidth={hoveredIndex === idx ? 2.5 : 2}
                className="transition-all"
              />
            </g>
          ))}
        </svg>

        {/* Tooltip Overlay */}
        {hoveredIndex !== null && points[hoveredIndex] && (
          <div
            className="absolute top-2 pointer-events-none transform -translate-x-1/2 bg-[#102A43] text-white text-[11px] px-2 py-1 rounded-md shadow-md z-10 transition-all"
            style={{
              left: `${(points[hoveredIndex].x / width) * 100}%`,
            }}
          >
            <span className="font-bold">{points[hoveredIndex].count}</span> users in{' '}
            {points[hoveredIndex].label}
          </div>
        )}
      </div>

      {/* Month Labels */}
      <div className="flex justify-between px-2 pt-2 border-t border-slate-100 text-[11px] font-mono text-[#64748B]">
        {data.map((d) => (
          <span key={d.month}>{d.label}</span>
        ))}
      </div>
    </div>
  );
}
