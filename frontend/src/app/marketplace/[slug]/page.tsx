'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useAuth } from '@clerk/nextjs';
import Link from 'next/link';
import { Navbar } from '../../../components/navigation/Navbar';
import { Footer } from '../../../components/landing/Footer';
import { marketplaceApi } from '../../../lib/marketplace-api';
import { enquiryApi } from '../../../lib/enquiry-api';
import { visitApi } from '../../../lib/visit-api';
import { bookingApi } from '../../../lib/booking-api';
import { formatMinorUnitsToInr } from '../../../lib/format';
import {
  MarketplacePropertyDetail,
  MarketplaceBedPreview,
} from '../../../types/marketplace';
import { Card } from '../../../design-system/Card';
import { Button } from '../../../design-system/Button';
import { getMediaUrl } from '../../../lib/media';

export default function PropertyDetailPage() {
  const params = useParams();
  const router = useRouter();
  const slug = Array.isArray(params.slug) ? params.slug[0] : (params.slug as string);

  const { isSignedIn, getToken } = useAuth();

  const [property, setProperty] = useState<MarketplacePropertyDetail | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);

  // Bookmark state
  const [isSaved, setIsSaved] = useState(false);
  const [isBookmarkBusy, setIsBookmarkBusy] = useState(false);

  // Modals state
  const [showEnquiryModal, setShowEnquiryModal] = useState(false);
  const [enquiryMessage, setEnquiryMessage] = useState('');
  const [enquiryMoveIn, setEnquiryMoveIn] = useState('');
  const [isSubmittingEnquiry, setIsSubmittingEnquiry] = useState(false);

  const [showVisitModal, setShowVisitModal] = useState(false);
  const [visitDateTime, setVisitDateTime] = useState('');
  const [visitNotes, setVisitNotes] = useState('');
  const [isSubmittingVisit, setIsSubmittingVisit] = useState(false);

  const [showBookingModal, setShowBookingModal] = useState(false);
  const [selectedRoomId, setSelectedRoomId] = useState<string>('');
  const [bookingBedId, setBookingBedId] = useState<string>('');
  const [bookingStart, setBookingStart] = useState('');
  const [bookingEnd, setBookingEnd] = useState('');
  const [bookingNotes, setBookingNotes] = useState('');
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [isSubmittingBooking, setIsSubmittingBooking] = useState(false);

  const currentRoom = useMemo(() => {
    return property?.inventorySummary.roomConfigurations.find(
      (r) => r.roomId === selectedRoomId
    );
  }, [property, selectedRoomId]);

  const availableBeds = useMemo(() => {
    return (currentRoom?.beds || []).filter((b: MarketplaceBedPreview) => b.status === 'available');
  }, [currentRoom]);

  // When room changes, default to the first available bed
  useEffect(() => {
    if (availableBeds.length > 0) {
      if (!availableBeds.some((b: MarketplaceBedPreview) => b.id === bookingBedId)) {
        setBookingBedId(availableBeds[0].id);
      }
    } else {
      setBookingBedId('');
    }
  }, [availableBeds, bookingBedId]);

  const loadProperty = useCallback(async () => {
    if (!slug) return;
    setIsLoading(true);
    setError(null);
    try {
      const data = await marketplaceApi.getPropertyBySlug(slug);
      setProperty(data);
      if (data.inventorySummary.roomConfigurations.length > 0) {
        setSelectedRoomId(data.inventorySummary.roomConfigurations[0].roomId);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load property details.');
    } finally {
      setIsLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    let ignore = false;
    queueMicrotask(() => {
      if (!ignore) {
        void loadProperty();
      }
    });
    return () => {
      ignore = true;
    };
  }, [loadProperty]);

  // Check if saved
  useEffect(() => {
    async function checkSaved() {
      if (!isSignedIn || !property?.id) return;
      try {
        const token = await getToken();
        if (!token) return;
        const res = await marketplaceApi.checkIsSaved(token, property.id);
        setIsSaved(res.isSaved);
      } catch {
        // Silently skip
      }
    }
    void checkSaved();
  }, [isSignedIn, property?.id, getToken]);

  const handleToggleBookmark = async () => {
    if (!isSignedIn) {
      alert('Please sign in as a student to bookmark this property.');
      return;
    }
    if (!property?.id) return;

    setIsBookmarkBusy(true);
    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication required.');

      if (isSaved) {
        await marketplaceApi.removeSavedProperty(token, property.id);
        setIsSaved(false);
      } else {
        await marketplaceApi.saveProperty(token, property.id);
        setIsSaved(true);
      }
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to update bookmark.');
    } finally {
      setIsBookmarkBusy(false);
    }
  };

  // 1. Submit Enquiry
  const handleSubmitEnquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSignedIn) {
      alert('Please sign in as a student to submit an enquiry.');
      return;
    }
    if (!property?.id || !enquiryMessage.trim()) return;

    setIsSubmittingEnquiry(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication session required.');

      await enquiryApi.createEnquiry(token, {
        propertyId: property.id,
        message: enquiryMessage.trim(),
        preferredMoveInDate: enquiryMoveIn ? new Date(enquiryMoveIn).toISOString() : undefined,
      });

      setShowEnquiryModal(false);
      setEnquiryMessage('');
      setEnquiryMoveIn('');
      setSuccessBanner('Your enquiry was sent successfully to the hostel manager.');
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to send enquiry.');
    } finally {
      setIsSubmittingEnquiry(false);
    }
  };

  // 2. Schedule Visit
  const handleScheduleVisit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSignedIn) {
      alert('Please sign in as a student to schedule a property visit.');
      return;
    }
    if (!property?.id || !visitDateTime) return;

    setIsSubmittingVisit(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication session required.');

      await visitApi.createVisit(token, {
        propertyId: property.id,
        requestedAt: new Date(visitDateTime).toISOString(),
        notes: visitNotes.trim() || undefined,
      });

      setShowVisitModal(false);
      setVisitDateTime('');
      setVisitNotes('');
      setSuccessBanner('Visit request submitted! The manager will confirm your appointment schedule.');
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to schedule visit.');
    } finally {
      setIsSubmittingVisit(false);
    }
  };

  // 3. Submit Booking Request
  const handleSubmitBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSignedIn) {
      alert('Please sign in as a student to request a bed reservation.');
      return;
    }
    if (!property?.id || !bookingBedId.trim() || !bookingStart || !bookingEnd) {
      setBookingError('Please select a room, an available bed, and your stay dates.');
      return;
    }

    if (bookingEnd <= bookingStart) {
      setBookingError('Check-out date must be strictly after check-in date.');
      return;
    }

    setIsSubmittingBooking(true);
    setBookingError(null);
    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication session required.');

      await bookingApi.createBooking(token, {
        propertyId: property.id,
        roomId: selectedRoomId || undefined,
        bedId: bookingBedId.trim(),
        requestedStart: bookingStart,
        requestedEnd: bookingEnd,
        notes: bookingNotes.trim() || undefined,
      });

      setShowBookingModal(false);
      setBookingBedId('');
      setBookingStart('');
      setBookingEnd('');
      setBookingNotes('');
      setSuccessBanner('Booking request submitted! The hostel owner will review your reservation.');
      router.push('/workspace/bookings');
    } catch (err: any) {
      let message = err instanceof Error ? err.message : 'Failed to submit booking request.';
      if (err?.details && Array.isArray(err.details) && err.details.length > 0) {
        message = err.details
          .map((d: any) => `${d.field ? d.field + ': ' : ''}${d.message}`)
          .join(' • ');
      }
      setBookingError(message);
    } finally {
      setIsSubmittingBooking(false);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex flex-col">
        <Navbar />
        <main className="flex-1 max-w-7xl w-full mx-auto p-8 flex items-center justify-center">
          <div className="text-center space-y-3">
            <div className="w-10 h-10 border-4 border-[#2563EB] border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-xs text-[#64748B]">Loading property listing...</p>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  if (error || !property) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex flex-col">
        <Navbar />
        <main className="flex-1 max-w-3xl w-full mx-auto p-8 flex items-center justify-center">
          <Card variant="base" padding="lg" rounded="card" className="text-center space-y-4">
            <span className="text-4xl block">🏚️</span>
            <h1 className="text-xl font-bold text-[#102A43]">Property Not Found</h1>
            <p className="text-xs text-[#64748B]">
              {error || 'This listing does not exist or has not been published to the marketplace.'}
            </p>
            <div className="pt-2">
              <Button href="/marketplace" variant="primary" size="sm">
                ← Back to Marketplace
              </Button>
            </div>
          </Card>
        </main>
        <Footer />
      </div>
    );
  }

  const activeImage = property.images[selectedImageIndex] || property.images[0];

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col text-[#102A43]">
      <Navbar />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-8">
        {/* Breadcrumb Navigation */}
        <div className="flex items-center gap-2 text-xs text-[#64748B]">
          <Link href="/marketplace" className="hover:text-[#2563EB]">
            Marketplace
          </Link>
          <span>/</span>
          <span className="capitalize">{property.city}</span>
          <span>/</span>
          <span className="font-semibold text-[#102A43] truncate">{property.name}</span>
        </div>

        {/* Success Alert Banner */}
        {successBanner && (
          <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl text-emerald-800 text-xs flex items-center justify-between shadow-xs">
            <div className="flex items-center gap-2">
              <span className="text-base">✅</span>
              <span>{successBanner}</span>
            </div>
            <button onClick={() => setSuccessBanner(null)} className="font-bold text-sm px-2">
              ✕
            </button>
          </div>
        )}

        {/* Top Header Card */}
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-6 bg-white p-6 sm:p-8 rounded-3xl border border-[#E2E8F0] shadow-xs">
          <div className="space-y-3 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold px-3 py-1 rounded-full bg-[#2563EB] text-white uppercase tracking-wider">
                {property.propertyType}
              </span>
              <span className="text-xs font-semibold px-3 py-1 rounded-full bg-[#EFF6FF] text-[#2563EB] capitalize">
                {property.genderCategory} category
              </span>
              <span className="text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full flex items-center gap-1">
                ✓ Verified Property
              </span>
            </div>

            <h1 className="text-2xl sm:text-4xl font-extrabold text-[#102A43] tracking-tight">
              {property.name}
            </h1>

            <p className="text-xs sm:text-sm text-[#172B4D] flex items-center gap-1.5">
              <span>📍 {property.address}, {property.locality}, {property.city}</span>
            </p>
          </div>

          {/* Quick Actions & Bookmark */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handleToggleBookmark}
              disabled={isBookmarkBusy}
              className={`p-3 rounded-2xl border transition-all flex items-center gap-2 text-xs font-semibold ${
                isSaved
                  ? 'bg-rose-50 border-rose-200 text-rose-700'
                  : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#172B4D] hover:bg-white'
              }`}
            >
              <span>{isSaved ? '❤️' : '🤍'}</span>
              <span>{isSaved ? 'Saved' : 'Save'}</span>
            </button>

            <Button
              onClick={() => {
                setBookingError(null);
                setShowBookingModal(true);
              }}
              variant="primary"
              size="md"
            >
              Book a Bed
            </Button>
          </div>
        </div>

        {/* Main Grid: Gallery & Details on Left, Conversion Sidebar on Right */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Left Column (2 Cols) */}
          <div className="lg:col-span-2 space-y-8">
            {/* Gallery Showcase */}
            <Card variant="base" padding="none" rounded="card" className="overflow-hidden border border-[#E2E8F0] shadow-xs">
              <div className="relative h-72 sm:h-96 md:h-[420px] bg-[#EFF6FF] overflow-hidden flex items-center justify-center">
                {activeImage?.assetId ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={getMediaUrl(activeImage.assetId)}
                    alt={activeImage.caption || property.name}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-6xl text-[#64748B]">🏠</span>
                )}
                {activeImage?.caption && (
                  <div className="absolute bottom-3 left-3 bg-[#102A43]/80 backdrop-blur-xs text-white text-xs px-3 py-1 rounded-md">
                    {activeImage.caption}
                  </div>
                )}
              </div>

              {property.images.length > 1 && (
                <div className="p-3 bg-white border-t border-[#E2E8F0] flex items-center gap-3 overflow-x-auto">
                  {property.images.map((img, idx) => (
                    <button
                      key={img.id || idx}
                      type="button"
                      onClick={() => setSelectedImageIndex(idx)}
                      className={`relative w-20 h-14 sm:w-24 sm:h-16 rounded-lg overflow-hidden border shrink-0 transition-all ${
                        selectedImageIndex === idx
                          ? 'border-[#2563EB] ring-2 ring-[#2563EB]/30'
                          : 'border-[#E2E8F0] hover:border-[#2563EB]/60 opacity-80 hover:opacity-100'
                      }`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={getMediaUrl(img.assetId)}
                        alt={img.caption || `View ${idx + 1}`}
                        className="w-full h-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              )}
            </Card>

            {/* Description */}
            {property.description && (
              <Card variant="base" padding="lg" rounded="card" className="space-y-3">
                <h2 className="text-base font-bold text-[#102A43] border-b border-[#E2E8F0] pb-2">
                  About this Property
                </h2>
                <p className="text-xs sm:text-sm text-[#172B4D] leading-relaxed whitespace-pre-line">
                  {property.description}
                </p>
              </Card>
            )}

            {/* Available Room Configurations */}
            <Card variant="base" padding="lg" rounded="card" className="space-y-4">
              <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
                <div>
                  <h2 className="text-base font-bold text-[#102A43]">
                    Room Types & Sharing Options
                  </h2>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    Choose an accommodation type matching your occupancy preference.
                  </p>
                </div>
                <span className="text-xs font-semibold text-[#2563EB] bg-[#EFF6FF] px-3 py-1 rounded-full">
                  {property.availability.availableBeds} Total Beds Free
                </span>
              </div>

              {property.inventorySummary.roomConfigurations.length === 0 ? (
                <p className="text-xs text-[#64748B] py-4">
                  Room configuration details will be published shortly by the hostel administrator.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {property.inventorySummary.roomConfigurations.map((room) => (
                    <div
                      key={room.roomId}
                      onClick={() => setSelectedRoomId(room.roomId)}
                      className={`p-4 rounded-2xl border transition-all cursor-pointer space-y-3 ${
                        selectedRoomId === room.roomId
                          ? 'bg-[#EFF6FF]/60 border-[#2563EB] ring-1 ring-[#2563EB]'
                          : 'bg-[#F8FAFC] border-[#E2E8F0] hover:bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-[#102A43]">
                          Room {room.roomNumber}
                        </span>
                        <span className="text-[11px] font-semibold text-[#2563EB] bg-white px-2 py-0.5 rounded-full border border-[#E2E8F0]">
                          {room.sharingType || `${room.capacity}-Sharing`}
                        </span>
                      </div>

                      <div className="flex items-baseline justify-between pt-1">
                        <div>
                          <span className="text-sm font-extrabold text-[#2563EB]">
                            {formatMinorUnitsToInr(room.rentAmountMinor)}
                          </span>
                          <span className="text-[10px] text-[#64748B]"> / month</span>
                        </div>
                        <span className={`text-[11px] font-bold ${room.availableBeds > 0 ? 'text-emerald-700' : 'text-gray-400'}`}>
                          {room.availableBeds} beds available
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            {/* Amenities */}
            {property.amenities && property.amenities.length > 0 && (
              <Card variant="base" padding="lg" rounded="card" className="space-y-4">
                <h2 className="text-base font-bold text-[#102A43] border-b border-[#E2E8F0] pb-2">
                  Hostel Amenities
                </h2>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {property.amenities.map((item) => (
                    <div
                      key={item}
                      className="p-3 bg-[#F8FAFC] rounded-xl border border-[#E2E8F0] text-xs font-semibold text-[#102A43] flex items-center gap-2"
                    >
                      <span className="text-emerald-700 font-bold">✓</span>
                      <span>{item}</span>
                    </div>
                  ))}
                </div>
              </Card>
            )}

            {/* House Rules */}
            {property.rules && property.rules.length > 0 && (
              <Card variant="base" padding="lg" rounded="card" className="space-y-4">
                <h2 className="text-base font-bold text-[#102A43] border-b border-[#E2E8F0] pb-2">
                  House Rules & Policies
                </h2>
                <ul className="space-y-2">
                  {property.rules.map((rule, idx) => (
                    <li
                      key={idx}
                      className="text-xs text-[#172B4D] flex items-start gap-2 bg-[#F8FAFC] p-3 rounded-xl border border-[#E2E8F0]"
                    >
                      <span className="font-bold text-[#2563EB]">•</span>
                      <span>{rule}</span>
                    </li>
                  ))}
                </ul>
              </Card>
            )}
          </div>

          {/* Right Column: Sticky Booking / Conversion Box */}
          <div className="space-y-6">
            <Card
              variant="base"
              padding="lg"
              rounded="card"
              className="sticky top-24 space-y-6 border border-[#2563EB]/20 shadow-md bg-white"
            >
              {/* Pricing Overview */}
              <div className="border-b border-[#E2E8F0] pb-4">
                <span className="text-[11px] uppercase tracking-wider font-bold text-[#64748B] block">
                  Rental Pricing
                </span>
                <div className="flex items-baseline gap-1 mt-1">
                  <span className="text-2xl font-black text-[#2563EB]">
                    {formatMinorUnitsToInr(property.pricing.minRentAmountMinor)}
                  </span>
                  {property.pricing.maxRentAmountMinor > property.pricing.minRentAmountMinor && (
                    <span className="text-xs text-[#64748B]">
                      - {formatMinorUnitsToInr(property.pricing.maxRentAmountMinor)}
                    </span>
                  )}
                  <span className="text-xs text-[#64748B]">/ month</span>
                </div>
                <div className="mt-2 flex items-center gap-2 text-xs">
                  <span className={`w-2 h-2 rounded-full ${property.availability.hasAvailability ? 'bg-emerald-500' : 'bg-rose-500'}`} />
                  <span className="font-semibold text-[#102A43]">
                    {property.availability.hasAvailability
                      ? `${property.availability.availableBeds} beds available`
                      : 'Currently fully occupied'}
                  </span>
                </div>
              </div>

              {/* CTAs */}
              <div className="space-y-3">
                <Button
                  onClick={() => {
                    setBookingError(null);
                    setShowBookingModal(true);
                  }}
                  variant="primary"
                  size="lg"
                  className="w-full text-center justify-center font-bold"
                >
                  Book a Bed
                </Button>

                <Button
                  onClick={() => setShowVisitModal(true)}
                  variant="secondary"
                  size="md"
                  className="w-full text-center justify-center"
                >
                  Schedule a Visit
                </Button>

                <Button
                  onClick={() => setShowEnquiryModal(true)}
                  variant="secondary"
                  size="md"
                  className="w-full text-center justify-center"
                >
                  Send Enquiry
                </Button>
              </div>

              {/* Trust & Guarantee Info */}
              <div className="pt-4 border-t border-[#E2E8F0] space-y-2 text-xs text-[#64748B]">
                <p className="flex items-center gap-1.5">
                  <span className="text-emerald-700">🔒</span>
                  <span>Direct landlord booking with no broker fees.</span>
                </p>
                <p className="flex items-center gap-1.5">
                  <span className="text-emerald-700">📄</span>
                  <span>Standardized digital rent agreements.</span>
                </p>
                <p className="flex items-center gap-1.5">
                  <span className="text-emerald-700">🛡️</span>
                  <span>Warden oversight and safety verification.</span>
                </p>
              </div>
            </Card>
          </div>
        </div>
      </main>

      {/* ---------------- MODAL 1: SEND ENQUIRY ---------------- */}
      {showEnquiryModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 space-y-5 shadow-2xl border border-[#E2E8F0]">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <div>
                <h3 className="text-base font-bold text-[#102A43]">Send Enquiry</h3>
                <p className="text-xs text-[#64748B]">Ask questions to {property.name}</p>
              </div>
              <button onClick={() => setShowEnquiryModal(false)} className="text-gray-400 hover:text-gray-600 font-bold">
                ✕
              </button>
            </div>

            <form onSubmit={handleSubmitEnquiry} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-[#102A43] mb-1">
                  Message <span className="text-rose-500">*</span>
                </label>
                <textarea
                  required
                  rows={4}
                  minLength={2}
                  maxLength={2000}
                  value={enquiryMessage}
                  onChange={(e) => setEnquiryMessage(e.target.value)}
                  placeholder="e.g. Inquiring about single room availability and meal timings for December..."
                  className="w-full text-xs p-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white text-[#102A43] focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#102A43] mb-1">
                  Preferred Move-in Date (Optional)
                </label>
                <input
                  type="date"
                  value={enquiryMoveIn}
                  onChange={(e) => setEnquiryMoveIn(e.target.value)}
                  className="w-full text-xs px-3 py-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-[#102A43]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => setShowEnquiryModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-[#64748B] hover:text-[#102A43]"
                >
                  Cancel
                </button>
                <Button type="submit" variant="primary" size="sm" disabled={isSubmittingEnquiry}>
                  {isSubmittingEnquiry ? 'Sending...' : 'Send Enquiry'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ---------------- MODAL 2: SCHEDULE VISIT ---------------- */}
      {showVisitModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 space-y-5 shadow-2xl border border-[#E2E8F0]">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <div>
                <h3 className="text-base font-bold text-[#102A43]">Schedule a Property Visit</h3>
                <p className="text-xs text-[#64748B]">Tour {property.name} before booking</p>
              </div>
              <button onClick={() => setShowVisitModal(false)} className="text-gray-400 hover:text-gray-600 font-bold">
                ✕
              </button>
            </div>

            <form onSubmit={handleScheduleVisit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-[#102A43] mb-1">
                  Requested Date & Time <span className="text-rose-500">*</span>
                </label>
                <input
                  type="datetime-local"
                  required
                  value={visitDateTime}
                  onChange={(e) => setVisitDateTime(e.target.value)}
                  className="w-full text-xs px-3 py-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-[#102A43]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#102A43] mb-1">
                  Visitor Notes / Specific Rooms to Inspect
                </label>
                <textarea
                  rows={3}
                  maxLength={1000}
                  value={visitNotes}
                  onChange={(e) => setVisitNotes(e.target.value)}
                  placeholder="e.g. Would like to see room 102 and check the Wi-Fi speed..."
                  className="w-full text-xs p-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white text-[#102A43] focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => setShowVisitModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-[#64748B] hover:text-[#102A43]"
                >
                  Cancel
                </button>
                <Button type="submit" variant="primary" size="sm" disabled={isSubmittingVisit}>
                  {isSubmittingVisit ? 'Requesting...' : 'Request Visit Appointment'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ---------------- MODAL 3: BOOK A BED ---------------- */}
      {showBookingModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 space-y-5 shadow-2xl border border-[#E2E8F0]">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <div>
                <h3 className="text-base font-bold text-[#102A43]">Reserve a Bed</h3>
                <p className="text-xs text-[#64748B]">Submit booking request for {property.name}</p>
              </div>
              <button onClick={() => setShowBookingModal(false)} className="text-gray-400 hover:text-gray-600 font-bold">
                ✕
              </button>
            </div>

            {bookingError && (
              <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-2xl text-rose-800 text-xs flex items-start justify-between">
                <div>
                  <strong className="font-bold block mb-0.5">Booking Validation Notice</strong>
                  <span>{bookingError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setBookingError(null)}
                  className="font-bold ml-2 text-rose-600 hover:text-rose-900"
                >
                  ✕
                </button>
              </div>
            )}

            <form onSubmit={handleSubmitBooking} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-[#102A43] mb-1">
                  Selected Room Type
                </label>
                <select
                  value={selectedRoomId}
                  onChange={(e) => {
                    setSelectedRoomId(e.target.value);
                    setBookingError(null);
                  }}
                  className="w-full text-xs px-3 py-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-[#102A43] font-medium"
                >
                  {property.inventorySummary.roomConfigurations.map((r) => (
                    <option key={r.roomId} value={r.roomId}>
                      Room {r.roomNumber} ({r.sharingType || `${r.capacity}-Sharing`}) —{' '}
                      {formatMinorUnitsToInr(r.rentAmountMinor)}/mo ({r.availableBeds} beds available)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#102A43] mb-1">
                  Select Available Bed <span className="text-rose-500">*</span>
                </label>
                {availableBeds.length > 0 ? (
                  <div className="space-y-2">
                    <select
                      value={bookingBedId}
                      onChange={(e) => {
                        setBookingBedId(e.target.value);
                        setBookingError(null);
                      }}
                      required
                      className="w-full text-xs px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white font-semibold text-[#102A43] focus:border-[#2563EB] focus:ring-1 focus:ring-[#2563EB]"
                    >
                      {availableBeds.map((b: MarketplaceBedPreview) => (
                        <option key={b.id} value={b.id}>
                          Bed {b.bedCode} — {formatMinorUnitsToInr(b.rentAmountMinor)}/mo (Available)
                        </option>
                      ))}
                    </select>

                    <div className="flex flex-wrap gap-2 pt-1">
                      {availableBeds.map((b: MarketplaceBedPreview) => {
                        const isSelected = bookingBedId === b.id;
                        return (
                          <button
                            type="button"
                            key={b.id}
                            onClick={() => {
                              setBookingBedId(b.id);
                              setBookingError(null);
                            }}
                            className={`px-3 py-1.5 text-xs font-semibold rounded-xl border transition-all ${
                              isSelected
                                ? 'bg-[#2563EB] text-white border-[#2563EB] shadow-xs'
                                : 'bg-[#F8FAFC] text-[#102A43] border-[#E2E8F0] hover:bg-slate-100'
                            }`}
                          >
                            🛏️ Bed {b.bedCode}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-800">
                    ⚠️ No available beds in Room {currentRoom?.roomNumber || 'selected'}. Please choose another room above.
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#102A43] mb-1">
                    Check-in Date <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={bookingStart}
                    onChange={(e) => {
                      setBookingStart(e.target.value);
                      setBookingError(null);
                    }}
                    className="w-full text-xs px-3 py-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-[#102A43]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#102A43] mb-1">
                    Check-out Date <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={bookingEnd}
                    onChange={(e) => {
                      setBookingEnd(e.target.value);
                      setBookingError(null);
                    }}
                    min={bookingStart || undefined}
                    className="w-full text-xs px-3 py-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-[#102A43]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#102A43] mb-1">
                  Notes / Requests (Optional)
                </label>
                <textarea
                  rows={2}
                  maxLength={1000}
                  value={bookingNotes}
                  onChange={(e) => setBookingNotes(e.target.value)}
                  placeholder="e.g. First semester college student; arriving by evening."
                  className="w-full text-xs p-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-[#102A43]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => setShowBookingModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-[#64748B] hover:text-[#102A43]"
                >
                  Cancel
                </button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={isSubmittingBooking || availableBeds.length === 0 || !bookingBedId}
                >
                  {isSubmittingBooking ? 'Submitting Reservation...' : 'Submit Booking Request'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      <Footer />
    </div>
  );
}
