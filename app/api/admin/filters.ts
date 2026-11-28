import { isCountry } from '@/lib/geo';
import type { Filters } from '@/lib/admin';

export function filtersFrom(req: Request): Filters {
  const url = new URL(req.url);
  const days = Number(url.searchParams.get('days'));
  const country = url.searchParams.get('country');
  return {
    days: [7, 30, 90, 365].includes(days) ? days : null,
    country: isCountry(country) ? country : null,
  };
}
