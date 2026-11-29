'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useAuth } from '@clerk/nextjs';
import { useWorkspace } from '../../../../../context/WorkspaceContext';
import { usePermissions } from '../../../../../hooks/usePermissions';
import { financeApi } from '../../../../../lib/finance-api';
import {
  SanitizedInvoice,
  InvoiceStatus,
  SanitizedManualPayment,
  PaymentMode,
  RecordManualPaymentPayload,
  VoidInvoicePayload,
  SanitizedLineItem,
} from '../../../../../types/finance';
import { Card } from '../../../../../design-system/Card';
import { Badge } from '../../../../../design-system/Badge';
import { Button } from '../../../../../design-system/Button';
import { formatMinorUnitsToInr, inrToMinorUnits, formatDate } from '../../../../../lib/format';

export default function InvoiceDetailPage() {
  const routeParams = useParams();
  const invoiceId = Array.isArray(routeParams.invoiceId)
    ? routeParams.invoiceId[0]
    : (routeParams.invoiceId as string);

  const { getToken } = useAuth();
  const { activeRoleKey } = useWorkspace();
  const { can } = usePermissions();

  const [invoice, setInvoice] = useState<SanitizedInvoice | null>(null);
  const [payments, setPayments] = useState<SanitizedManualPayment[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Modals state
  const [showVoidModal, setShowVoidModal] = useState(false);
  const [voidReason, setVoidReason] = useState('');
  const [isVoiding, setIsVoiding] = useState(false);

  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [payAmountRupees, setPayAmountRupees] = useState('');
  const [payMode, setPayMode] = useState<PaymentMode>('upi');
  const [payReference, setPayReference] = useState('');
  const [payProofUrl, setPayProofUrl] = useState('');
  const [payNotes, setPayNotes] = useState('');
  const [isRecordingPayment, setIsRecordingPayment] = useState(false);

  const canManageInvoices = can('finance.invoice.manage');
  const canRecordPayment = can('finance.payment.view');

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) return;

      const [invRes, payRes] = await Promise.all([
        financeApi.invoices.getInvoice(token, invoiceId, activeRoleKey || undefined),
        financeApi.payments.listPayments(token, { invoiceId }, activeRoleKey || undefined),
      ]);

      setInvoice(invRes.invoice);
      setPayments(payRes.payments);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to load invoice details.';
      setError(msg);
    } finally {
      setIsLoading(false);
    }
  }, [getToken, invoiceId, activeRoleKey]);

  useEffect(() => {
    queueMicrotask(() => {
      loadData();
    });
  }, [loadData]);

  // Issue Draft Invoice
  const handleIssueInvoice = async () => {
    try {
      const token = await getToken();
      if (!token) return;
      await financeApi.invoices.issueInvoice(token, invoiceId, activeRoleKey || undefined);
      setSuccessMessage('Invoice issued successfully.');
      loadData();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to issue invoice.');
    }
  };

  // Void Invoice
  const handleVoidInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!voidReason.trim() || voidReason.trim().length < 3) {
      setError('Void reason must be at least 3 characters.');
      return;
    }
    setIsVoiding(true);
    try {
      const token = await getToken();
      if (!token) return;
      const payload: VoidInvoicePayload = { voidReason: voidReason.trim() };
      await financeApi.invoices.voidInvoice(token, invoiceId, payload, activeRoleKey || undefined);
      setSuccessMessage('Invoice has been voided.');
      setShowVoidModal(false);
      setVoidReason('');
      loadData();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to void invoice.');
    } finally {
      setIsVoiding(false);
    }
  };

  // Record Payment
  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    const minorUnits = inrToMinorUnits(payAmountRupees);
    if (minorUnits <= 0) {
      setError('Payment amount must be greater than zero.');
      return;
    }
    if (invoice && minorUnits > invoice.balanceMinor) {
      setError(`Payment amount cannot exceed outstanding balance of ${formatMinorUnitsToInr(invoice.balanceMinor)}.`);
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

      await financeApi.invoices.recordManualPayment(token, invoiceId, payload, activeRoleKey || undefined);
      setSuccessMessage('Payment claim recorded successfully. Pending verification.');
      setShowPaymentModal(false);
      setPayAmountRupees('');
      setPayReference('');
      setPayProofUrl('');
      setPayNotes('');
      loadData();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to record payment.');
    } finally {
      setIsRecordingPayment(false);
    }
  };

  const statusBadge = (status: InvoiceStatus) => {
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

  if (isLoading) {
    return (
      <div className="p-8 text-center text-sm text-[#172B4D]">
        Loading invoice details...
      </div>
    );
  }

  if (error || !invoice) {
    return (
      <div className="space-y-4">
        <div className="p-4 bg-red-50 border border-red-200 text-red-700 rounded-xl text-sm">
          {error || 'Invoice not found.'}
        </div>
        <Link href="/workspace/finance" className="text-sm font-semibold text-[#2563EB] hover:underline">
          &larr; Back to Financial Hub
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Back Link & Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <Link
            href="/workspace/finance?tab=invoices"
            className="inline-flex items-center text-xs font-semibold text-[#172B4D] hover:text-[#2563EB] mb-2"
          >
            &larr; Back to Invoices
          </Link>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold text-[#2563EB] tracking-tight">
              Invoice #{invoice.invoiceNumber}
            </h1>
            {statusBadge(invoice.status)}
          </div>
          <p className="text-xs text-[#64748B] mt-0.5">
            Property: <span className="font-medium text-[#102A43]">{invoice.property?.name || 'Assigned Property'}</span>
            {invoice.tenant && (
              <> &bull; Resident: <span className="font-medium text-[#102A43]">{invoice.tenant.fullName}</span></>
            )}
          </p>
        </div>

        {/* Action Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {canManageInvoices && invoice.status === 'draft' && (
            <Button size="sm" onClick={handleIssueInvoice}>
              Issue Invoice
            </Button>
          )}

          {canRecordPayment && (invoice.status === 'issued' || invoice.status === 'partially_paid') && (
            <Button
              size="sm"
              onClick={() => {
                setPayAmountRupees((invoice.balanceMinor / 100).toString());
                setShowPaymentModal(true);
              }}
            >
              Record Payment
            </Button>
          )}

          {canManageInvoices && invoice.status !== 'void' && invoice.status !== 'paid' && (
            <Button
              size="sm"
              variant="secondary"
              className="!bg-red-50 !text-red-700 !border-red-200 hover:!bg-red-100"
              onClick={() => setShowVoidModal(true)}
            >
              Void Invoice
            </Button>
          )}
        </div>
      </div>

      {/* Messages */}
      {successMessage && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs flex justify-between items-center">
          <span>{successMessage}</span>
          <button onClick={() => setSuccessMessage(null)} className="text-emerald-600 hover:text-emerald-900 font-bold">&times;</button>
        </div>
      )}

      {/* Top Financial Stat Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="p-4 bg-white border border-[#E2E8F0]">
          <span className="text-[11px] font-bold text-[#64748B] uppercase tracking-wider block mb-1">
            Total Invoiced
          </span>
          <span className="text-2xl font-bold text-[#2563EB]">
            {formatMinorUnitsToInr(invoice.totalMinor)}
          </span>
          <span className="text-xs text-[#64748B] block mt-1">
            {invoice.lineItems.length} line item(s)
          </span>
        </Card>

        <Card className="p-4 bg-white border border-[#E2E8F0]">
          <span className="text-[11px] font-bold text-[#64748B] uppercase tracking-wider block mb-1">
            Balance Outstanding
          </span>
          <span className={`text-2xl font-bold ${invoice.balanceMinor > 0 ? 'text-amber-700' : 'text-emerald-700'}`}>
            {formatMinorUnitsToInr(invoice.balanceMinor)}
          </span>
          <span className="text-xs text-[#64748B] block mt-1">
            Due: {formatDate(invoice.dueDate)}
          </span>
        </Card>

        <Card className="p-4 bg-white border border-[#E2E8F0]">
          <span className="text-[11px] font-bold text-[#64748B] uppercase tracking-wider block mb-1">
            Amount Paid
          </span>
          <span className="text-2xl font-bold text-emerald-700">
            {formatMinorUnitsToInr(invoice.totalMinor - invoice.balanceMinor)}
          </span>
          <span className="text-xs text-[#64748B] block mt-1">
            {payments.filter((p) => p.status === 'verified').length} verified payment(s)
          </span>
        </Card>
      </div>

      {/* Billing Schedule & Terms Details */}
      <Card className="p-5 bg-white border border-[#E2E8F0] space-y-4">
        <h2 className="text-sm font-bold text-[#2563EB] uppercase tracking-wider">
          Billing Schedule & Period
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
          <div>
            <span className="text-[#64748B] block">Period Start:</span>
            <span className="font-semibold text-[#102A43]">{formatDate(invoice.periodStart)}</span>
          </div>
          <div>
            <span className="text-[#64748B] block">Period End:</span>
            <span className="font-semibold text-[#102A43]">{formatDate(invoice.periodEnd)}</span>
          </div>
          <div>
            <span className="text-[#64748B] block">Due Date:</span>
            <span className="font-semibold text-[#102A43]">{formatDate(invoice.dueDate)}</span>
          </div>
          <div>
            <span className="text-[#64748B] block">Issued At:</span>
            <span className="font-semibold text-[#102A43]">{formatDate(invoice.issuedAt)}</span>
          </div>
        </div>

        {invoice.notes && (
          <div className="p-3 bg-[#F8FAFC] rounded-xl text-xs text-[#172B4D]">
            <span className="font-bold text-[#2563EB]">Notes:</span> {invoice.notes}
          </div>
        )}

        {invoice.status === 'void' && invoice.voidReason && (
          <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-800">
            <span className="font-bold">Void Reason:</span> {invoice.voidReason}
          </div>
        )}
      </Card>

      {/* Itemized Line Items Table */}
      <Card className="p-5 bg-white border border-[#E2E8F0] space-y-4">
        <h2 className="text-sm font-bold text-[#2563EB] uppercase tracking-wider">
          Itemized Charges & Line Items
        </h2>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#E2E8F0] text-[#64748B]">
                <th className="py-2.5 font-bold uppercase tracking-wider">Category</th>
                <th className="py-2.5 font-bold uppercase tracking-wider">Description</th>
                <th className="py-2.5 font-bold uppercase tracking-wider text-right">Amount (INR)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFF6FF]">
              {invoice.lineItems.map((item: SanitizedLineItem, idx: number) => (
                <tr key={idx} className="hover:bg-[#F8FAFC]">
                  <td className="py-3 capitalize text-[#2563EB] font-semibold">
                    {item.category || 'rent'}
                  </td>
                  <td className="py-3 text-[#102A43]">
                    {item.description}
                  </td>
                  <td className="py-3 text-right font-bold text-[#2563EB]">
                    {formatMinorUnitsToInr(item.amountMinor)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-[#E2E8F0] font-bold text-sm">
                <td colSpan={2} className="py-3 text-[#2563EB]">Total Amount</td>
                <td className="py-3 text-right text-[#2563EB]">
                  {formatMinorUnitsToInr(invoice.totalMinor)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </Card>

      {/* Linked Payments Table */}
      <Card className="p-5 bg-white border border-[#E2E8F0] space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-[#2563EB] uppercase tracking-wider">
            Payment Transactions ({payments.length})
          </h2>
          {canRecordPayment && invoice.balanceMinor > 0 && (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                setPayAmountRupees((invoice.balanceMinor / 100).toString());
                setShowPaymentModal(true);
              }}
            >
              + Record Payment
            </Button>
          )}
        </div>

        {payments.length === 0 ? (
          <div className="p-6 text-center text-xs text-[#64748B] bg-[#F8FAFC] rounded-xl border border-dashed border-[#E2E8F0]">
            No payments recorded against this invoice yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-[#64748B]">
                  <th className="py-2.5 font-bold uppercase tracking-wider">Date</th>
                  <th className="py-2.5 font-bold uppercase tracking-wider">Mode</th>
                  <th className="py-2.5 font-bold uppercase tracking-wider">Amount</th>
                  <th className="py-2.5 font-bold uppercase tracking-wider">Reference</th>
                  <th className="py-2.5 font-bold uppercase tracking-wider">Status</th>
                  <th className="py-2.5 font-bold uppercase tracking-wider text-right">Proof</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFF6FF]">
                {payments.map((p) => (
                  <tr key={p.id} className="hover:bg-[#F8FAFC]">
                    <td className="py-3 text-[#102A43]">{formatDate(p.paymentDate)}</td>
                    <td className="py-3 uppercase font-medium text-[#172B4D]">{p.mode}</td>
                    <td className="py-3 font-bold text-[#2563EB]">{formatMinorUnitsToInr(p.amountMinor)}</td>
                    <td className="py-3 text-[#64748B] font-mono">{p.reference || '—'}</td>
                    <td className="py-3">
                      <Badge variant={p.status === 'verified' ? 'lime' : p.status === 'rejected' ? 'outline' : 'neutral'}>
                        {p.status}
                      </Badge>
                    </td>
                    <td className="py-3 text-right">
                      {p.proofUrl ? (
                        <a
                          href={p.proofUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-xs font-semibold text-[#2563EB] underline hover:text-[#1D4ED8]"
                        >
                          View Receipt
                        </a>
                      ) : (
                        <span className="text-[#A3B3A9]">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Record Payment Modal */}
      {showPaymentModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-[#E2E8F0] space-y-4">
            <h3 className="text-base font-bold text-[#2563EB]">
              Record Payment Claim
            </h3>
            <p className="text-xs text-[#64748B]">
              Enter the transaction details for this payment. Outstanding balance: {formatMinorUnitsToInr(invoice.balanceMinor)}.
            </p>

            <form onSubmit={handleRecordPayment} className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-[#102A43] block mb-1">
                  Amount in Rupees (₹) *
                </label>
                <input
                  type="number"
                  step="any"
                  required
                  min="1"
                  max={invoice.balanceMinor / 100}
                  value={payAmountRupees}
                  onChange={(e) => setPayAmountRupees(e.target.value)}
                  className="w-full text-sm px-3.5 py-2 rounded-xl border border-[#CCD8D0] focus:outline-hidden focus:border-[#2563EB]"
                  placeholder="e.g. 5000"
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
                  Transaction / UTR Reference
                </label>
                <input
                  type="text"
                  value={payReference}
                  onChange={(e) => setPayReference(e.target.value)}
                  className="w-full text-sm px-3.5 py-2 rounded-xl border border-[#CCD8D0] focus:outline-hidden focus:border-[#2563EB]"
                  placeholder="e.g. UPI Ref / Bank UTR Number"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-[#102A43] block mb-1">
                  Receipt / Proof URL
                </label>
                <input
                  type="url"
                  value={payProofUrl}
                  onChange={(e) => setPayProofUrl(e.target.value)}
                  className="w-full text-sm px-3.5 py-2 rounded-xl border border-[#CCD8D0] focus:outline-hidden focus:border-[#2563EB]"
                  placeholder="https://example.com/receipt.jpg"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-[#102A43] block mb-1">
                  Notes
                </label>
                <textarea
                  value={payNotes}
                  onChange={(e) => setPayNotes(e.target.value)}
                  rows={2}
                  className="w-full text-sm px-3.5 py-2 rounded-xl border border-[#CCD8D0] focus:outline-hidden focus:border-[#2563EB]"
                  placeholder="Additional notes..."
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setShowPaymentModal(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={isRecordingPayment}
                >
                  {isRecordingPayment ? 'Recording...' : 'Record Payment'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Void Invoice Modal */}
      {showVoidModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-[#E2E8F0] space-y-4">
            <h3 className="text-base font-bold text-red-700">
              Void Invoice #{invoice.invoiceNumber}
            </h3>
            <p className="text-xs text-[#64748B]">
              Voiding an invoice marks it cancelled and prevents further payment collections. This action is irreversible.
            </p>

            <form onSubmit={handleVoidInvoice} className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-[#102A43] block mb-1">
                  Void Reason * (Min 3 characters)
                </label>
                <textarea
                  required
                  minLength={3}
                  maxLength={500}
                  value={voidReason}
                  onChange={(e) => setVoidReason(e.target.value)}
                  rows={3}
                  className="w-full text-sm px-3.5 py-2 rounded-xl border border-[#CCD8D0] focus:outline-hidden focus:border-red-600"
                  placeholder="e.g. Tenant vacated early, billing revised."
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setShowVoidModal(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="secondary"
                  className="!bg-red-50 !text-red-700 !border-red-200 hover:!bg-red-100"
                  size="sm"
                  disabled={isVoiding || voidReason.trim().length < 3}
                >
                  {isVoiding ? 'Voiding...' : 'Confirm Void'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
