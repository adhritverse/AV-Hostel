'use client';

import React, { useState, useEffect, useCallback, Suspense } from 'react';
import { useAuth } from '@clerk/nextjs';
import { useWorkspace } from '../../../../context/WorkspaceContext';
import { monetizationApi } from '../../../../lib/monetization-api';
import {
  SubscriptionPlan,
  Subscription,
  Commission,
} from '../../../../types/monetization';
import { Card } from '../../../../design-system/Card';
import { Badge } from '../../../../design-system/Badge';
import { Button } from '../../../../design-system/Button';
import { ROLE_KEYS } from '../../../../types/auth';
import { formatMinorUnitsToInr, formatDate } from '../../../../lib/format';
import { AppShell } from '../../../../components/shell/AppShell';

type MonetizationTab = 'plans' | 'subscriptions' | 'commissions';

function MonetizationContent() {
  const { getToken } = useAuth();
  const { activeRoleKey } = useWorkspace();

  const [activeTab, setActiveTab] = useState<MonetizationTab>('plans');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [commissions, setCommissions] = useState<Commission[]>([]);

  const isSuperAdmin = activeRoleKey === ROLE_KEYS.SUPER_ADMIN;

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const token = await getToken();
      if (activeTab === 'plans') {
        const p = await monetizationApi.listPlans(token, activeRoleKey);
        setPlans(p);
      } else if (activeTab === 'subscriptions') {
        const res = await monetizationApi.listSubscriptions({}, token, activeRoleKey);
        setSubscriptions(res.subscriptions || []);
      } else if (activeTab === 'commissions') {
        const res = await monetizationApi.listCommissions({}, token, activeRoleKey);
        setCommissions(res.commissions || []);
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to load monetization data.');
    } finally {
      setIsLoading(false);
    }
  }, [getToken, activeRoleKey, activeTab]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 mb-1">
            <span className="text-xs font-bold text-[#1769AA] uppercase tracking-wider">
              Platform Billing & Monetization
            </span>
          </div>
          <h1 className="text-2xl font-bold text-[#1769AA] tracking-tight">
            Subscriptions & Commissions
          </h1>
          <p className="text-xs text-[#5A7184] mt-1">
            Manage owner subscription tiers, platform commission tracking, and booking monetization records.
          </p>
        </div>
      </div>

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 text-red-700 rounded-xl text-xs flex justify-between items-center">
          <span>{error}</span>
          <button onClick={() => setError(null)} className="text-red-500 font-bold">&times;</button>
        </div>
      )}
      {successMessage && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs flex justify-between items-center">
          <span>{successMessage}</span>
          <button onClick={() => setSuccessMessage(null)} className="text-emerald-600 font-bold">&times;</button>
        </div>
      )}

      {/* Tabs */}
      <div className="flex border-b border-[#D8E3EF] gap-6 text-xs font-semibold">
        <button
          onClick={() => setActiveTab('plans')}
          className={`pb-3 transition-colors ${
            activeTab === 'plans' ? 'text-[#1769AA] border-b-2 border-[#1769AA]' : 'text-[#5A7184]'
          }`}
        >
          Subscription Plans ({plans.length})
        </button>
        <button
          onClick={() => setActiveTab('subscriptions')}
          className={`pb-3 transition-colors ${
            activeTab === 'subscriptions' ? 'text-[#1769AA] border-b-2 border-[#1769AA]' : 'text-[#5A7184]'
          }`}
        >
          Active Subscriptions ({subscriptions.length})
        </button>
        <button
          onClick={() => setActiveTab('commissions')}
          className={`pb-3 transition-colors ${
            activeTab === 'commissions' ? 'text-[#1769AA] border-b-2 border-[#1769AA]' : 'text-[#5A7184]'
          }`}
        >
          Commissions Engine ({commissions.length})
        </button>
      </div>

      {/* Tab 1: Plans */}
      {activeTab === 'plans' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {plans.map((plan) => (
            <Card key={plan._id} className="p-6 bg-white border border-[#D8E3EF] rounded-xl shadow-[0_8px_30px_rgb(0,0,0,0.04)] flex flex-col justify-between">
              <div>
                <div className="flex justify-between items-center mb-2">
                  <Badge variant="forest">{plan.planCode}</Badge>
                  <span className="text-[11px] font-semibold text-slate-500 uppercase">{plan.billingCycle}</span>
                </div>
                <h3 className="text-lg font-bold text-slate-900">{plan.name}</h3>
                <div className="text-2xl font-black text-[#1769AA] mt-2 mb-3">
                  {formatMinorUnitsToInr(plan.priceMinor)}
                  <span className="text-xs font-normal text-slate-500"> / {plan.billingCycle}</span>
                </div>
                <p className="text-xs text-slate-600 mb-4">{plan.description || 'Standard plan tier.'}</p>
                <div className="space-y-1.5 text-xs text-slate-700">
                  <div>✓ Max Properties: <span className="font-semibold">{plan.maxProperties}</span></div>
                  <div>✓ Max Beds: <span className="font-semibold">{plan.maxBeds}</span></div>
                  {plan.features?.map((f, i) => (
                    <div key={i} className="text-slate-600">✓ {f.replace('_', ' ')}</div>
                  ))}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Tab 2: Subscriptions */}
      {activeTab === 'subscriptions' && (
        <Card className="p-6 bg-white border border-[#D8E3EF] rounded-xl shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-[#1769AA]">Owner Subscriptions</h2>
            <span className="text-xs text-[#5A7184]">{subscriptions.length} active subscriptions</span>
          </div>

          {isLoading ? (
            <div className="py-8 text-center text-xs text-[#5A7184]">Loading subscriptions...</div>
          ) : subscriptions.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#5A7184]">No subscriptions found.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-[#D8E3EF] text-[#5A7184]">
                  <tr>
                    <th className="py-2.5 px-3">Plan</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3">Period End / Renewal</th>
                    <th className="py-2.5 px-3">Auto Renew</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D8E3EF]">
                  {subscriptions.map((s) => (
                    <tr key={s._id} className="hover:bg-slate-50/50">
                      <td className="py-3 px-3 font-semibold text-slate-900">{s.planId?.name || 'Standard Tier'}</td>
                      <td className="py-3 px-3">
                        <Badge variant={s.status === 'active' ? 'success' : 'warning'} size="sm">
                          {s.status}
                        </Badge>
                      </td>
                      <td className="py-3 px-3">{formatDate(s.currentPeriodEnd)}</td>
                      <td className="py-3 px-3">{s.autoRenew ? 'Enabled' : 'Disabled'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* Tab 3: Commissions */}
      {activeTab === 'commissions' && (
        <Card className="p-6 bg-white border border-[#D8E3EF] rounded-xl shadow-[0_8px_30px_rgb(0,0,0,0.04)]">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-[#1769AA]">Platform Booking Commissions</h2>
            <span className="text-xs text-[#5A7184]">{commissions.length} commission entries</span>
          </div>

          {isLoading ? (
            <div className="py-8 text-center text-xs text-[#5A7184]">Loading commissions...</div>
          ) : commissions.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#5A7184]">No commission records generated yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-[#D8E3EF] text-[#5A7184]">
                  <tr>
                    <th className="py-2.5 px-3">Booking Ref</th>
                    <th className="py-2.5 px-3">Booking Gross</th>
                    <th className="py-2.5 px-3">Rate</th>
                    <th className="py-2.5 px-3">Commission Amount</th>
                    <th className="py-2.5 px-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D8E3EF]">
                  {commissions.map((c) => (
                    <tr key={c._id} className="hover:bg-slate-50/50">
                      <td className="py-3 px-3 font-medium text-slate-900">{c.bookingId?.bookingReference || c.bookingId}</td>
                      <td className="py-3 px-3">{formatMinorUnitsToInr(c.bookingAmountMinor)}</td>
                      <td className="py-3 px-3">{(c.commissionRateBasisPoints / 100).toFixed(2)}%</td>
                      <td className="py-3 px-3 font-bold text-emerald-600">{formatMinorUnitsToInr(c.commissionAmountMinor)}</td>
                      <td className="py-3 px-3">
                        <Badge variant={c.status === 'paid' ? 'success' : 'neutral'} size="sm">
                          {c.status}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}

export default function MonetizationPage() {
  return (
    <AppShell>
      <Suspense fallback={<div className="p-6 text-xs text-[#5A7184]">Loading Monetization...</div>}>
        <MonetizationContent />
      </Suspense>
    </AppShell>
  );
}
