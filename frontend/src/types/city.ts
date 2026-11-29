export type CityStatus = 'active' | 'inactive';

export interface City {
  id: string;
  name: string;
  normalizedName?: string;
  state: string;
  stateCode?: string;
  country: string;
  countryCode?: string;
  status: CityStatus;
  createdAt?: string;
  updatedAt?: string;
  createdBy?: {
    id: string;
    email?: string;
    displayName?: string;
  } | null;
  updatedBy?: {
    id: string;
    email?: string;
    displayName?: string;
  } | null;
  propertyCount?: number;
  platformManagerCount?: number;
}

export interface CityQueryOptions {
  search?: string;
  state?: string;
  country?: string;
  status?: CityStatus | 'all';
  page?: number;
  limit?: number;
}

export interface CitiesListResponse {
  cities: City[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface CreateCityPayload {
  name: string;
  state: string;
  stateCode?: string;
  country?: string;
  countryCode?: string;
  status?: CityStatus;
}

export interface UpdateCityPayload {
  name?: string;
  state?: string;
  stateCode?: string;
  country?: string;
  countryCode?: string;
  status?: CityStatus;
}
