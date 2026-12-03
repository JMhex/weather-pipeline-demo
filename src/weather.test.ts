import { afterEach, describe, expect, it, vi } from 'vitest';
import { describeWeatherCode, getForecast, searchTowns } from './weather';

// Replaces the global fetch with a fake that answers with the given body and status.
function stubFetch(body: unknown, status = 200) {
  const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status }));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('describeWeatherCode', () => {
  it('turns WMO codes into labels', () => {
    expect(describeWeatherCode(0)).toBe('Clear sky');
    expect(describeWeatherCode(2)).toBe('Partly cloudy');
    expect(describeWeatherCode(63)).toBe('Rain');
    expect(describeWeatherCode(95)).toBe('Thunderstorm');
  });

  it('returns Unknown for a code it does not know', () => {
    expect(describeWeatherCode(1234)).toBe('Unknown');
  });
});

describe('searchTowns', () => {
  it('calls the geocoding API and maps admin1 to region', async () => {
    const fetchMock = stubFetch({
      results: [
        {
          name: 'Montagu',
          admin1: 'Western Cape',
          country: 'South Africa',
          latitude: -33.78,
          longitude: 20.12,
        },
      ],
    });

    const towns = await searchTowns('Montagu');

    const url = String(fetchMock.mock.calls[0][0]);
    expect(
      url.startsWith('https://geocoding-api.open-meteo.com/v1/search?name=Montagu&count=5'),
    ).toBe(true);
    expect(towns).toEqual([
      {
        name: 'Montagu',
        region: 'Western Cape',
        country: 'South Africa',
        latitude: -33.78,
        longitude: 20.12,
      },
    ]);
  });

  it('URL-encodes the town name', async () => {
    const fetchMock = stubFetch({ results: [] });

    await searchTowns('Saint-Étienne');

    const url = String(fetchMock.mock.calls[0][0]);
    expect(url).toContain('name=Saint-%C3%89tienne');
  });

  it('returns an empty list for a blank query and does not call the API', async () => {
    const fetchMock = stubFetch({ results: [] });

    const towns = await searchTowns('   ');

    expect(towns).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('returns an empty list when the response has no results key', async () => {
    stubFetch({ generationtime_ms: 0.5 });

    const towns = await searchTowns('zzzz');

    expect(towns).toEqual([]);
  });

  it('rejects with the status code when the API fails', async () => {
    stubFetch({ error: true }, 500);

    await expect(searchTowns('Montagu')).rejects.toThrow('500');
  });
});

// A forecast response in the shape the Open-Meteo forecast API returns.
const forecastResponse = {
  current: {
    temperature_2m: 71.6,
    relative_humidity_2m: 40,
    wind_speed_10m: 12.5,
    weather_code: 2,
  },
  daily: {
    time: ['2026-12-03', '2026-12-04'],
    weather_code: [2, 63],
    temperature_2m_max: [80.1, 75.2],
    temperature_2m_min: [55.4, 54.0],
    precipitation_sum: [0, 4.2],
  },
};

describe('getForecast', () => {
  it('calls the forecast API with the right parameters and maps the response', async () => {
    const fetchMock = stubFetch(forecastResponse);

    const forecast = await getForecast(-33.78, 20.12, 'fahrenheit');

    const url = new URL(String(fetchMock.mock.calls[0][0]));
    expect(url.origin + url.pathname).toBe('https://api.open-meteo.com/v1/forecast');
    expect(url.searchParams.get('latitude')).toBe('-33.78');
    expect(url.searchParams.get('longitude')).toBe('20.12');
    expect(url.searchParams.get('current')).toBe(
      'temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code',
    );
    expect(url.searchParams.get('daily')).toBe(
      'weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum',
    );
    expect(url.searchParams.get('forecast_days')).toBe('5');
    expect(url.searchParams.get('timezone')).toBe('auto');
    expect(url.searchParams.get('temperature_unit')).toBe('fahrenheit');

    expect(forecast).toEqual({
      current: { temperature: 71.6, humidity: 40, windSpeed: 12.5, code: 2 },
      daily: [
        { date: '2026-12-03', max: 80.1, min: 55.4, precipitation: 0, code: 2 },
        { date: '2026-12-04', max: 75.2, min: 54.0, precipitation: 4.2, code: 63 },
      ],
    });
  });

  it('leaves out temperature_unit for celsius', async () => {
    const fetchMock = stubFetch(forecastResponse);

    await getForecast(-33.78, 20.12, 'celsius');

    const url = new URL(String(fetchMock.mock.calls[0][0]));
    expect(url.searchParams.has('temperature_unit')).toBe(false);
  });

  it('rejects with the status code when the API fails', async () => {
    stubFetch({ error: true }, 500);

    await expect(getForecast(-33.78, 20.12, 'celsius')).rejects.toThrow('500');
  });
});
