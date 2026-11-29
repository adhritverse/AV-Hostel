'use client';

import React from 'react';
import { Navbar } from '../components/navigation/Navbar';
import { HeroSection } from '../components/landing/HeroSection';
import { PropertiesSection } from '../components/landing/PropertiesSection';
import { ServicesSection } from '../components/landing/ServicesSection';
import { Footer } from '../components/landing/Footer';

export default function HomePage() {
  return (
    <div className="min-h-screen bg-white text-[#172B4D] flex flex-col">
      {/* Editorial Navigation */}
      <Navbar />

      {/* Main Editorial Content */}
      <main className="flex-1">
        <HeroSection />
        <PropertiesSection />
        <ServicesSection />
      </main>

      {/* Global Brand Footer */}
      <Footer />
    </div>
  );
}
