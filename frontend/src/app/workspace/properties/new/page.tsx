'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@clerk/nextjs';
import { AppShell } from '../../../../components/shell/AppShell';
import { usePermissions } from '../../../../hooks/usePermissions';
import { propertyApi } from '../../../../lib/property-api';
import { PropertyType, GenderCategory } from '../../../../types/property';
import { Card } from '../../../../design-system/Card';
import { Badge } from '../../../../design-system/Badge';
import { Button } from '../../../../design-system/Button';

const COMMON_AMENITIES = [
  'Wi-Fi',
  'Air Conditioning',
  'Power Backup',
  'Attached Bathroom',
  'CCTV Surveillance',
  'Laundry Service',
  'Daily Housekeeping',
  'Hot Water / Geyser',
  'Nutritious Meals Included',
  'Study Desk & Chair',
  'Biometric Access',
  'Gym / Recreation Room',
];

export default function NewPropertyPage() {
  const router = useRouter();
  const { getToken } = useAuth();
  const { isOwner } = usePermissions();

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Form Fields
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [locality, setLocality] = useState('');
  const [city, setCity] = useState('');
  const [propertyType, setPropertyType] = useState<PropertyType>('hostel');
  const [genderCategory, setGenderCategory] = useState<GenderCategory>('coed');
  const [description, setDescription] = useState('');

  // Rules List
  const [rules, setRules] = useState<string[]>(['No smoking inside hostel premises', 'Gate closes at 10:30 PM']);
  const [newRule, setNewRule] = useState('');

  // Amenities
  const [selectedAmenities, setSelectedAmenities] = useState<string[]>([
    'Wi-Fi',
    'Hot Water / Geyser',
    'CCTV Surveillance',
  ]);
  const [customAmenity, setCustomAmenity] = useState('');

  const toggleAmenity = (amenity: string) => {
    setSelectedAmenities((prev) =>
      prev.includes(amenity) ? prev.filter((a) => a !== amenity) : [...prev, amenity]
    );
  };

  const handleAddCustomAmenity = (e: React.FormEvent) => {
    e.preventDefault();
    if (customAmenity.trim() && !selectedAmenities.includes(customAmenity.trim())) {
      setSelectedAmenities([...selectedAmenities, customAmenity.trim()]);
      setCustomAmenity('');
    }
  };

  const handleAddRule = (e: React.FormEvent) => {
    e.preventDefault();
    if (newRule.trim() && !rules.includes(newRule.trim())) {
      setRules([...rules, newRule.trim()]);
      setNewRule('');
    }
  };

  const handleRemoveRule = (index: number) => {
    setRules(rules.filter((_, idx) => idx !== index));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !address.trim() || !locality.trim() || !city.trim()) {
      setError('Please fill in all mandatory location and property identity fields.');
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      const token = await getToken();
      if (!token) throw new Error('Authentication session required.');

      const res = await propertyApi.createProperty(token, {
        name: name.trim(),
        address: address.trim(),
        locality: locality.trim(),
        city: city.trim(),
        propertyType,
        genderCategory,
        description: description.trim() || undefined,
        rules,
        amenities: selectedAmenities,
      });

      // Navigate to setup/inventory of the newly created property
      router.push(`/workspace/properties/${res.property.id}/edit`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create property draft.');
      setIsSubmitting(false);
    }
  };

  return (
    <AppShell>
      <div className="space-y-8 max-w-4xl">
        {/* Header Section */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 mb-2">
              <Badge variant="lime" dot>
                Property Setup
              </Badge>
              <span className="text-xs text-[#64748B] font-mono">
                Draft Initialization
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#102A43] tracking-tight">
              Create New Property Draft
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-[#172B4D]">
              Enter basic details and policies to initialize your hostel/PG listing.
            </p>
          </div>

          <Button href="/workspace/properties" variant="secondary" size="sm">
            ← Back to Properties
          </Button>
        </div>

        {error && (
          <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl text-rose-800 text-sm flex items-start justify-between">
            <div>
              <strong className="font-bold">Error: </strong>
              <span>{error}</span>
            </div>
            <button onClick={() => setError(null)} className="text-rose-500 hover:text-rose-700 font-bold ml-3">
              ✕
            </button>
          </div>
        )}

        {!isOwner ? (
          <Card variant="base" padding="lg">
            <div className="text-center py-8">
              <h3 className="text-base font-bold text-[#102A43]">Access Restricted</h3>
              <p className="text-xs text-[#64748B] mt-1">
                You must switch to an active Hostel Owner workspace to create properties.
              </p>
            </div>
          </Card>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Identity & Classification */}
            <Card variant="base" padding="lg" rounded="card" className="space-y-5">
              <h2 className="text-base font-bold text-[#102A43] border-b border-[#E2E8F0] pb-3">
                1. Property Identity & Type
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-[#102A43] mb-1.5">
                    Property Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={150}
                    placeholder="e.g. Green Valley Student Living — Koramangala"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full text-sm px-4 py-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white focus:outline-none focus:border-[#2563EB] text-[#102A43]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#102A43] mb-1.5">
                    Property Type <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={propertyType}
                    onChange={(e) => setPropertyType(e.target.value as PropertyType)}
                    className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-[#102A43]"
                  >
                    <option value="hostel">Hostel</option>
                    <option value="pg">Paying Guest (PG)</option>
                    <option value="apartment">Serviced Apartment</option>
                    <option value="co_living">Co-Living Space</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#102A43] mb-1.5">
                    Gender Policy <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={genderCategory}
                    onChange={(e) => setGenderCategory(e.target.value as GenderCategory)}
                    className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-[#102A43]"
                  >
                    <option value="coed">Co-Ed (All Welcome)</option>
                    <option value="boys">Boys Only</option>
                    <option value="girls">Girls Only</option>
                  </select>
                </div>
              </div>
            </Card>

            {/* Location & Address */}
            <Card variant="base" padding="lg" rounded="card" className="space-y-5">
              <h2 className="text-base font-bold text-[#102A43] border-b border-[#E2E8F0] pb-3">
                2. Location & Address Details
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-[#102A43] mb-1.5">
                    Full Physical Address <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={300}
                    placeholder="Plot / Door No, 4th Main, 7th Cross"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className="w-full text-sm px-4 py-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white focus:outline-none focus:border-[#2563EB] text-[#102A43]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#102A43] mb-1.5">
                    Locality / Sector <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={100}
                    placeholder="e.g. Koramangala 4th Block"
                    value={locality}
                    onChange={(e) => setLocality(e.target.value)}
                    className="w-full text-sm px-4 py-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white focus:outline-none focus:border-[#2563EB] text-[#102A43]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#102A43] mb-1.5">
                    City <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={100}
                    placeholder="e.g. Bengaluru"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    list="city-suggestions"
                    className="w-full text-sm px-4 py-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white focus:outline-none focus:border-[#2563EB] text-[#102A43]"
                  />
                  <datalist id="city-suggestions">
                    <option value="Bengaluru" />
                    <option value="Delhi" />
                    <option value="Mumbai" />
                    <option value="Pune" />
                    <option value="Chennai" />
                    <option value="Hyderabad" />
                    <option value="Kolkata" />
                    <option value="Noida" />
                    <option value="Gurugram" />
                    <option value="Jaipur" />
                    <option value="Kota" />
                    <option value="Dehradun" />
                    <option value="Indore" />
                    <option value="Ahmedabad" />
                  </datalist>
                </div>
              </div>
            </Card>

            {/* Description, Rules & Amenities */}
            <Card variant="base" padding="lg" rounded="card" className="space-y-5">
              <h2 className="text-base font-bold text-[#102A43] border-b border-[#E2E8F0] pb-3">
                3. Description, Rules & Amenities
              </h2>

              <div>
                <label className="block text-xs font-bold text-[#102A43] mb-1.5">
                  About this Property
                </label>
                <textarea
                  rows={4}
                  maxLength={2000}
                  placeholder="Describe your property, proximity to colleges / IT parks, food options, etc."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full text-sm p-4 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white focus:outline-none focus:border-[#2563EB] text-[#102A43]"
                />
              </div>

              {/* Amenities Selector */}
              <div>
                <label className="block text-xs font-bold text-[#102A43] mb-2">
                  Select Provided Amenities
                </label>
                <div className="flex flex-wrap gap-2">
                  {COMMON_AMENITIES.map((item) => {
                    const isSelected = selectedAmenities.includes(item);
                    return (
                      <button
                        key={item}
                        type="button"
                        onClick={() => toggleAmenity(item)}
                        className={`text-xs px-3 py-1.5 rounded-full border transition-all ${
                          isSelected
                            ? 'bg-[#2563EB] text-[#2563EB] border-[#2563EB] font-semibold'
                            : 'bg-white text-[#172B4D] border-[#E2E8F0] hover:bg-[#F8FAFC]'
                        }`}
                      >
                        {isSelected ? '✓ ' : '+ '}
                        {item}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-2 mt-3">
                  <input
                    type="text"
                    placeholder="Add custom amenity..."
                    value={customAmenity}
                    onChange={(e) => setCustomAmenity(e.target.value)}
                    className="text-xs px-3 py-1.5 rounded-xl border border-[#E2E8F0] bg-white text-[#102A43] w-64"
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomAmenity}
                    className="text-xs font-semibold px-3 py-1.5 rounded-xl bg-[#EFF6FF] text-[#2563EB] hover:bg-[#2563EB] hover:text-white transition-colors"
                  >
                    Add
                  </button>
                </div>
              </div>

              {/* Hostel Rules */}
              <div>
                <label className="block text-xs font-bold text-[#102A43] mb-2">
                  House Rules & Policies
                </label>
                <div className="space-y-2 mb-3">
                  {rules.map((rule, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between p-2.5 bg-[#F8FAFC] rounded-xl border border-[#E2E8F0] text-xs text-[#102A43]"
                    >
                      <span>• {rule}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveRule(idx)}
                        className="text-rose-500 hover:text-rose-700 font-bold px-2"
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    placeholder="e.g. Visitors allowed until 8 PM only"
                    value={newRule}
                    onChange={(e) => setNewRule(e.target.value)}
                    className="text-xs px-3 py-1.5 rounded-xl border border-[#E2E8F0] bg-white text-[#102A43] flex-1"
                  />
                  <button
                    type="button"
                    onClick={handleAddRule}
                    className="text-xs font-semibold px-3 py-1.5 rounded-xl bg-[#EFF6FF] text-[#2563EB] hover:bg-[#2563EB] hover:text-white transition-colors"
                  >
                    Add Rule
                  </button>
                </div>
              </div>
            </Card>

            <div className="flex items-center justify-end gap-3 pt-4">
              <Button href="/workspace/properties" variant="secondary" size="md">
                Cancel
              </Button>
              <Button type="submit" variant="primary" size="md" disabled={isSubmitting} arrowIcon>
                {isSubmitting ? 'Saving...' : 'Create Draft & Continue'}
              </Button>
            </div>
          </form>
        )}
      </div>
    </AppShell>
  );
}
