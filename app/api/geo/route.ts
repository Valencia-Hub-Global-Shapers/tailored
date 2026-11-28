import { json } from '@/lib/api';
import { isCountry, regionsOf } from '@/lib/geo';

// Suggests a country and region from the hosting platform's geo headers.
// Nothing is stored: the player confirms or changes it in onboarding.
export async function GET(req: Request) {
  const country = req.headers.get('x-vercel-ip-country')?.toUpperCase() ?? null;
  const regionCode = req.headers.get('x-vercel-ip-country-region')?.toUpperCase() ?? null;
  if (!isCountry(country)) return json({ country: null, region: null });
  const regions = regionsOf(country);
  const region = regions && regionCode && `${country}-${regionCode}` in regions
    ? `${country}-${regionCode}` : null;
  return json({ country, region });
}
