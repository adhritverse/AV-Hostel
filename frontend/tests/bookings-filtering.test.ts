import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_BOOKING_FILTERS,
  buildBookingQueryOptions,
  getActiveBookingFilterChips,
  getOccupancyDisplay,
  removeSingleBookingFilter,
  validateBookingFilterDates,
  BookingFilterState,
} from '../src/lib/booking-filters';
import { bookingApi } from '../src/lib/booking-api';

describe('Frontend Bookings & Demand Advanced Filtering & API Integration', () => {
  const sampleProps = [
    { id: '609b1f77bcf86cd799439033', name: 'Greenview Luxury Living', city: 'Bengaluru' },
    { id: '609b1f77bcf86cd799439034', name: 'Sunrise Hostel', city: 'Indore' },
  ];

  describe('1. Filter State Mapping & Date Validation', () => {
    it('maps combined filters cleanly to BookingQueryOptions', () => {
      const filters: BookingFilterState = {
        ...DEFAULT_BOOKING_FILTERS,
        search: ' Aarav ',
        statusFilter: 'confirmed',
        propertyId: '609b1f77bcf86cd799439033',
        checkInStatus: 'upcoming',
        roomType: 'double',
        requestedFrom: '2026-11-01',
        requestedTo: '2026-11-30',
        checkInFrom: '2026-12-01',
        checkInTo: '2026-12-31',
        checkOutFrom: '2027-05-01',
        checkOutTo: '2027-06-30',
        sortBy: 'rent_desc',
        page: 2,
        limit: 20,
      };

      assert.strictEqual(validateBookingFilterDates(filters), null);
      const q = buildBookingQueryOptions(filters);
      assert.strictEqual(q.search, 'Aarav');
      assert.strictEqual(q.status, 'confirmed');
      assert.strictEqual(q.statusGroup, undefined);
      assert.strictEqual(q.propertyId, '609b1f77bcf86cd799439033');
      assert.strictEqual(q.checkInStatus, 'upcoming');
      assert.strictEqual(q.roomType, 'double');
      assert.strictEqual(q.checkInFrom, '2026-12-01');
      assert.strictEqual(q.checkInTo, '2026-12-31');
      assert.strictEqual(q.sortBy, 'rent_desc');
      assert.strictEqual(q.page, 2);
    });

    it('maps cancelled_rejected tab cleanly using statusGroup without inventing status', () => {
      const q = buildBookingQueryOptions({
        ...DEFAULT_BOOKING_FILTERS,
        statusFilter: 'cancelled_rejected',
      });
      assert.strictEqual(q.status, undefined);
      assert.strictEqual(q.statusGroup, 'cancelled_rejected');
    });

    it('rejects inverted date ranges for request, check-in, and check-out dates', () => {
      assert.ok(
        validateBookingFilterDates({
          ...DEFAULT_BOOKING_FILTERS,
          requestedFrom: '2026-12-10',
          requestedTo: '2026-12-01',
        })
      );
      assert.ok(
        validateBookingFilterDates({
          ...DEFAULT_BOOKING_FILTERS,
          checkInFrom: '2026-12-15',
          checkInTo: '2026-12-05',
        })
      );
      assert.ok(
        validateBookingFilterDates({
          ...DEFAULT_BOOKING_FILTERS,
          checkOutFrom: '2027-05-10',
          checkOutTo: '2027-04-01',
        })
      );
    });
  });

  describe('2. Active Filter Chips, Single Removal & Occupancy Display', () => {
    it('builds chips and removes individual filters cleanly while resetting page to 1', () => {
      const filters: BookingFilterState = {
        ...DEFAULT_BOOKING_FILTERS,
        statusFilter: 'confirmed',
        propertyId: '609b1f77bcf86cd799439033',
        checkInStatus: 'upcoming',
        roomType: 'double',
        sortBy: 'checkin_asc',
        page: 3,
      };

      const chips = getActiveBookingFilterChips(filters, sampleProps);
      assert.strictEqual(chips.length, 5);
      assert.ok(chips.some((c) => c.key === 'propertyId' && c.value.includes('Greenview')));

      const afterRemoveProp = removeSingleBookingFilter(filters, 'propertyId');
      assert.strictEqual(afterRemoveProp.propertyId, '');
      assert.strictEqual(afterRemoveProp.statusFilter, 'confirmed');
      assert.strictEqual(afterRemoveProp.page, 1);

      const afterRemoveRange = removeSingleBookingFilter(
        { ...filters, checkInFrom: '2026-12-01', checkInTo: '2026-12-31' },
        'checkInRange'
      );
      assert.strictEqual(afterRemoveRange.checkInFrom, '');
      assert.strictEqual(afterRemoveRange.checkInTo, '');
    });

    it('formats distinct occupancy badges without confusing booking workflow status', () => {
      assert.strictEqual(getOccupancyDisplay('upcoming')?.label, 'Upcoming Check-in');
      assert.strictEqual(getOccupancyDisplay('checked_in')?.label, 'Physically Checked In');
      assert.strictEqual(getOccupancyDisplay('checked_out')?.label, 'Checked Out');
      assert.strictEqual(getOccupancyDisplay('pending_checkin')?.label, 'Not Checked In');
      assert.strictEqual(getOccupancyDisplay(null), null);
    });
  });

  describe('3. bookingApi.listBookings HTTP Query Serialization & Metadata Integration', () => {
    it('sends exact query string parameters and parses statusCounts + filterOptions from meta', async () => {
      const originalFetch = globalThis.fetch;
      let capturedUrl = '';

      globalThis.fetch = (async (input: RequestInfo | URL) => {
        capturedUrl = typeof input === 'string' ? input : input.toString();
        return new Response(
          JSON.stringify({
            success: true,
            data: [],
            meta: {
              pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
              statusCounts: {
                all: 5,
                requested: 1,
                accepted: 0,
                confirmed: 2,
                checked_in: 1,
                completed: 1,
                cancelled: 0,
                rejected: 0,
              },
              filterOptions: {
                properties: sampleProps,
                roomTypes: ['double', 'single'],
              },
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }) as typeof fetch;

      try {
        const res = await bookingApi.listBookings(
          'mock_token',
          {
            status: 'confirmed',
            propertyId: '609b1f77bcf86cd799439033',
            checkInStatus: 'upcoming',
            roomType: 'double',
            checkInFrom: '2026-12-01',
            checkInTo: '2026-12-31',
            sortBy: 'rent_desc',
            search: 'Greenview',
          },
          'super_admin'
        );

        const parsedUrl = new URL(capturedUrl);
        assert.strictEqual(parsedUrl.searchParams.get('status'), 'confirmed');
        assert.strictEqual(
          parsedUrl.searchParams.get('propertyId'),
          '609b1f77bcf86cd799439033'
        );
        assert.strictEqual(parsedUrl.searchParams.get('checkInStatus'), 'upcoming');
        assert.strictEqual(parsedUrl.searchParams.get('roomType'), 'double');
        assert.strictEqual(parsedUrl.searchParams.get('checkInFrom'), '2026-12-01');
        assert.strictEqual(parsedUrl.searchParams.get('checkInTo'), '2026-12-31');
        assert.strictEqual(parsedUrl.searchParams.get('sortBy'), 'rent_desc');
        assert.strictEqual(parsedUrl.searchParams.get('search'), 'Greenview');

        assert.strictEqual(res.bookings.length, 0);
        assert.strictEqual(res.statusCounts?.all, 5);
        assert.strictEqual(res.filterOptions?.properties.length, 2);
      } finally {
        globalThis.fetch = originalFetch;
      }
    });
  });
});
