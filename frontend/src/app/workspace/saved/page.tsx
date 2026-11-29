'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useAuth } from '@clerk/nextjs';
import { AppShell } from '../../../components/shell/AppShell';
import { marketplaceApi } from '../../../lib/marketplace-api';
import { formatMinorUnitsToInr } from '../../../lib/format';
import { SavedPropertyItem } from '../../../types/marketplace';
import { Card } from '../../../design-system/Card';
import { Badge } from '../../../design-system/Badge';
import { Button } from '../../../design-system/Button';

export default function SavedPropertiesPage() {
  const { getToken } = useAuth();

  const [savedItems, setSavedItems] = useState<SavedPropertyItem[]>([]);
  const [total, setTotal] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isRemovingId, setIsRemovingId] = useState<string | null>(null);

  const loadSavedProperties = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication required.');

      const res = await marketplaceApi.listSavedProperties(token, 1, 50);
      const items = Array.isArray(res)
        ? res
        : Array.isArray(res?.savedProperties)
        ? res.savedProperties
        : [];
      setSavedItems(items);
      setTotal(res?.pagination?.total ?? items.length);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to retrieve saved properties.');
    } finally {
      setIsLoading(false);
    }
  }, [getToken]);

  useEffect(() => {
    let ignore = false;
    queueMicrotask(() => {
      if (!ignore) {
        void loadSavedProperties();
      }
    });
    return () => {
      ignore = true;
    };
  }, [loadSavedProperties]);

  const handleRemove = async (propertyId: string) => {
    setIsRemovingId(propertyId);
    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication required.');

      await marketplaceApi.removeSavedProperty(token, propertyId);
      setSavedItems((prev) => prev.filter((item) => item.propertyId !== propertyId));
      setTotal((t) => Math.max(0, t - 1));
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to remove saved property.');
    } finally {
      setIsRemovingId(null);
    }
  };

  return (
    <AppShell>
      <div className="space-y-8 max-w-5xl">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 mb-2">
              <Badge variant="lime" dot>
                Saved Hub
              </Badge>
              <span className="text-xs text-[#64748B] font-mono">
                {total} bookmarked
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#102A43] tracking-tight">
              My Saved Accommodations
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-[#172B4D]">
              Easily review and compare bookmarked student hostels and PG listings.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Button href="/marketplace" variant="primary" size="sm">
              Explore More Hostels
            </Button>
            <Button href="/workspace" variant="secondary" size="sm">
              ← Workspace Hub
            </Button>
          </div>
        </div>

        {/* Feedback Banners */}
        {error && (
          <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl text-rose-800 text-xs flex items-center justify-between">
            <span>{error}</span>
            <button onClick={() => setError(null)} className="font-bold ml-2">✕</button>
          </div>
        )}

        {/* List */}
        {isLoading ? (
          <div className="p-12 text-center text-xs text-[#64748B]">
            Loading bookmarked accommodations...
          </div>
        ) : (savedItems || []).length === 0 ? (
          <Card variant="base" padding="lg" rounded="card" className="text-center py-12 space-y-3">
            <span className="text-4xl block">🤍</span>
            <h3 className="text-base font-bold text-[#102A43]">No Saved Properties</h3>
            <p className="text-xs text-[#64748B] max-w-sm mx-auto">
              You haven&apos;t saved any hostels yet. Explore the marketplace and tap the heart icon on any listing to bookmark it.
            </p>
            <div className="pt-2">
              <Button href="/marketplace" variant="primary" size="sm">
                Explore Marketplace
              </Button>
            </div>
          </Card>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {(savedItems || []).map((item) => {
              const prop = item.property;
              if (!prop) return null;

              return (
                <Card
                  key={item.id}
                  variant="base"
                  padding="none"
                  rounded="card"
                  className="flex flex-col justify-between overflow-hidden border border-[#E2E8F0] bg-white group hover:shadow-md transition-all"
                >
                  <div className="h-40 bg-[#EFF6FF] flex items-center justify-center text-4xl relative">
                    🏢
                    <button
                      onClick={() => handleRemove(item.propertyId)}
                      disabled={isRemovingId === item.propertyId}
                      className="absolute top-2.5 right-2.5 p-2 rounded-full bg-white/90 hover:bg-white shadow-xs text-rose-500"
                      title="Remove from favorites"
                    >
                      ❤️
                    </button>
                  </div>

                  <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                    <div>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#2563EB] text-[#2563EB] uppercase tracking-wider inline-block mb-1">
                        {prop.propertyType}
                      </span>
                      <h3 className="text-sm font-bold text-[#102A43] group-hover:text-[#2563EB] transition-colors truncate">
                        {prop.name}
                      </h3>
                      <p className="text-xs text-[#64748B] truncate">
                        📍 {prop.locality}, {prop.city}
                      </p>
                    </div>

                    <div className="pt-3 border-t border-[#E2E8F0] flex items-center justify-between">
                      <div>
                        <span className="text-[10px] text-[#64748B] block uppercase font-bold">
                          Rent from
                        </span>
                        <span className="text-xs font-black text-[#2563EB]">
                          {formatMinorUnitsToInr(prop.pricing.minRentAmountMinor)}/mo
                        </span>
                      </div>

                      <Link
                        href={`/marketplace/${prop.slug}`}
                        className="text-xs font-semibold px-3 py-1.5 rounded-xl bg-[#2563EB] text-white hover:bg-[#1D4ED8]"
                      >
                        View Details
                      </Link>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </AppShell>
  );
}
