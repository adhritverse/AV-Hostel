'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useAuth } from '@clerk/nextjs';
import { useWorkspace } from '../../../hooks/useWorkspace';
import { AppShell } from '../../../components/shell/AppShell';
import { notificationApi } from '../../../lib/notification-api';
import {
  SanitizedNotification,
  NotificationType,
  NotificationPaginationInfo,
} from '../../../types/notification';
import { Badge } from '../../../design-system/Badge';
import { Button } from '../../../design-system/Button';
import { formatDate } from '../../../lib/format';

const NOTIFICATION_TYPES: { label: string; value: NotificationType | 'all' }[] = [
  { label: 'All Categories', value: 'all' },
  { label: 'Bookings', value: 'booking' },
  { label: 'Payments', value: 'payment' },
  { label: 'Invoices', value: 'invoice' },
  { label: 'Complaints', value: 'complaint' },
  { label: 'Maintenance', value: 'maintenance' },
  { label: 'Notices', value: 'notice' },
  { label: 'Visitors', value: 'visitor' },
  { label: 'Attendance', value: 'attendance' },
  { label: 'Move-Out', value: 'move_out' },
  { label: 'Support', value: 'support' },
  { label: 'System', value: 'system' },
];

function getEntityLink(entityType?: string): string | null {
  if (!entityType) return null;
  const lower = entityType.toLowerCase();
  if (lower.includes('booking')) return '/workspace/bookings';
  if (lower.includes('invoice') || lower.includes('payment') || lower.includes('deposit')) return '/workspace/finance';
  if (lower.includes('complaint') || lower.includes('maintenance')) return '/workspace/operations';
  if (lower.includes('notice')) return '/workspace/notices';
  if (lower.includes('visitor')) return '/workspace/visitors';
  if (lower.includes('attendance')) return '/workspace/attendance';
  if (lower.includes('move_out') || lower.includes('moveout')) return '/workspace/move-out';
  if (lower.includes('support')) return '/workspace/support';
  if (lower.includes('agreement')) return '/workspace/agreements';
  if (lower.includes('allocation')) return '/workspace/allocations';
  if (lower.includes('tenant')) return '/workspace/tenants';
  if (lower.includes('property')) return '/workspace/properties';
  return null;
}

function NotificationsContent() {
  const { getToken } = useAuth();
  const { activeRoleKey } = useWorkspace();

  const [notifications, setNotifications] = useState<SanitizedNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [pagination, setPagination] = useState<NotificationPaginationInfo>({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 1,
  });

  const [filterRead, setFilterRead] = useState<'all' | 'unread' | 'read'>('all');
  const [filterType, setFilterType] = useState<NotificationType | 'all'>('all');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isActionLoading, setIsActionLoading] = useState(false);

  const fetchNotifications = useCallback(
    async (page = 1) => {
      try {
        setIsLoading(true);
        setError(null);
        const token = await getToken();
        if (!token) return;

        const res = await notificationApi.listNotifications(
          token,
          {
            read: filterRead === 'all' ? undefined : filterRead === 'unread' ? 'false' : 'true',
            type: filterType === 'all' ? undefined : filterType,
            page,
            limit: 20,
          },
          activeRoleKey || undefined
        );

        setNotifications(res.notifications);
        setUnreadCount(res.unreadCount);
        setPagination(res.pagination);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load notifications.');
      } finally {
        setIsLoading(false);
      }
    },
    [getToken, activeRoleKey, filterRead, filterType]
  );

  useEffect(() => {
    queueMicrotask(() => {
      fetchNotifications(1);
    });
  }, [fetchNotifications]);

  const handleMarkAsRead = async (id: string) => {
    try {
      const token = await getToken();
      if (!token) return;
      await notificationApi.markAsRead(token, id, activeRoleKey || undefined);
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, isRead: true, readAt: new Date().toISOString() } : n))
      );
      setUnreadCount((c) => Math.max(0, c - 1));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to mark notification read.');
    }
  };

  const handleMarkAllAsRead = async () => {
    try {
      setIsActionLoading(true);
      const token = await getToken();
      if (!token) return;
      await notificationApi.markAllAsRead(token, activeRoleKey || undefined);
      setNotifications((prev) =>
        prev.map((n) => ({ ...n, isRead: true, readAt: new Date().toISOString() }))
      );
      setUnreadCount(0);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to mark all notifications read.');
    } finally {
      setIsActionLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header bar */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-6 rounded-2xl border border-[#E2E8F0] shadow-xs">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold text-[#102A43]">Notifications</h1>
            {unreadCount > 0 && (
              <Badge variant="lime">
                {unreadCount} unread
              </Badge>
            )}
          </div>
          <p className="text-sm text-[#64748B] mt-1">
            Real-time activity alerts, booking updates, payment invoices, and operational notices.
          </p>
        </div>

        {unreadCount > 0 && (
          <Button
            variant="secondary"
            size="sm"
            onClick={handleMarkAllAsRead}
            disabled={isActionLoading}
          >
            {isActionLoading ? 'Marking...' : 'Mark All as Read'}
          </Button>
        )}
      </div>

      {/* Error state */}
      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700 flex justify-between items-center">
          <span>{error}</span>
          <button onClick={() => setError(null)} className="font-bold text-red-800 hover:underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Filter toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white p-4 rounded-xl border border-[#E2E8F0]">
        {/* Read state tabs */}
        <div className="flex items-center gap-1.5 p-1 bg-[#F4F7F5] rounded-lg">
          {(['all', 'unread', 'read'] as const).map((r) => (
            <button
              key={r}
              onClick={() => setFilterRead(r)}
              className={`px-3 py-1.5 text-xs font-bold rounded-md transition-colors ${
                filterRead === r
                  ? 'bg-white text-[#2563EB] shadow-xs'
                  : 'text-[#64748B] hover:text-[#102A43]'
              }`}
            >
              {r === 'all' ? 'All' : r === 'unread' ? 'Unread' : 'Read'}
            </button>
          ))}
        </div>

        {/* Category selector */}
        <div className="flex items-center gap-2">
          <label className="text-xs font-semibold text-[#64748B]">Category:</label>
          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value as NotificationType | 'all')}
            className="text-xs p-1.5 border border-[#E2E8F0] rounded-lg bg-[#FAFDFB] font-medium"
          >
            {NOTIFICATION_TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Notifications listing */}
      {isLoading ? (
        <div className="bg-white p-12 rounded-2xl border border-[#E2E8F0] text-center text-[#64748B]">
          <div className="animate-spin h-8 w-8 border-4 border-[#2563EB] border-t-transparent rounded-full mx-auto mb-4" />
          Loading notifications...
        </div>
      ) : notifications.length === 0 ? (
        <div className="bg-white p-12 rounded-2xl border border-[#E2E8F0] text-center space-y-3">
          <div className="h-12 w-12 rounded-full bg-[#F4F7F5] flex items-center justify-center mx-auto text-[#2563EB] font-bold text-xl">
            ✓
          </div>
          <h3 className="font-bold text-base text-[#102A43]">You are all caught up!</h3>
          <p className="text-xs text-[#64748B] max-w-sm mx-auto">
            No notifications match your active filter criteria. We will alert you when new activity occurs.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {notifications.map((item) => {
            const linkHref = getEntityLink(item.entityType);

            return (
              <div
                key={item.id}
                className={`p-4 rounded-xl border transition-all ${
                  item.isRead
                    ? 'bg-white border-[#E2E8F0] opacity-85'
                    : 'bg-[#F9FCFA] border-[#2563EB]/20 shadow-xs ring-1 ring-[#2563EB]/10'
                }`}
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-start gap-3">
                    {/* Unread dot */}
                    <div className="pt-1.5">
                      <span
                        className={`block h-2 w-2 rounded-full ${
                          item.isRead ? 'bg-transparent' : 'bg-[#10B981]'
                        }`}
                      />
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-sm text-[#102A43]">{item.title}</span>
                        <Badge variant="neutral">
                          {item.type.replace('_', ' ')}
                        </Badge>
                      </div>

                      <p className="text-xs text-[#4A5568] leading-relaxed max-w-2xl">
                        {item.body}
                      </p>

                      <div className="flex items-center gap-3 pt-1 text-[11px] text-[#64748B]">
                        <span>{formatDate(item.createdAt)}</span>
                        {item.entityType && (
                          <span>
                            Reference: <span className="font-mono">{item.entityType}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-2 shrink-0">
                    {linkHref && (
                      <Link
                        href={linkHref}
                        className="text-xs font-semibold px-2.5 py-1.5 rounded-lg bg-[#EFF6FF] text-[#2563EB] hover:bg-[#2563EB] hover:text-white transition-colors"
                      >
                        View Record →
                      </Link>
                    )}

                    {!item.isRead && (
                      <button
                        onClick={() => handleMarkAsRead(item.id)}
                        className="text-xs text-[#64748B] hover:text-[#2563EB] font-semibold px-2 py-1"
                        title="Mark as read"
                      >
                        Mark Read
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}

          {/* Pagination */}
          {pagination.totalPages > 1 && (
            <div className="flex justify-between items-center pt-4 px-2 text-xs text-[#64748B]">
              <span>
                Page {pagination.page} of {pagination.totalPages} ({pagination.total} total)
              </span>
              <div className="flex gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={pagination.page <= 1}
                  onClick={() => fetchNotifications(pagination.page - 1)}
                >
                  Previous
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={pagination.page >= pagination.totalPages}
                  onClick={() => fetchNotifications(pagination.page + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function NotificationsPage() {
  return (
    <AppShell>
      <NotificationsContent />
    </AppShell>
  );
}
