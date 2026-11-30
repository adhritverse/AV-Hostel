import { CityModel } from '../../models/cities/City';
import { SEED_CONFIG } from '../config';

export async function seedCities(): Promise<Map<string, any>> {
  const cityMap = new Map<string, any>();

  for (const c of SEED_CONFIG.CITIES) {
    let city = await CityModel.findOne({ normalizedName: c.name.toLowerCase() });
    if (!city) {
      city = await CityModel.create({
        name: c.name,
        normalizedName: c.name.toLowerCase(),
        state: c.state,
        normalizedState: c.state.toLowerCase(),
        stateCode: c.stateCode,
        country: c.country,
        normalizedCountry: c.country.toLowerCase(),
        countryCode: c.countryCode,
        status: 'active',
      });
    }
    cityMap.set(c.name, city);
  }

  return cityMap;
}
