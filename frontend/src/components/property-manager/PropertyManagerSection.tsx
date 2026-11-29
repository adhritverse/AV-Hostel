'use client';

import React from 'react';

interface PropertyManagerSectionProps {
  title?: string;
  description?: string;
  badge?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  contentClassName?: string;
  noCard?: boolean;
}

export const PropertyManagerSection: React.FC<PropertyManagerSectionProps> = ({
  title,
  description,
  badge,
  actions,
  children,
  className = '',
  contentClassName = '',
  noCard = false,
}) => {
  return (
    <section className={`space-y-4 ${className}`}>
      {(title || actions || description) && (
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 pb-1">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              {title && (
                <h2 className="text-base font-bold text-[#102A43] tracking-tight">
                  {title}
                </h2>
              )}
              {badge}
            </div>
            {description && (
              <p className="text-xs text-[#64748B] mt-0.5 max-w-2xl">{description}</p>
            )}
          </div>
          {actions && (
            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              {actions}
            </div>
          )}
        </div>
      )}

      {noCard ? (
        <div className={contentClassName}>{children}</div>
      ) : (
        <div
          className={`bg-white rounded-xl border border-slate-200/90 shadow-[0_1px_3px_rgb(0,0,0,0.02)] p-5 ${contentClassName}`}
        >
          {children}
        </div>
      )}
    </section>
  );
};
