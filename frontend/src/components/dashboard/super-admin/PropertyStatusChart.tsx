'use client';

import React from 'react';

interface PropertyStatusChartProps {
  verified: number;
  pending: number;
  rejected: number;
  total: number;
  loading?: boolean;
}

export function PropertyStatusChart({
  verified,
  pending,
  rejected,
  total,
  loading,
}: PropertyStatusChartProps) {
  if (loading) {
    return (
      <div className="h-56 flex items-center justify-center animate-pulse text-xs text-slate-400">
        Loading status metrics...
      </div>
    );
  }

  const safeTotal = total > 0 ? total : 0;
  const verifiedPct = safeTotal > 0 ? Math.round((verified / safeTotal) * 100) : 0;
  const pendingPct = safeTotal > 0 ? Math.round((pending / safeTotal) * 100) : 0;
  const rejectedPct = safeTotal > 0 ? Math.max(0, 100 - verifiedPct - pendingPct) : 0;

  // Donut circumference calculations
  const size = 130;
  const strokeWidth = 16;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  // Offsets
  const verifiedOffset = circumference - (verifiedPct / 100) * circumference;
  const pendingOffset = circumference - (pendingPct / 100) * circumference;
  const rejectedOffset = circumference - (rejectedPct / 100) * circumference;

  // Rotation angles
  const verifiedAngle = -90;
  const pendingAngle = verifiedAngle + (verifiedPct / 100) * 360;
  const rejectedAngle = pendingAngle + (pendingPct / 100) * 360;

  return (
    <div className="flex flex-col sm:flex-row items-center justify-between gap-6 h-full py-2">
      {/* SVG Donut */}
      <div className="relative shrink-0 flex items-center justify-center">
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
          {/* Base empty ring */}
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="#F1F5F9"
            strokeWidth={strokeWidth}
          />

          {safeTotal > 0 ? (
            <>
              {/* Verified Segment */}
              {verifiedPct > 0 && (
                <circle
                  cx={size / 2}
                  cy={size / 2}
                  r={radius}
                  fill="none"
                  stroke="#16A34A"
                  strokeWidth={strokeWidth}
                  strokeDasharray={circumference}
                  strokeDashoffset={verifiedOffset}
                  transform={`rotate(${verifiedAngle} ${size / 2} ${size / 2})`}
                  strokeLinecap="round"
                />
              )}

              {/* Pending Segment */}
              {pendingPct > 0 && (
                <circle
                  cx={size / 2}
                  cy={size / 2}
                  r={radius}
                  fill="none"
                  stroke="#D97706"
                  strokeWidth={strokeWidth}
                  strokeDasharray={circumference}
                  strokeDashoffset={pendingOffset}
                  transform={`rotate(${pendingAngle} ${size / 2} ${size / 2})`}
                  strokeLinecap="round"
                />
              )}

              {/* Rejected / Other Segment */}
              {rejectedPct > 0 && (
                <circle
                  cx={size / 2}
                  cy={size / 2}
                  r={radius}
                  fill="none"
                  stroke="#DC2626"
                  strokeWidth={strokeWidth}
                  strokeDasharray={circumference}
                  strokeDashoffset={rejectedOffset}
                  transform={`rotate(${rejectedAngle} ${size / 2} ${size / 2})`}
                  strokeLinecap="round"
                />
              )}
            </>
          ) : null}
        </svg>

        {/* Center label */}
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
          <span className="text-xl font-extrabold text-[#102A43] leading-none">
            {safeTotal}
          </span>
          <span className="text-[10px] uppercase font-bold text-[#64748B] mt-0.5 tracking-wider">
            Total
          </span>
        </div>
      </div>

      {/* Legend & Count Info */}
      <div className="w-full space-y-2.5 text-xs">
        <div className="flex items-center justify-between p-2 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-[#16A34A] shrink-0" />
            <span className="font-medium text-[#102A43]">Verified</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="font-bold text-[#102A43]">{verified}</span>
            <span className="text-[11px] text-[#64748B] font-mono">({verifiedPct}%)</span>
          </div>
        </div>

        <div className="flex items-center justify-between p-2 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-[#D97706] shrink-0" />
            <span className="font-medium text-[#102A43]">Pending</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="font-bold text-[#102A43]">{pending}</span>
            <span className="text-[11px] text-[#64748B] font-mono">({pendingPct}%)</span>
          </div>
        </div>

        <div className="flex items-center justify-between p-2 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-[#DC2626] shrink-0" />
            <span className="font-medium text-[#102A43]">Rejected</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="font-bold text-[#102A43]">{rejected}</span>
            <span className="text-[11px] text-[#64748B] font-mono">({rejectedPct}%)</span>
          </div>
        </div>
      </div>
    </div>
  );
}
