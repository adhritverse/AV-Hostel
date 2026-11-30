/**
 * Central seed configuration and constants
 */
export const SEED_CONFIG = {
  // Demo tag prefix or attribute to safely distinguish and clean up seeded demo data
  DEMO_TAG: 'DEMO_SEED_AV',
  // Reference date: relative dates will be computed around this or Date.now()
  REFERENCE_DATE: new Date(),
  // Realistic Indian Pricing constants (in minor units: 1 INR = 100 paise)
  CURRENCY: 'INR',
  CITIES: [
    {
      name: 'Bengaluru',
      state: 'Karnataka',
      stateCode: 'KA',
      country: 'India',
      countryCode: 'IN',
    },
    {
      name: 'Indore',
      state: 'Madhya Pradesh',
      stateCode: 'MP',
      country: 'India',
      countryCode: 'IN',
    },
    {
      name: 'Pune',
      state: 'Maharashtra',
      stateCode: 'MH',
      country: 'India',
      countryCode: 'IN',
    },
    {
      name: 'Kota',
      state: 'Rajasthan',
      stateCode: 'RJ',
      country: 'India',
      countryCode: 'IN',
    },
    {
      name: 'Delhi',
      state: 'Delhi',
      stateCode: 'DL',
      country: 'India',
      countryCode: 'IN',
    },
  ],
};
