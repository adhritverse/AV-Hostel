import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToString } from 'react-dom/server';
import {
  SYSTEM_PERMISSIONS,
  checkPermission,
} from '../src/lib/permissions';
import { getMediaUrl } from '../src/lib/media';
import { formatMinorUnitsToInr, inrToMinorUnits, formatDate } from '../src/lib/format';
import { ROLE_KEYS } from '../src/types/auth';
import { useHydratedReducedMotion } from '../src/hooks/useHydratedReducedMotion';

describe('Frontend Core Utilities & Permissions Test Suite', () => {
  describe('Permission Check Evaluation', () => {
    it('should return false if active role is null or undefined', () => {
      assert.strictEqual(checkPermission(null, SYSTEM_PERMISSIONS.PROPERTY_VIEW), false);
      assert.strictEqual(checkPermission(undefined, SYSTEM_PERMISSIONS.PROPERTY_VIEW), false);
    });

    it('Super Admin should have wildcard access to all permissions', () => {
      assert.strictEqual(checkPermission(ROLE_KEYS.SUPER_ADMIN, SYSTEM_PERMISSIONS.PROPERTY_CREATE), true);
      assert.strictEqual(checkPermission(ROLE_KEYS.SUPER_ADMIN, SYSTEM_PERMISSIONS.USER_STATUS_MANAGE), true);
      assert.strictEqual(checkPermission(ROLE_KEYS.SUPER_ADMIN, 'any.custom.arbitrary.permission'), true);
    });

    it('Hostel Owner should have inventory and finance permissions but not platform user manage', () => {
      assert.strictEqual(checkPermission(ROLE_KEYS.HOSTEL_OWNER, SYSTEM_PERMISSIONS.INVENTORY_MANAGE), true);
      assert.strictEqual(checkPermission(ROLE_KEYS.HOSTEL_OWNER, SYSTEM_PERMISSIONS.FINANCE_INVOICE_MANAGE), true);
      assert.strictEqual(checkPermission(ROLE_KEYS.HOSTEL_OWNER, SYSTEM_PERMISSIONS.USER_STATUS_MANAGE), false);
    });

    it('Student Tenant should have marketplace and complaint creation permissions', () => {
      assert.strictEqual(checkPermission(ROLE_KEYS.STUDENT_TENANT, SYSTEM_PERMISSIONS.MARKETPLACE_SEARCH), true);
      assert.strictEqual(checkPermission(ROLE_KEYS.STUDENT_TENANT, SYSTEM_PERMISSIONS.COMPLAINT_CREATE), true);
      assert.strictEqual(checkPermission(ROLE_KEYS.STUDENT_TENANT, SYSTEM_PERMISSIONS.PROPERTY_CREATE), false);
    });
  });

  describe('Media URL Resolver (getMediaUrl)', () => {
    it('should return fallback hero image for null, undefined, or empty assetId', () => {
      assert.strictEqual(getMediaUrl(null), '/images/hero-study-lounge.jpg');
      assert.strictEqual(getMediaUrl(undefined), '/images/hero-study-lounge.jpg');
      assert.strictEqual(getMediaUrl(''), '/images/hero-study-lounge.jpg');
    });

    it('should return absolute URLs unchanged', () => {
      const httpUrl = 'http://example.com/image.jpg';
      const httpsUrl = 'https://images.unsplash.com/photo-123';
      assert.strictEqual(getMediaUrl(httpUrl), httpUrl);
      assert.strictEqual(getMediaUrl(httpsUrl), httpsUrl);
    });

    it('should prepend Cloudinary CDN path for relative asset paths', () => {
      const assetPath = 'properties/prop_123/cover.jpg';
      const resolved = getMediaUrl(assetPath);
      assert.ok(resolved.startsWith('https://res.cloudinary.com/'));
      assert.ok(resolved.endsWith(assetPath));
    });
  });

  describe('Format Utilities (formatMinorUnitsToInr, inrToMinorUnits, formatDate)', () => {
    it('should format paise into Indian Rupee strings', () => {
      assert.strictEqual(formatMinorUnitsToInr(0), '₹0');
      assert.strictEqual(formatMinorUnitsToInr(100000), '₹1,000');
      assert.strictEqual(formatMinorUnitsToInr(750000), '₹7,500');
    });

    it('should safely handle null or undefined minor units', () => {
      assert.strictEqual(formatMinorUnitsToInr(null), '₹0');
      assert.strictEqual(formatMinorUnitsToInr(undefined), '₹0');
    });

    it('should convert Rupees to integer minor units (paise)', () => {
      assert.strictEqual(inrToMinorUnits(100), 10000);
      assert.strictEqual(inrToMinorUnits(50.5), 5050);
      assert.strictEqual(inrToMinorUnits(0), 0);
    });

    it('should format valid ISO date strings or return fallback', () => {
      const formatted = formatDate('2026-05-15T00:00:00.000Z');
      assert.ok(typeof formatted === 'string');
      assert.ok(formatted.includes('2026'));
      assert.strictEqual(formatDate(null), '—');
      assert.strictEqual(formatDate(undefined), '—');
      assert.strictEqual(formatDate('invalid-date-string'), '—');
    });
  });

  describe('Hydration-Safe Reduced Motion (useHydratedReducedMotion)', () => {
    it('should always render false during SSR to guarantee hydration match even if matchMedia prefers reduced motion', () => {
      function Probe() {
        const reduced = useHydratedReducedMotion();
        return React.createElement('div', { 'data-reduced': String(reduced) });
      }

      const html = renderToString(React.createElement(Probe));
      assert.strictEqual(html, '<div data-reduced="false"></div>');
    });

    it('should not use framer-motion useReducedMotion directly in app or components (prevents SSR hydration mismatch)', () => {
      const filesToCheck = [
        '../src/components/landing/HeroSection.tsx',
        '../src/components/landing/ServicesSection.tsx',
        '../src/components/property/PropertyCard.tsx',
        '../src/app/marketplace/page.tsx',
      ];

      for (const relPath of filesToCheck) {
        const content = fs.readFileSync(path.resolve(__dirname, relPath), 'utf8');
        assert.ok(
          !/\buseReducedMotion\b/.test(content),
          `${relPath} must use useHydratedReducedMotion instead of framer-motion useReducedMotion`
        );
      }
    });
  });
});
