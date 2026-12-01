import {
  BookingCheckInStatus,
  BookingFilterPropertyOption,
  BookingQueryOptions,
  BookingSortBy,
  BookingStatus,
} from '../types/booking';

export type StatusFilterValue = 'all' | 'cancelled_rejected' | BookingStatus;

export interface BookingFilterState {
  search: string;
  statusFilter: StatusFilterValue;
  propertyId: string;
  checkInStatus: '' | BookingCheckInStatus;
  roomType: string;
  requestedFrom: string;
  requestedTo: string;
  checkInFrom: string;
  checkInTo: string;
  checkOutFrom: string;
  checkOutTo: string;
  sortBy: BookingSortBy;
  page: number;
  limit: number;
}

export const DEFAULT_BOOKING_FILTERS: BookingFilterState = {
  search: '',
  statusFilter: 'all',
  propertyId: '',
  checkInStatus: '',
  roomType: '',
  requestedFrom: '',
  requestedTo: '',
  checkInFrom: '',
  checkInTo: '',
  checkOutFrom: '',
  checkOutTo: '',
  sortBy: 'newest',
  page: 1,
  limit: 20,
};

export const BOOKING_STATUS_OPTIONS: Array<{ value: StatusFilterValue; label: string }> = [
  { value: 'all', label: 'All Statuses' },
  { value: 'requested', label: 'Requested' },
  { value: 'accepted', label: 'Accepted' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'checked_in', label: 'Checked In' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'cancelled_rejected', label: 'Cancelled / Rejected' },
];

export const CHECKIN_STATUS_OPTIONS: Array<{ value: '' | BookingCheckInStatus; label: string }> = [
  { value: '', label: 'All Check-in States' },
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'checked_in', label: 'Checked In' },
  { value: 'checked_out', label: 'Checked Out' },
  { value: 'pending_checkin', label: 'Not Checked In / Pending' },
];

export const BOOKING_SORT_OPTIONS: Array<{ value: BookingSortBy; label: string }> = [
  { value: 'newest', label: 'Newest booking first' },
  { value: 'oldest', label: 'Oldest booking first' },
  { value: 'checkin_asc', label: 'Earliest check-in first' },
  { value: 'checkin_desc', label: 'Latest check-in first' },
  { value: 'rent_desc', label: 'Highest monthly rent' },
  { value: 'rent_asc', label: 'Lowest monthly rent' },
];

export const DEFAULT_ROOM_TYPES = ['single', 'double', 'triple'];

export type ActiveFilterChipKey =
  | 'search'
  | 'statusFilter'
  | 'propertyId'
  | 'checkInStatus'
  | 'roomType'
  | 'requestedRange'
  | 'checkInRange'
  | 'checkOutRange'
  | 'sortBy';

export interface ActiveFilterChip {
  key: ActiveFilterChipKey;
  label: string;
  value: string;
}

/**
 * Validates that every populated start/end date range has start <= end.
 */
export function validateBookingFilterDates(filters: BookingFilterState): string | null {
  const ranges: Array<{ from: string; to: string; label: string }> = [
    { from: filters.requestedFrom, to: filters.requestedTo, label: 'Booking request date' },
    { from: filters.checkInFrom, to: filters.checkInTo, label: 'Check-in date' },
    { from: filters.checkOutFrom, to: filters.checkOutTo, label: 'Check-out date' },
  ];

  for (const r of ranges) {
    if (r.from && r.to) {
      const fromTime = new Date(r.from).getTime();
      const toTime = new Date(r.to).getTime();
      if (Number.isNaN(fromTime) || Number.isNaN(toTime)) {
        return `${r.label} range contains an invalid date.`;
      }
      if (fromTime > toTime) {
        return `${r.label} "To" date must be on or after the "From" date.`;
      }
    }
  }

  return null;
}

/**
 * Maps UI filter state cleanly to validated backend BookingQueryOptions.
 */
export function buildBookingQueryOptions(filters: BookingFilterState): BookingQueryOptions {
  const query: BookingQueryOptions = {
    page: filters.page,
    limit: filters.limit,
    sortBy: filters.sortBy,
  };

  if (filters.search.trim()) query.search = filters.search.trim();
  if (filters.propertyId) query.propertyId = filters.propertyId;
  if (filters.checkInStatus) query.checkInStatus = filters.checkInStatus;
  if (filters.roomType.trim()) query.roomType = filters.roomType.trim();

  if (filters.statusFilter === 'cancelled_rejected') {
    query.statusGroup = 'cancelled_rejected';
  } else if (filters.statusFilter !== 'all') {
    query.status = filters.statusFilter;
  }

  if (filters.requestedFrom) query.requestedFrom = filters.requestedFrom;
  if (filters.requestedTo) query.requestedTo = filters.requestedTo;
  if (filters.checkInFrom) query.checkInFrom = filters.checkInFrom;
  if (filters.checkInTo) query.checkInTo = filters.checkInTo;
  if (filters.checkOutFrom) query.checkOutFrom = filters.checkOutFrom;
  if (filters.checkOutTo) query.checkOutTo = filters.checkOutTo;

  return query;
}

/**
 * Produces active filter indicator chips from current applied filters.
 */
export function getActiveBookingFilterChips(
  filters: BookingFilterState,
  properties: BookingFilterPropertyOption[] = []
): ActiveFilterChip[] {
  const chips: ActiveFilterChip[] = [];

  if (filters.search.trim()) {
    chips.push({ key: 'search', label: 'Search', value: filters.search.trim() });
  }

  if (filters.statusFilter !== 'all') {
    const match = BOOKING_STATUS_OPTIONS.find((o) => o.value === filters.statusFilter);
    chips.push({
      key: 'statusFilter',
      label: 'Status',
      value: match?.label || filters.statusFilter,
    });
  }

  if (filters.propertyId) {
    const prop = properties.find((p) => p.id === filters.propertyId);
    chips.push({
      key: 'propertyId',
      label: 'Property',
      value: prop ? `${prop.name} (${prop.city})` : filters.propertyId,
    });
  }

  if (filters.checkInStatus) {
    const match = CHECKIN_STATUS_OPTIONS.find((o) => o.value === filters.checkInStatus);
    chips.push({
      key: 'checkInStatus',
      label: 'Check-in Status',
      value: match?.label || filters.checkInStatus,
    });
  }

  if (filters.roomType) {
    chips.push({
      key: 'roomType',
      label: 'Room Type',
      value: filters.roomType.charAt(0).toUpperCase() + filters.roomType.slice(1).replace('_', ' '),
    });
  }

  if (filters.requestedFrom || filters.requestedTo) {
    chips.push({
      key: 'requestedRange',
      label: 'Request Date',
      value: `${filters.requestedFrom || 'Any'} → ${filters.requestedTo || 'Any'}`,
    });
  }

  if (filters.checkInFrom || filters.checkInTo) {
    chips.push({
      key: 'checkInRange',
      label: 'Check-in Date',
      value: `${filters.checkInFrom || 'Any'} → ${filters.checkInTo || 'Any'}`,
    });
  }

  if (filters.checkOutFrom || filters.checkOutTo) {
    chips.push({
      key: 'checkOutRange',
      label: 'Check-out Date',
      value: `${filters.checkOutFrom || 'Any'} → ${filters.checkOutTo || 'Any'}`,
    });
  }

  if (filters.sortBy && filters.sortBy !== 'newest') {
    const match = BOOKING_SORT_OPTIONS.find((o) => o.value === filters.sortBy);
    chips.push({
      key: 'sortBy',
      label: 'Sort',
      value: match?.label || filters.sortBy,
    });
  }

  return chips;
}

/**
 * Returns updated filter state with a single active filter cleared and page reset to 1.
 */
export function removeSingleBookingFilter(
  filters: BookingFilterState,
  key: ActiveFilterChipKey
): BookingFilterState {
  const next = { ...filters, page: 1 };
  switch (key) {
    case 'search':
      next.search = '';
      break;
    case 'statusFilter':
      next.statusFilter = 'all';
      break;
    case 'propertyId':
      next.propertyId = '';
      break;
    case 'checkInStatus':
      next.checkInStatus = '';
      break;
    case 'roomType':
      next.roomType = '';
      break;
    case 'requestedRange':
      next.requestedFrom = '';
      next.requestedTo = '';
      break;
    case 'checkInRange':
      next.checkInFrom = '';
      next.checkInTo = '';
      break;
    case 'checkOutRange':
      next.checkOutFrom = '';
      next.checkOutTo = '';
      break;
    case 'sortBy':
      next.sortBy = 'newest';
      break;
  }
  return next;
}

/**
 * Returns concise display metadata for physical occupancy / check-in state distinct from booking workflow status.
 */
export function getOccupancyDisplay(
  checkInStatus?: BookingCheckInStatus | null
): { label: string; badgeClass: string } | null {
  switch (checkInStatus) {
    case 'upcoming':
      return {
        label: 'Upcoming Check-in',
        badgeClass: 'bg-sky-50 text-sky-800 border border-sky-200',
      };
    case 'checked_in':
      return {
        label: 'Physically Checked In',
        badgeClass: 'bg-indigo-50 text-indigo-800 border border-indigo-200',
      };
    case 'checked_out':
      return {
        label: 'Checked Out',
        badgeClass: 'bg-slate-100 text-slate-700 border border-slate-200',
      };
    case 'pending_checkin':
      return {
        label: 'Not Checked In',
        badgeClass: 'bg-amber-50 text-amber-800 border border-amber-200',
      };
    default:
      return null;
  }
}
