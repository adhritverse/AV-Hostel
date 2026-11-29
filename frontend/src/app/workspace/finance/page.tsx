'use client';

import React, { useState, useEffect, useCallback, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useAuth } from '@clerk/nextjs';
import { useWorkspace } from '../../../context/WorkspaceContext';
import { usePermissions } from '../../../hooks/usePermissions';
import { financeApi } from '../../../lib/finance-api';
import { propertyApi } from '../../../lib/property-api';
import { tenantApi } from '../../../lib/tenant-api';
import {
  SanitizedInvoice,
  InvoiceStatus,
  CreateInvoicePayload,
  SanitizedLineItem,
  SanitizedManualPayment,
  PaymentStatus,
  PaymentMode,
  RecordManualPaymentPayload,
  VerifyPaymentPayload,
  ReversePaymentPayload,
  SanitizedDeposit,
  DepositStatus,
  CreateDepositPayload,
  RecordDepositSettlementPayload,
  DepositDeductionItem,
} from '../../../types/finance';
import { Property } from '../../../types/property';
import { SanitizedTenant } from '../../../types/tenant';
import { Card } from '../../../design-system/Card';
import { Badge } from '../../../design-system/Badge';
import { Button } from '../../../design-system/Button';
import { formatMinorUnitsToInr, inrToMinorUnits, formatDate } from '../../../lib/format';
import {
  PropertyManagerPageHeader,
  PropertyManagerStatusBadge,
} from '../../../components/property-manager';

type FinanceTab = 'overview' | 'invoices' | 'payments' | 'deposits';

function FinanceContent() {
  const searchParams = useSearchParams();
  const initialTab = (searchParams.get('tab') as FinanceTab) || 'overview';

  const { getToken } = useAuth();
  const { activeRoleKey } = useWorkspace();
  const { can } = usePermissions();

  const [activeTab, setActiveTab] = useState<FinanceTab>(initialTab);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Core Data
  const [invoices, setInvoices] = useState<SanitizedInvoice[]>([]);
  const [payments, setPayments] = useState<SanitizedManualPayment[]>([]);
  const [deposits, setDeposits] = useState<SanitizedDeposit[]>([]);
  const [properties, setProperties] = useState<Property[]>([]);
  const [tenants, setTenants] = useState<SanitizedTenant[]>([]);

  // Filters
  const [invoiceStatusFilter, setInvoiceStatusFilter] = useState<string>('all');
  const [paymentStatusFilter, setPaymentStatusFilter] = useState<string>('all');
  const [depositStatusFilter, setDepositStatusFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Permissions
  const canManageInvoices = can('finance.invoice.manage');
  const canVerifyPayments = can('finance.payment.verify');
  const canManageDeposits = can('finance.deposit.manage');

  // Modal: Create Invoice
  const [showCreateInvoiceModal, setShowCreateInvoiceModal] = useState(false);
  const [formPropertyId, setFormPropertyId] = useState('');
  const [formTenantId, setFormTenantId] = useState('');
  const [formPeriodStart, setFormPeriodStart] = useState('');
  const [formPeriodEnd, setFormPeriodEnd] = useState('');
  const [formDueDate, setFormDueDate] = useState('');
  const [formLineItems, setFormLineItems] = useState<SanitizedLineItem[]>([
    { description: 'Monthly Hostel Room Rent', amountMinor: 500000, category: 'rent' },
  ]);
  const [formInvoiceStatus, setFormInvoiceStatus] = useState<'draft' | 'issued'>('draft');
  const [formNotes, setFormNotes] = useState('');
  const [isCreatingInvoice, setIsCreatingInvoice] = useState(false);

  // Modal: Record Payment on Invoice
  const [showRecordPaymentModal, setShowRecordPaymentModal] = useState(false);
  const [selectedInvoiceForPay, setSelectedInvoiceForPay] = useState<SanitizedInvoice | null>(null);
  const [payAmountRupees, setPayAmountRupees] = useState('');
  const [payMode, setPayMode] = useState<PaymentMode>('upi');
  const [payReference, setPayReference] = useState('');
  const [payProofUrl, setPayProofUrl] = useState('');
  const [payNotes, setPayNotes] = useState('');
  const [isRecordingPayment, setIsRecordingPayment] = useState(false);

  // Modal: Verify / Reject Payment
  const [showVerifyModal, setShowVerifyModal] = useState(false);
  const [selectedPaymentForAction, setSelectedPaymentForAction] = useState<SanitizedManualPayment | null>(null);
  const [verifyAction, setVerifyAction] = useState<'verify' | 'reject'>('verify');
  const [rejectionReason, setRejectionReason] = useState('');
  const [verificationNote, setVerificationNote] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);

  // Modal: Reverse Payment
  const [showReverseModal, setShowReverseModal] = useState(false);
  const [reversalReason, setReversalReason] = useState('');
  const [isReversing, setIsReversing] = useState(false);

  // Modal: Create Deposit
  const [showCreateDepositModal, setShowCreateDepositModal] = useState(false);
  const [depositPropId, setDepositPropId] = useState('');
  const [depositTenantId, setDepositTenantId] = useState('');
  const [depositAmountRupees, setDepositAmountRupees] = useState('');
  const [depositNotes, setDepositNotes] = useState('');
  const [isCreatingDeposit, setIsCreatingDeposit] = useState(false);

  // Modal: Settle Deposit
  const [showSettleModal, setShowSettleModal] = useState(false);
  const [selectedDepositForSettle, setSelectedDepositForSettle] = useState<SanitizedDeposit | null>(null);
  const [settleDeductions, setSettleDeductions] = useState<DepositDeductionItem[]>([]);
  const [settleNotes, setSettleNotes] = useState('');
  const [isSettling, setIsSettling] = useState(false);

  // Load All Financial Data
  const loadFinancialData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) return;

      const [invRes, payRes, depRes, propRes, tenRes] = await Promise.all([
        financeApi.invoices.listInvoices(token, {}, activeRoleKey || undefined).catch(() => ({ invoices: [] })),
        financeApi.payments.listPayments(token, {}, activeRoleKey || undefined).catch(() => ({ payments: [] })),
        financeApi.deposits.listDeposits(token, {}, activeRoleKey || undefined).catch(() => ({ deposits: [] })),
        propertyApi.listProperties(token, undefined, activeRoleKey || undefined).catch(() => []),
        tenantApi.listTenants(token, {}, activeRoleKey || undefined).catch(() => ({ tenants: [] })),
      ]);

      setInvoices(invRes.invoices);
      setPayments(payRes.payments);
      setDeposits(depRes.deposits);
      setProperties(propRes);
      setTenants(tenRes.tenants);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to load financial records.';
      setError(msg);
    } finally {
      setIsLoading(false);
    }
  }, [getToken, activeRoleKey]);

  useEffect(() => {
    queueMicrotask(() => {
      loadFinancialData();
    });
  }, [loadFinancialData]);

  // Handle Tab Switch
  const handleTabClick = (tab: FinanceTab) => {
    setActiveTab(tab);
    setError(null);
    setSuccessMessage(null);
  };

  // Metrics calculation
  const totalInvoicedMinor = invoices.reduce((acc, inv) => acc + (inv.status !== 'void' ? inv.totalMinor : 0), 0);
  const totalOutstandingMinor = invoices.reduce((acc, inv) => acc + (inv.status !== 'void' ? inv.balanceMinor : 0), 0);
  const totalPaidRevenueMinor = invoices.reduce((acc, inv) => acc + (inv.status !== 'void' ? inv.totalMinor - inv.balanceMinor : 0), 0);
  const totalDepositsHeldMinor = deposits.reduce((acc, dep) => acc + (dep.status === 'held' ? dep.amountMinor : 0), 0);
  const pendingPaymentsCount = payments.filter((p) => p.status === 'submitted' || p.status === 'pending').length;

  // Invoice Handlers
  const handleAddLineItem = () => {
    setFormLineItems([...formLineItems, { description: 'Utility / Maintenance Charge', amountMinor: 50000, category: 'utility' }]);
  };

  const handleRemoveLineItem = (idx: number) => {
    if (formLineItems.length <= 1) return;
    setFormLineItems(formLineItems.filter((_, i) => i !== idx));
  };

  const handleLineItemChange = (idx: number, field: keyof SanitizedLineItem, val: string | number) => {
    const updated = [...formLineItems];
    if (field === 'amountMinor') {
      updated[idx].amountMinor = typeof val === 'number' ? val : inrToMinorUnits(val);
    } else if (field === 'description') {
      updated[idx].description = String(val);
    } else if (field === 'category') {
      updated[idx].category = val as SanitizedLineItem['category'];
    }
    setFormLineItems(updated);
  };

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formPropertyId || !formTenantId || !formPeriodStart || !formPeriodEnd || !formDueDate) {
      setError('Please provide all mandatory invoice billing fields.');
      return;
    }
    if (new Date(formPeriodStart) >= new Date(formPeriodEnd)) {
      setError('Billing period start date must be before period end date.');
      return;
    }

    setIsCreatingInvoice(true);
    try {
      const token = await getToken();
      if (!token) return;

      const payload: CreateInvoicePayload = {
        propertyId: formPropertyId,
        tenantId: formTenantId,
        periodStart: new Date(formPeriodStart).toISOString(),
        periodEnd: new Date(formPeriodEnd).toISOString(),
        dueDate: new Date(formDueDate).toISOString(),
        lineItems: formLineItems,
        status: formInvoiceStatus,
        notes: formNotes.trim() || undefined,
      };

      await financeApi.invoices.createInvoice(token, payload, activeRoleKey || undefined);
      setSuccessMessage('Invoice generated successfully.');
      setShowCreateInvoiceModal(false);
      setFormNotes('');
      loadFinancialData();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to create invoice.');
    } finally {
      setIsCreatingInvoice(false);
    }
  };

  const handleIssueInvoice = async (invoiceId: string) => {
    try {
      const token = await getToken();
      if (!token) return;
      await financeApi.invoices.issueInvoice(token, invoiceId, activeRoleKey || undefined);
      setSuccessMessage('Invoice issued to resident.');
      loadFinancialData();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to issue invoice.');
    }
  };

  // Payment Handlers
  const handleOpenRecordPayment = (inv: SanitizedInvoice) => {
    setSelectedInvoiceForPay(inv);
    setPayAmountRupees((inv.balanceMinor / 100).toString());
    setShowRecordPaymentModal(true);
  };

  const handleSubmitRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedInvoiceForPay) return;
    const minorUnits = inrToMinorUnits(payAmountRupees);
    if (minorUnits <= 0) {
      setError('Payment amount must be greater than zero.');
      return;
    }
    if (minorUnits > selectedInvoiceForPay.balanceMinor) {
      setError(`Payment amount cannot exceed outstanding balance of ${formatMinorUnitsToInr(selectedInvoiceForPay.balanceMinor)}.`);
      return;
    }

    setIsRecordingPayment(true);
    try {
      const token = await getToken();
      if (!token) return;

      const payload: RecordManualPaymentPayload = {
        amountMinor: minorUnits,
        mode: payMode,
        reference: payReference.trim() || undefined,
        proofUrl: payProofUrl.trim() || undefined,
        notes: payNotes.trim() || undefined,
      };

      await financeApi.invoices.recordManualPayment(token, selectedInvoiceForPay.id, payload, activeRoleKey || undefined);
      setSuccessMessage('Payment claim submitted. Verification pending.');
      setShowRecordPaymentModal(false);
      setSelectedInvoiceForPay(null);
      setPayAmountRupees('');
      setPayReference('');
      setPayProofUrl('');
      setPayNotes('');
      loadFinancialData();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to record payment claim.');
    } finally {
      setIsRecordingPayment(false);
    }
  };

  const handleVerifyOrRejectPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPaymentForAction) return;
    if (verifyAction === 'reject' && (!rejectionReason.trim() || rejectionReason.trim().length < 3)) {
      setError('A rejection reason of at least 3 characters is mandatory when rejecting a payment.');
      return;
    }

    setIsVerifying(true);
    try {
      const token = await getToken();
      if (!token) return;

      const payload: VerifyPaymentPayload = {
        action: verifyAction,
        rejectionReason: verifyAction === 'reject' ? rejectionReason.trim() : undefined,
        verificationNote: verificationNote.trim() || undefined,
      };

      await financeApi.payments.verifyPayment(token, selectedPaymentForAction.id, payload, activeRoleKey || undefined);
      setSuccessMessage(`Payment record ${verifyAction === 'verify' ? 'verified' : 'rejected'} successfully.`);
      setShowVerifyModal(false);
      setSelectedPaymentForAction(null);
      setRejectionReason('');
      setVerificationNote('');
      loadFinancialData();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to verify payment.');
    } finally {
      setIsVerifying(false);
    }
  };

  const handleReversePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPaymentForAction) return;
    if (!reversalReason.trim() || reversalReason.trim().length < 3) {
      setError('Reversal reason must be at least 3 characters.');
      return;
    }

    setIsReversing(true);
    try {
      const token = await getToken();
      if (!token) return;

      const payload: ReversePaymentPayload = {
        reversalReason: reversalReason.trim(),
      };

      await financeApi.payments.reversePayment(token, selectedPaymentForAction.id, payload, activeRoleKey || undefined);
      setSuccessMessage('Payment reversed successfully.');
      setShowReverseModal(false);
      setSelectedPaymentForAction(null);
      setReversalReason('');
      loadFinancialData();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to reverse payment.');
    } finally {
      setIsReversing(false);
    }
  };

  // Deposit Handlers
  const handleCreateDeposit = async (e: React.FormEvent) => {
    e.preventDefault();
    const minorUnits = inrToMinorUnits(depositAmountRupees);
    if (!depositPropId || !depositTenantId || minorUnits < 0) {
      setError('Please provide property, tenant, and valid deposit amount.');
      return;
    }

    setIsCreatingDeposit(true);
    try {
      const token = await getToken();
      if (!token) return;

      const payload: CreateDepositPayload = {
        propertyId: depositPropId,
        tenantId: depositTenantId,
        amountMinor: minorUnits,
        status: 'held',
        notes: depositNotes.trim() || undefined,
      };

      await financeApi.deposits.createDeposit(token, payload, activeRoleKey || undefined);
      setSuccessMessage('Security deposit recorded successfully as held.');
      setShowCreateDepositModal(false);
      setDepositAmountRupees('');
      setDepositNotes('');
      loadFinancialData();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to create deposit.');
    } finally {
      setIsCreatingDeposit(false);
    }
  };

  const handleOpenSettleModal = (dep: SanitizedDeposit) => {
    setSelectedDepositForSettle(dep);
    setSettleDeductions([]);
    setSettleNotes('');
    setShowSettleModal(true);
  };

  const handleAddDeduction = () => {
    setSettleDeductions([...settleDeductions, { reason: 'Room Maintenance / Damage repair', amountMinor: 100000 }]);
  };

  const handleRemoveDeduction = (idx: number) => {
    setSettleDeductions(settleDeductions.filter((_, i) => i !== idx));
  };

  const handleDeductionChange = (idx: number, field: keyof DepositDeductionItem, val: string | number) => {
    const updated = [...settleDeductions];
    if (field === 'amountMinor') {
      updated[idx].amountMinor = typeof val === 'number' ? val : inrToMinorUnits(val);
    } else if (field === 'reason') {
      updated[idx].reason = String(val);
    } else if (field === 'evidenceAssetId') {
      updated[idx].evidenceAssetId = String(val);
    }
    setSettleDeductions(updated);
  };

  const handleSettleDeposit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDepositForSettle) return;
    const totalDeductionsMinor = settleDeductions.reduce((acc, d) => acc + d.amountMinor, 0);
    if (totalDeductionsMinor > selectedDepositForSettle.amountMinor) {
      setError(`Total deductions (${formatMinorUnitsToInr(totalDeductionsMinor)}) cannot exceed deposit held (${formatMinorUnitsToInr(selectedDepositForSettle.amountMinor)}).`);
      return;
    }

    setIsSettling(true);
    try {
      const token = await getToken();
      if (!token) return;

      const payload: RecordDepositSettlementPayload = {
        deductions: settleDeductions,
        settlementNotes: settleNotes.trim() || undefined,
        action: totalDeductionsMinor === selectedDepositForSettle.amountMinor ? 'forfeit' : 'settle',
      };

      await financeApi.deposits.recordSettlement(token, selectedDepositForSettle.id, payload, activeRoleKey || undefined);
      setSuccessMessage('Deposit settlement and refund computed successfully.');
      setShowSettleModal(false);
      setSelectedDepositForSettle(null);
      setSettleDeductions([]);
      loadFinancialData();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to record deposit settlement.');
    } finally {
      setIsSettling(false);
    }
  };

  // Status Badges
  const invoiceBadge = (status: InvoiceStatus) => {
    switch (status) {
      case 'paid':
        return <Badge variant="lime" dot>Paid in Full</Badge>;
      case 'partially_paid':
        return <Badge variant="lime">Partially Paid</Badge>;
      case 'issued':
        return <Badge variant="neutral" dot>Issued / Due</Badge>;
      case 'draft':
        return <Badge variant="neutral">Draft</Badge>;
      case 'overdue':
        return <Badge variant="outline">Overdue</Badge>;
      case 'void':
      default:
        return <Badge variant="outline">Void</Badge>;
    }
  };

  const paymentBadge = (status: PaymentStatus) => {
    switch (status) {
      case 'verified':
        return <Badge variant="lime" dot>Verified</Badge>;
      case 'submitted':
        return <Badge variant="neutral" dot>Submitted</Badge>;
      case 'pending':
        return <Badge variant="neutral">Pending</Badge>;
      case 'reversed':
        return <Badge variant="outline">Reversed</Badge>;
      case 'rejected':
      default:
        return <Badge variant="outline">Rejected</Badge>;
    }
  };

  const depositBadge = (status: DepositStatus) => {
    switch (status) {
      case 'held':
        return <Badge variant="lime" dot>Held in Escrow</Badge>;
      case 'refunded':
        return <Badge variant="lime">Refunded in Full</Badge>;
      case 'partially_refunded':
        return <Badge variant="neutral">Partially Refunded</Badge>;
      case 'settled':
        return <Badge variant="neutral">Settled</Badge>;
      case 'forfeited':
      default:
        return <Badge variant="outline">Forfeited</Badge>;
    }
  };

  return (
    <div className="space-y-6">
      {/* Property Manager Operational Header */}
      <PropertyManagerPageHeader
        title="Finances, Invoices & Dues"
        subtitle="Track resident rent dues, payment claim verifications, billing cycles, and security deposit records."
        breadcrumbs={[
          { label: 'Workspace', href: '/workspace' },
          { label: 'Finances' },
        ]}
        actions={
          canManageInvoices ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (properties.length > 0 && !formPropertyId) setFormPropertyId(properties[0].id);
                  if (tenants.length > 0 && !formTenantId) setFormTenantId(tenants[0].id);
                  setShowCreateInvoiceModal(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#2563EB] text-white hover:bg-[#1D4ED8] transition-colors shadow-2xs"
              >
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                </svg>
                <span>Create Rent Invoice</span>
              </button>
            </div>
          ) : undefined
        }
      />

      {/* Alerts */}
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

      {/* Tabs Navigation */}
      <div className="flex border-b border-[#E2E8F0] gap-6 text-xs font-semibold">
        <button
          onClick={() => handleTabClick('overview')}
          className={`pb-3 transition-colors relative ${
            activeTab === 'overview'
              ? 'text-[#2563EB] border-b-2 border-[#2563EB]'
              : 'text-[#64748B] hover:text-[#2563EB]'
          }`}
        >
          Overview & Metrics
        </button>
        <button
          onClick={() => handleTabClick('invoices')}
          className={`pb-3 transition-colors relative ${
            activeTab === 'invoices'
              ? 'text-[#2563EB] border-b-2 border-[#2563EB]'
              : 'text-[#64748B] hover:text-[#2563EB]'
          }`}
        >
          Invoices ({invoices.length})
        </button>
        <button
          onClick={() => handleTabClick('payments')}
          className={`pb-3 transition-colors relative ${
            activeTab === 'payments'
              ? 'text-[#2563EB] border-b-2 border-[#2563EB]'
              : 'text-[#64748B] hover:text-[#2563EB]'
          }`}
        >
          Payments & Claims ({payments.length})
        </button>
        <button
          onClick={() => handleTabClick('deposits')}
          className={`pb-3 transition-colors relative ${
            activeTab === 'deposits'
              ? 'text-[#2563EB] border-b-2 border-[#2563EB]'
              : 'text-[#64748B] hover:text-[#2563EB]'
          }`}
        >
          Security Deposits ({deposits.length})
        </button>
        <Link
          href="/workspace/finance/expenses"
          className="pb-3 text-[#64748B] hover:text-[#2563EB] transition-colors flex items-center gap-1.5"
        >
          <span>Expenses & Operating Summary &rarr;</span>
        </Link>
      </div>

      {isLoading ? (
        <div className="p-12 text-center text-sm text-[#172B4D]">
          Loading financial data...
        </div>
      ) : (
        <>
          {/* TAB 1: OVERVIEW */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {/* Financial KPI Summary Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <Card className="p-4 bg-white border border-[#E2E8F0]">
                  <span className="text-[11px] font-bold text-[#64748B] uppercase tracking-wider block mb-1">
                    Total Invoiced
                  </span>
                  <span className="text-2xl font-bold text-[#2563EB]">
                    {formatMinorUnitsToInr(totalInvoicedMinor)}
                  </span>
                  <span className="text-xs text-[#64748B] block mt-1">
                    {invoices.length} total invoice(s)
                  </span>
                </Card>

                <Card className="p-4 bg-white border border-[#E2E8F0]">
                  <span className="text-[11px] font-bold text-[#64748B] uppercase tracking-wider block mb-1">
                    Outstanding Balance
                  </span>
                  <span className={`text-2xl font-bold ${totalOutstandingMinor > 0 ? 'text-amber-700' : 'text-emerald-700'}`}>
                    {formatMinorUnitsToInr(totalOutstandingMinor)}
                  </span>
                  <span className="text-xs text-[#64748B] block mt-1">
                    Pending resident collection
                  </span>
                </Card>

                <Card className="p-4 bg-white border border-[#E2E8F0]">
                  <span className="text-[11px] font-bold text-[#64748B] uppercase tracking-wider block mb-1">
                    Collected Revenue
                  </span>
                  <span className="text-2xl font-bold text-emerald-700">
                    {formatMinorUnitsToInr(totalPaidRevenueMinor)}
                  </span>
                  <span className="text-xs text-[#64748B] block mt-1">
                    Successfully realized
                  </span>
                </Card>

                <Card className="p-4 bg-white border border-[#E2E8F0]">
                  <span className="text-[11px] font-bold text-[#64748B] uppercase tracking-wider block mb-1">
                    Deposits in Escrow
                  </span>
                  <span className="text-2xl font-bold text-[#2563EB]">
                    {formatMinorUnitsToInr(totalDepositsHeldMinor)}
                  </span>
                  <span className="text-xs text-[#64748B] block mt-1">
                    {deposits.filter((d) => d.status === 'held').length} held deposit(s)
                  </span>
                </Card>
              </div>

              {/* Pending Verifications Notice */}
              {pendingPaymentsCount > 0 && canVerifyPayments && (
                <div className="p-4 bg-amber-50 border border-amber-200 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-amber-900">
                  <div>
                    <span className="font-bold">Attention Required:</span> You have {pendingPaymentsCount} unverified payment claim(s) waiting for transaction audit.
                  </div>
                  <Button size="sm" variant="secondary" onClick={() => handleTabClick('payments')}>
                    Review Payments
                  </Button>
                </div>
              )}

              {/* Quick Summary Lists */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Recent Invoices */}
                <Card className="p-5 bg-white border border-[#E2E8F0] space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-bold text-[#2563EB] uppercase tracking-wider">
                      Recent Invoices
                    </h2>
                    <button
                      onClick={() => handleTabClick('invoices')}
                      className="text-xs font-semibold text-[#2563EB] hover:underline"
                    >
                      View All &rarr;
                    </button>
                  </div>
                  {invoices.length === 0 ? (
                    <p className="text-xs text-[#64748B] py-4">No invoices issued yet.</p>
                  ) : (
                    <div className="divide-y divide-[#EFF6FF] text-xs">
                      {invoices.slice(0, 5).map((inv) => (
                        <div key={inv.id} className="py-2.5 flex items-center justify-between gap-2">
                          <div>
                            <Link
                              href={`/workspace/finance/invoices/${inv.id}`}
                              className="font-bold text-[#2563EB] hover:underline"
                            >
                              #{inv.invoiceNumber}
                            </Link>
                            <span className="text-[#64748B] block text-[11px]">
                              Due: {formatDate(inv.dueDate)} &bull; {inv.property?.name || 'Property'}
                            </span>
                          </div>
                          <div className="text-right">
                            <span className="font-bold text-[#102A43] block">
                              {formatMinorUnitsToInr(inv.totalMinor)}
                            </span>
                            {invoiceBadge(inv.status)}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>

                {/* Recent Payments */}
                <Card className="p-5 bg-white border border-[#E2E8F0] space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-bold text-[#2563EB] uppercase tracking-wider">
                      Recent Payment Transactions
                    </h2>
                    <button
                      onClick={() => handleTabClick('payments')}
                      className="text-xs font-semibold text-[#2563EB] hover:underline"
                    >
                      View All &rarr;
                    </button>
                  </div>
                  {payments.length === 0 ? (
                    <p className="text-xs text-[#64748B] py-4">No payments recorded yet.</p>
                  ) : (
                    <div className="divide-y divide-[#EFF6FF] text-xs">
                      {payments.slice(0, 5).map((p) => (
                        <div key={p.id} className="py-2.5 flex items-center justify-between gap-2">
                          <div>
                            <span className="font-bold text-[#102A43] uppercase">{p.mode}</span>
                            <span className="text-[#64748B] block text-[11px]">
                              {formatDate(p.paymentDate)} &bull; Ref: {p.reference || '—'}
                            </span>
                          </div>
                          <div className="text-right">
                            <span className="font-bold text-emerald-700 block">
                              {formatMinorUnitsToInr(p.amountMinor)}
                            </span>
                            {paymentBadge(p.status)}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>
              </div>
            </div>
          )}

          {/* TAB 2: INVOICES */}
          {activeTab === 'invoices' && (
            <div className="space-y-4">
              {/* Filter controls */}
              <div className="flex flex-col sm:flex-row gap-3 justify-between items-center">
                <input
                  type="text"
                  placeholder="Search invoice number, resident or property..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full sm:w-80 text-xs px-3.5 py-2 rounded-xl border border-[#CCD8D0] bg-white focus:outline-hidden focus:border-[#2563EB]"
                />

                <div className="flex items-center gap-2 self-stretch sm:self-auto">
                  <span className="text-xs text-[#64748B]">Status:</span>
                  <select
                    value={invoiceStatusFilter}
                    onChange={(e) => setInvoiceStatusFilter(e.target.value)}
                    className="text-xs px-3 py-1.5 rounded-xl border border-[#CCD8D0] bg-white text-[#102A43] focus:outline-hidden focus:border-[#2563EB]"
                  >
                    <option value="all">All Invoices</option>
                    <option value="draft">Draft</option>
                    <option value="issued">Issued / Due</option>
                    <option value="partially_paid">Partially Paid</option>
                    <option value="paid">Paid in Full</option>
                    <option value="overdue">Overdue</option>
                    <option value="void">Void</option>
                  </select>
                </div>
              </div>

              {/* Invoices Table */}
              <Card className="p-0 bg-white border border-[#E2E8F0] overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#64748B]">
                      <tr>
                        <th className="py-3 px-4 font-bold uppercase tracking-wider">Invoice #</th>
                        <th className="py-3 px-4 font-bold uppercase tracking-wider">Property</th>
                        <th className="py-3 px-4 font-bold uppercase tracking-wider">Resident</th>
                        <th className="py-3 px-4 font-bold uppercase tracking-wider">Due Date</th>
                        <th className="py-3 px-4 font-bold uppercase tracking-wider">Total</th>
                        <th className="py-3 px-4 font-bold uppercase tracking-wider">Balance</th>
                        <th className="py-3 px-4 font-bold uppercase tracking-wider">Status</th>
                        <th className="py-3 px-4 font-bold uppercase tracking-wider text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EFF6FF]">
                      {invoices
                        .filter((inv) => {
                          if (invoiceStatusFilter !== 'all' && inv.status !== invoiceStatusFilter) return false;
                          if (searchQuery) {
                            const q = searchQuery.toLowerCase();
                            const matchNum = inv.invoiceNumber.toLowerCase().includes(q);
                            const matchProp = inv.property?.name?.toLowerCase().includes(q);
                            const matchTen = inv.tenant?.fullName?.toLowerCase().includes(q);
                            return matchNum || matchProp || matchTen;
                          }
                          return true;
                        })
                        .map((inv) => (
                          <tr key={inv.id} className="hover:bg-[#F8FAFC]">
                            <td className="py-3.5 px-4 font-bold text-[#2563EB]">
                              <Link href={`/workspace/finance/invoices/${inv.id}`} className="hover:underline">
                                #{inv.invoiceNumber}
                              </Link>
                            </td>
                            <td className="py-3.5 px-4 font-medium text-[#102A43]">
                              {inv.property?.name || 'Property'}
                            </td>
                            <td className="py-3.5 px-4 text-[#172B4D]">
                              {inv.tenant?.fullName || 'Resident'}
                            </td>
                            <td className="py-3.5 px-4 text-[#172B4D]">
                              {formatDate(inv.dueDate)}
                            </td>
                            <td className="py-3.5 px-4 font-bold text-[#2563EB]">
                              {formatMinorUnitsToInr(inv.totalMinor)}
                            </td>
                            <td className="py-3.5 px-4 font-semibold text-amber-700">
                              {formatMinorUnitsToInr(inv.balanceMinor)}
                            </td>
                            <td className="py-3.5 px-4">
                              {invoiceBadge(inv.status)}
                            </td>
                            <td className="py-3.5 px-4 text-right space-x-2">
                              {canManageInvoices && inv.status === 'draft' && (
                                <button
                                  onClick={() => handleIssueInvoice(inv.id)}
                                  className="text-xs font-semibold text-[#2563EB] hover:underline"
                                >
                                  Issue
                                </button>
                              )}
                              {(inv.status === 'issued' || inv.status === 'partially_paid') && (
                                <button
                                  onClick={() => handleOpenRecordPayment(inv)}
                                  className="text-xs font-semibold text-[#2563EB] hover:underline"
                                >
                                  Pay
                                </button>
                              )}
                              <Link
                                href={`/workspace/finance/invoices/${inv.id}`}
                                className="text-xs font-semibold text-[#172B4D] hover:text-[#2563EB] hover:underline"
                              >
                                View &rarr;
                              </Link>
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            </div>
          )}

          {/* TAB 3: PAYMENTS */}
          {activeTab === 'payments' && (
            <div className="space-y-4">
              {/* Payment Filters */}
              <div className="flex flex-col sm:flex-row gap-3 justify-between items-center">
                <input
                  type="text"
                  placeholder="Search reference or invoice..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full sm:w-80 text-xs px-3.5 py-2 rounded-xl border border-[#CCD8D0] bg-white focus:outline-hidden focus:border-[#2563EB]"
                />

                <div className="flex items-center gap-2 self-stretch sm:self-auto">
                  <span className="text-xs text-[#64748B]">Status:</span>
                  <select
                    value={paymentStatusFilter}
                    onChange={(e) => setPaymentStatusFilter(e.target.value)}
                    className="text-xs px-3 py-1.5 rounded-xl border border-[#CCD8D0] bg-white text-[#102A43] focus:outline-hidden focus:border-[#2563EB]"
                  >
                    <option value="all">All Payments</option>
                    <option value="submitted">Submitted</option>
                    <option value="verified">Verified</option>
                    <option value="rejected">Rejected</option>
                    <option value="reversed">Reversed</option>
                  </select>
                </div>
              </div>

              {/* Payments Table */}
              <Card className="p-0 bg-white border border-[#E2E8F0] overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#64748B]">
                      <tr>
                        <th className="py-3 px-4 font-bold uppercase tracking-wider">Date</th>
                        <th className="py-3 px-4 font-bold uppercase tracking-wider">Mode</th>
                        <th className="py-3 px-4 font-bold uppercase tracking-wider">Amount</th>
                        <th className="py-3 px-4 font-bold uppercase tracking-wider">Invoice #</th>
                        <th className="py-3 px-4 font-bold uppercase tracking-wider">Reference / UTR</th>
                        <th className="py-3 px-4 font-bold uppercase tracking-wider">Status</th>
                        <th className="py-3 px-4 font-bold uppercase tracking-wider text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EFF6FF]">
                      {payments
                        .filter((p) => {
                          if (paymentStatusFilter !== 'all' && p.status !== paymentStatusFilter) return false;
                          if (searchQuery) {
                            const q = searchQuery.toLowerCase();
                            const matchRef = p.reference?.toLowerCase().includes(q);
                            const matchInv = p.invoice?.invoiceNumber?.toLowerCase().includes(q);
                            return matchRef || matchInv;
                          }
                          return true;
                        })
                        .map((p) => (
                          <tr key={p.id} className="hover:bg-[#F8FAFC]">
                            <td className="py-3.5 px-4 text-[#102A43]">
                              {formatDate(p.paymentDate)}
                            </td>
                            <td className="py-3.5 px-4 font-bold uppercase text-[#2563EB]">
                              {p.mode}
                            </td>
                            <td className="py-3.5 px-4 font-bold text-emerald-700">
                              {formatMinorUnitsToInr(p.amountMinor)}
                            </td>
                            <td className="py-3.5 px-4 font-medium text-[#172B4D]">
                              {p.invoice ? (
                                <Link href={`/workspace/finance/invoices/${p.invoice.id}`} className="hover:underline">
                                  #{p.invoice.invoiceNumber}
                                </Link>
                              ) : (
                                '—'
                              )}
                            </td>
                            <td className="py-3.5 px-4 font-mono text-[#64748B]">
                              {p.reference || '—'}
                            </td>
                            <td className="py-3.5 px-4">
                              {paymentBadge(p.status)}
                            </td>
                            <td className="py-3.5 px-4 text-right space-x-2">
                              {p.proofUrl && (
                                <a
                                  href={p.proofUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-xs font-semibold text-[#2563EB] underline"
                                >
                                  Proof
                                </a>
                              )}
                              {canVerifyPayments && p.status === 'submitted' && (
                                <button
                                  onClick={() => {
                                    setSelectedPaymentForAction(p);
                                    setShowVerifyModal(true);
                                  }}
                                  className="text-xs font-semibold text-[#2563EB] hover:underline"
                                >
                                  Audit & Verify
                                </button>
                              )}
                              {canVerifyPayments && p.status === 'verified' && (
                                <button
                                  onClick={() => {
                                    setSelectedPaymentForAction(p);
                                    setShowReverseModal(true);
                                  }}
                                  className="text-xs font-semibold text-red-700 hover:underline"
                                >
                                  Reverse
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            </div>
          )}

          {/* TAB 4: DEPOSITS */}
          {activeTab === 'deposits' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row gap-3 justify-between items-center">
                <input
                  type="text"
                  placeholder="Search deposits..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full sm:w-80 text-xs px-3.5 py-2 rounded-xl border border-[#CCD8D0] bg-white focus:outline-hidden focus:border-[#2563EB]"
                />

                <div className="flex items-center gap-2 self-stretch sm:self-auto">
                  <span className="text-xs text-[#64748B]">Status:</span>
                  <select
                    value={depositStatusFilter}
                    onChange={(e) => setDepositStatusFilter(e.target.value)}
                    className="text-xs px-3 py-1.5 rounded-xl border border-[#CCD8D0] bg-white text-[#102A43] focus:outline-hidden focus:border-[#2563EB]"
                  >
                    <option value="all">All Deposits</option>
                    <option value="held">Held</option>
                    <option value="settled">Settled</option>
                    <option value="refunded">Refunded in Full</option>
                    <option value="partially_refunded">Partially Refunded</option>
                    <option value="forfeited">Forfeited</option>
                  </select>

                  {canManageDeposits && (
                    <Button
                      size="sm"
                      onClick={() => {
                        if (properties.length > 0 && !depositPropId) setDepositPropId(properties[0].id);
                        if (tenants.length > 0 && !depositTenantId) setDepositTenantId(tenants[0].id);
                        setShowCreateDepositModal(true);
                      }}
                    >
                      + Record Deposit
                    </Button>
                  )}
                </div>
              </div>

              {/* Deposits Table */}
              <Card className="p-0 bg-white border border-[#E2E8F0] overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#64748B]">
                      <tr>
                        <th className="py-3 px-4 font-bold uppercase tracking-wider">Date Recorded</th>
                        <th className="py-3 px-4 font-bold uppercase tracking-wider">Resident</th>
                        <th className="py-3 px-4 font-bold uppercase tracking-wider">Property</th>
                        <th className="py-3 px-4 font-bold uppercase tracking-wider">Deposit Held</th>
                        <th className="py-3 px-4 font-bold uppercase tracking-wider">Deductions</th>
                        <th className="py-3 px-4 font-bold uppercase tracking-wider">Refunded</th>
                        <th className="py-3 px-4 font-bold uppercase tracking-wider">Status</th>
                        <th className="py-3 px-4 font-bold uppercase tracking-wider text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EFF6FF]">
                      {deposits
                        .filter((d) => {
                          if (depositStatusFilter !== 'all' && d.status !== depositStatusFilter) return false;
                          return true;
                        })
                        .map((d) => (
                          <tr key={d.id} className="hover:bg-[#F8FAFC]">
                            <td className="py-3.5 px-4 text-[#102A43]">
                              {formatDate(d.createdAt)}
                            </td>
                            <td className="py-3.5 px-4 font-medium text-[#102A43]">
                              {d.tenant?.fullName || 'Resident'}
                            </td>
                            <td className="py-3.5 px-4 text-[#172B4D]">
                              {d.property?.name || 'Property'}
                            </td>
                            <td className="py-3.5 px-4 font-bold text-[#2563EB]">
                              {formatMinorUnitsToInr(d.amountMinor)}
                            </td>
                            <td className="py-3.5 px-4 font-semibold text-amber-700">
                              {formatMinorUnitsToInr(d.totalDeductionsMinor)}
                            </td>
                            <td className="py-3.5 px-4 font-bold text-emerald-700">
                              {formatMinorUnitsToInr(d.refundedAmountMinor)}
                            </td>
                            <td className="py-3.5 px-4">
                              {depositBadge(d.status)}
                            </td>
                            <td className="py-3.5 px-4 text-right">
                              {canManageDeposits && d.status === 'held' && (
                                <button
                                  onClick={() => handleOpenSettleModal(d)}
                                  className="text-xs font-semibold text-[#2563EB] hover:underline"
                                >
                                  Settle / Deduct
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            </div>
          )}
        </>
      )}

      {/* MODAL 1: Create Invoice */}
      {showCreateInvoiceModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl border border-[#E2E8F0] space-y-4 max-h-[90vh] overflow-y-auto">
            <h3 className="text-base font-bold text-[#2563EB]">
              Create Rent Invoice
            </h3>
            <p className="text-xs text-[#64748B]">
              Generate a structured rent invoice for an onboarded resident with itemized charges.
            </p>

            <form onSubmit={handleCreateInvoice} className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-[#102A43] block mb-1">
                  Property *
                </label>
                <select
                  required
                  value={formPropertyId}
                  onChange={(e) => setFormPropertyId(e.target.value)}
                  className="w-full text-xs px-3 py-2 rounded-xl border border-[#CCD8D0] focus:outline-hidden focus:border-[#2563EB]"
                >
                  <option value="">Select Property...</option>
                  {properties.map((p) => (
                    <option key={p.id} value={p.id}>{p.name} ({p.city})</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-[#102A43] block mb-1">
                  Resident / Tenant *
                </label>
                <select
                  required
                  value={formTenantId}
                  onChange={(e) => setFormTenantId(e.target.value)}
                  className="w-full text-xs px-3 py-2 rounded-xl border border-[#CCD8D0] focus:outline-hidden focus:border-[#2563EB]"
                >
                  <option value="">Select Resident...</option>
                  {tenants.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.profileSnapshot.fullName} ({t.profileSnapshot.phone})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-[#102A43] block mb-1">
                    Period Start *
                  </label>
                  <input
                    type="date"
                    required
                    value={formPeriodStart}
                    onChange={(e) => setFormPeriodStart(e.target.value)}
                    className="w-full text-xs px-3 py-2 rounded-xl border border-[#CCD8D0] focus:outline-hidden focus:border-[#2563EB]"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-[#102A43] block mb-1">
                    Period End *
                  </label>
                  <input
                    type="date"
                    required
                    value={formPeriodEnd}
                    onChange={(e) => setFormPeriodEnd(e.target.value)}
                    className="w-full text-xs px-3 py-2 rounded-xl border border-[#CCD8D0] focus:outline-hidden focus:border-[#2563EB]"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-[#102A43] block mb-1">
                  Payment Due Date *
                </label>
                <input
                  type="date"
                  required
                  value={formDueDate}
                  onChange={(e) => setFormDueDate(e.target.value)}
                  className="w-full text-xs px-3 py-2 rounded-xl border border-[#CCD8D0] focus:outline-hidden focus:border-[#2563EB]"
                />
              </div>

              {/* Dynamic Line Items */}
              <div className="space-y-2 pt-2 border-t border-[#EFF6FF]">
                <div className="flex justify-between items-center">
                  <label className="text-xs font-bold text-[#2563EB] uppercase tracking-wider">
                    Line Items
                  </label>
                  <button
                    type="button"
                    onClick={handleAddLineItem}
                    className="text-xs font-semibold text-[#2563EB] hover:underline"
                  >
                    + Add Charge
                  </button>
                </div>

                {formLineItems.map((item, idx) => (
                  <div key={idx} className="flex gap-2 items-center text-xs">
                    <select
                      value={item.category || 'rent'}
                      onChange={(e) => handleLineItemChange(idx, 'category', e.target.value)}
                      className="w-28 px-2 py-1.5 rounded-lg border border-[#CCD8D0]"
                    >
                      <option value="rent">Rent</option>
                      <option value="maintenance">Maintenance</option>
                      <option value="utility">Utility</option>
                      <option value="deposit">Deposit</option>
                      <option value="other">Other</option>
                    </select>

                    <input
                      type="text"
                      placeholder="Description"
                      required
                      value={item.description}
                      onChange={(e) => handleLineItemChange(idx, 'description', e.target.value)}
                      className="flex-1 px-2.5 py-1.5 rounded-lg border border-[#CCD8D0]"
                    />

                    <input
                      type="number"
                      placeholder="Amount ₹"
                      required
                      min="1"
                      value={item.amountMinor / 100}
                      onChange={(e) => handleLineItemChange(idx, 'amountMinor', e.target.value)}
                      className="w-24 px-2.5 py-1.5 rounded-lg border border-[#CCD8D0]"
                    />

                    {formLineItems.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveLineItem(idx)}
                        className="text-red-500 font-bold px-1 hover:text-red-700"
                      >
                        &times;
                      </button>
                    )}
                  </div>
                ))}

                <div className="text-right text-xs font-bold text-[#2563EB] pt-1">
                  Total: {formatMinorUnitsToInr(formLineItems.reduce((acc, i) => acc + i.amountMinor, 0))}
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-[#102A43] block mb-1">
                  Initial Status
                </label>
                <select
                  value={formInvoiceStatus}
                  onChange={(e) => setFormInvoiceStatus(e.target.value as 'draft' | 'issued')}
                  className="w-full text-xs px-3 py-2 rounded-xl border border-[#CCD8D0] focus:outline-hidden focus:border-[#2563EB]"
                >
                  <option value="draft">Draft (Private, review before issuing)</option>
                  <option value="issued">Issued (Visible to resident immediately)</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-[#102A43] block mb-1">
                  Notes
                </label>
                <textarea
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  rows={2}
                  className="w-full text-xs px-3.5 py-2 rounded-xl border border-[#CCD8D0] focus:outline-hidden focus:border-[#2563EB]"
                  placeholder="Additional billing terms..."
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setShowCreateInvoiceModal(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={isCreatingInvoice}
                >
                  {isCreatingInvoice ? 'Creating...' : 'Create Invoice'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: Record Payment */}
      {showRecordPaymentModal && selectedInvoiceForPay && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-[#E2E8F0] space-y-4">
            <h3 className="text-base font-bold text-[#2563EB]">
              Record Payment on Invoice #{selectedInvoiceForPay.invoiceNumber}
            </h3>
            <p className="text-xs text-[#64748B]">
              Outstanding balance: {formatMinorUnitsToInr(selectedInvoiceForPay.balanceMinor)}.
            </p>

            <form onSubmit={handleSubmitRecordPayment} className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-[#102A43] block mb-1">
                  Amount in Rupees (₹) *
                </label>
                <input
                  type="number"
                  step="any"
                  required
                  min="1"
                  max={selectedInvoiceForPay.balanceMinor / 100}
                  value={payAmountRupees}
                  onChange={(e) => setPayAmountRupees(e.target.value)}
                  className="w-full text-sm px-3.5 py-2 rounded-xl border border-[#CCD8D0] focus:outline-hidden focus:border-[#2563EB]"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-[#102A43] block mb-1">
                  Payment Mode *
                </label>
                <select
                  value={payMode}
                  onChange={(e) => setPayMode(e.target.value as PaymentMode)}
                  className="w-full text-sm px-3 py-2 rounded-xl border border-[#CCD8D0] focus:outline-hidden focus:border-[#2563EB]"
                >
                  <option value="upi">UPI / QR Code</option>
                  <option value="bank_transfer">Bank Transfer / NEFT / IMPS</option>
                  <option value="cash">Cash Receipt</option>
                  <option value="cheque">Cheque</option>
                  <option value="other">Other</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-[#102A43] block mb-1">
                  Reference / UTR Number
                </label>
                <input
                  type="text"
                  value={payReference}
                  onChange={(e) => setPayReference(e.target.value)}
                  className="w-full text-sm px-3.5 py-2 rounded-xl border border-[#CCD8D0] focus:outline-hidden focus:border-[#2563EB]"
                  placeholder="e.g. UPI Ref / Bank UTR"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-[#102A43] block mb-1">
                  Payment Proof / Receipt URL
                </label>
                <input
                  type="url"
                  value={payProofUrl}
                  onChange={(e) => setPayProofUrl(e.target.value)}
                  className="w-full text-sm px-3.5 py-2 rounded-xl border border-[#CCD8D0] focus:outline-hidden focus:border-[#2563EB]"
                  placeholder="https://example.com/receipt.jpg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setShowRecordPaymentModal(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={isRecordingPayment}
                >
                  {isRecordingPayment ? 'Recording...' : 'Submit Claim'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: Verify / Reject Payment */}
      {showVerifyModal && selectedPaymentForAction && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-[#E2E8F0] space-y-4">
            <h3 className="text-base font-bold text-[#2563EB]">
              Audit Payment Claim
            </h3>
            <p className="text-xs text-[#64748B]">
              Verify or reject offline claim of {formatMinorUnitsToInr(selectedPaymentForAction.amountMinor)} ({selectedPaymentForAction.mode}).
            </p>

            <form onSubmit={handleVerifyOrRejectPayment} className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-[#102A43] block mb-1">
                  Audit Decision *
                </label>
                <div className="flex gap-4">
                  <label className="flex items-center gap-1.5 text-xs text-[#102A43] cursor-pointer">
                    <input
                      type="radio"
                      name="verifyAction"
                      checked={verifyAction === 'verify'}
                      onChange={() => setVerifyAction('verify')}
                    />
                    Verify & Credit Balance
                  </label>
                  <label className="flex items-center gap-1.5 text-xs text-red-700 cursor-pointer">
                    <input
                      type="radio"
                      name="verifyAction"
                      checked={verifyAction === 'reject'}
                      onChange={() => setVerifyAction('reject')}
                    />
                    Reject Claim
                  </label>
                </div>
              </div>

              {verifyAction === 'reject' && (
                <div>
                  <label className="text-xs font-semibold text-red-700 block mb-1">
                    Rejection Reason * (Min 3 characters)
                  </label>
                  <textarea
                    required
                    minLength={3}
                    value={rejectionReason}
                    onChange={(e) => setRejectionReason(e.target.value)}
                    rows={2}
                    className="w-full text-xs px-3.5 py-2 rounded-xl border border-red-300 focus:outline-hidden focus:border-red-600"
                    placeholder="e.g. Bank statement does not show matching UTR reference."
                  />
                </div>
              )}

              <div>
                <label className="text-xs font-semibold text-[#102A43] block mb-1">
                  Audit Note (Optional)
                </label>
                <input
                  type="text"
                  value={verificationNote}
                  onChange={(e) => setVerificationNote(e.target.value)}
                  className="w-full text-xs px-3.5 py-2 rounded-xl border border-[#CCD8D0] focus:outline-hidden focus:border-[#2563EB]"
                  placeholder="e.g. Matched with HDFC Bank statement."
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setShowVerifyModal(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={isVerifying}
                >
                  {isVerifying ? 'Saving...' : 'Confirm Decision'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 4: Reverse Payment */}
      {showReverseModal && selectedPaymentForAction && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-[#E2E8F0] space-y-4">
            <h3 className="text-base font-bold text-red-700">
              Reverse Verified Payment
            </h3>
            <p className="text-xs text-[#64748B]">
              Reversing restores the {formatMinorUnitsToInr(selectedPaymentForAction.amountMinor)} balance back to the invoice. This action is audited.
            </p>

            <form onSubmit={handleReversePayment} className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-[#102A43] block mb-1">
                  Reversal Reason * (Min 3 characters)
                </label>
                <textarea
                  required
                  minLength={3}
                  value={reversalReason}
                  onChange={(e) => setReversalReason(e.target.value)}
                  rows={3}
                  className="w-full text-xs px-3.5 py-2 rounded-xl border border-[#CCD8D0] focus:outline-hidden focus:border-red-600"
                  placeholder="e.g. Bank chargeback / Cheque bounced."
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setShowReverseModal(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="secondary"
                  className="!bg-red-50 !text-red-700 !border-red-200 hover:!bg-red-100"
                  size="sm"
                  disabled={isReversing || reversalReason.trim().length < 3}
                >
                  {isReversing ? 'Reversing...' : 'Confirm Reversal'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 5: Create Deposit */}
      {showCreateDepositModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-[#E2E8F0] space-y-4">
            <h3 className="text-base font-bold text-[#2563EB]">
              Record Security Deposit
            </h3>
            <p className="text-xs text-[#64748B]">
              Record security deposit received from resident, held until move-out settlement.
            </p>

            <form onSubmit={handleCreateDeposit} className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-[#102A43] block mb-1">
                  Property *
                </label>
                <select
                  required
                  value={depositPropId}
                  onChange={(e) => setDepositPropId(e.target.value)}
                  className="w-full text-xs px-3 py-2 rounded-xl border border-[#CCD8D0] focus:outline-hidden focus:border-[#2563EB]"
                >
                  <option value="">Select Property...</option>
                  {properties.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-[#102A43] block mb-1">
                  Resident / Tenant *
                </label>
                <select
                  required
                  value={depositTenantId}
                  onChange={(e) => setDepositTenantId(e.target.value)}
                  className="w-full text-xs px-3 py-2 rounded-xl border border-[#CCD8D0] focus:outline-hidden focus:border-[#2563EB]"
                >
                  <option value="">Select Resident...</option>
                  {tenants.map((t) => (
                    <option key={t.id} value={t.id}>{t.profileSnapshot.fullName}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-[#102A43] block mb-1">
                  Deposit Amount in Rupees (₹) *
                </label>
                <input
                  type="number"
                  required
                  min="0"
                  value={depositAmountRupees}
                  onChange={(e) => setDepositAmountRupees(e.target.value)}
                  className="w-full text-xs px-3 py-2 rounded-xl border border-[#CCD8D0] focus:outline-hidden focus:border-[#2563EB]"
                  placeholder="e.g. 10000"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-[#102A43] block mb-1">
                  Notes
                </label>
                <textarea
                  value={depositNotes}
                  onChange={(e) => setDepositNotes(e.target.value)}
                  rows={2}
                  className="w-full text-xs px-3.5 py-2 rounded-xl border border-[#CCD8D0] focus:outline-hidden focus:border-[#2563EB]"
                  placeholder="e.g. 2 months refundable security deposit."
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setShowCreateDepositModal(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={isCreatingDeposit}
                >
                  {isCreatingDeposit ? 'Recording...' : 'Record Deposit'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 6: Settle Deposit */}
      {showSettleModal && selectedDepositForSettle && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl border border-[#E2E8F0] space-y-4 max-h-[90vh] overflow-y-auto">
            <h3 className="text-base font-bold text-[#2563EB]">
              Move-Out Deposit Settlement
            </h3>
            <p className="text-xs text-[#64748B]">
              Original deposit: <span className="font-bold text-[#2563EB]">{formatMinorUnitsToInr(selectedDepositForSettle.amountMinor)}</span>. Add itemized deductions (damages, cleaning, unpaid dues) and calculate refund.
            </p>

            <form onSubmit={handleSettleDeposit} className="space-y-4">
              <div className="space-y-2">
                <div className="flex justify-between items-center">
                  <label className="text-xs font-bold text-[#2563EB] uppercase tracking-wider">
                    Deductions & Recoveries
                  </label>
                  <button
                    type="button"
                    onClick={handleAddDeduction}
                    className="text-xs font-semibold text-[#2563EB] hover:underline"
                  >
                    + Add Deduction
                  </button>
                </div>

                {settleDeductions.length === 0 ? (
                  <p className="text-xs text-[#64748B] py-2 bg-[#F8FAFC] rounded-xl px-3 border border-dashed border-[#CCD8D0]">
                    No deductions added. Full deposit will be marked for refund.
                  </p>
                ) : (
                  settleDeductions.map((item, idx) => (
                    <div key={idx} className="flex gap-2 items-center text-xs">
                      <input
                        type="text"
                        placeholder="Reason (e.g. Wall painting)"
                        required
                        value={item.reason}
                        onChange={(e) => handleDeductionChange(idx, 'reason', e.target.value)}
                        className="flex-1 px-2.5 py-1.5 rounded-lg border border-[#CCD8D0]"
                      />
                      <input
                        type="number"
                        placeholder="Amount ₹"
                        required
                        min="1"
                        value={item.amountMinor / 100}
                        onChange={(e) => handleDeductionChange(idx, 'amountMinor', e.target.value)}
                        className="w-24 px-2.5 py-1.5 rounded-lg border border-[#CCD8D0]"
                      />
                      <button
                        type="button"
                        onClick={() => handleRemoveDeduction(idx)}
                        className="text-red-500 font-bold px-1 hover:text-red-700"
                      >
                        &times;
                      </button>
                    </div>
                  ))
                )}
              </div>

              {/* Settlement Summary Calculation */}
              <div className="p-3 bg-[#F8FAFC] rounded-xl text-xs space-y-1">
                <div className="flex justify-between">
                  <span className="text-[#64748B]">Total Deposit:</span>
                  <span className="font-semibold">{formatMinorUnitsToInr(selectedDepositForSettle.amountMinor)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#64748B]">Total Deductions:</span>
                  <span className="font-semibold text-amber-700">
                    -{formatMinorUnitsToInr(settleDeductions.reduce((acc, d) => acc + d.amountMinor, 0))}
                  </span>
                </div>
                <div className="flex justify-between border-t border-[#CCD8D0] pt-1 font-bold">
                  <span className="text-[#2563EB]">Refundable Amount:</span>
                  <span className="text-emerald-700">
                    {formatMinorUnitsToInr(
                      Math.max(
                        0,
                        selectedDepositForSettle.amountMinor -
                          settleDeductions.reduce((acc, d) => acc + d.amountMinor, 0)
                      )
                    )}
                  </span>
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-[#102A43] block mb-1">
                  Settlement Notes / Observations
                </label>
                <textarea
                  value={settleNotes}
                  onChange={(e) => setSettleNotes(e.target.value)}
                  rows={2}
                  className="w-full text-xs px-3.5 py-2 rounded-xl border border-[#CCD8D0] focus:outline-hidden focus:border-[#2563EB]"
                  placeholder="e.g. Move-out inspection signed by tenant."
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setShowSettleModal(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={isSettling}
                >
                  {isSettling ? 'Settling...' : 'Confirm Settlement'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function FinanceWorkspacePage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-sm text-[#172B4D]">Loading financial records...</div>}>
      <FinanceContent />
    </Suspense>
  );
}
