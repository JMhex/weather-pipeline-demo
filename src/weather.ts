export type Town = {
  name: string;
  region?: string;
  country: string;
  latitude: number;
  longitude: number;
};

// The fields we read from one Open-Meteo geocoding result.
type GeocodingResult = {
  name: string;
  admin1?: string;
  country: string;
  latitude: number;
  longitude: number;
};

// Finds up to 5 towns that match the query, through the Open-Meteo geocoding API.
export async function searchTowns(query: string): Promise<Town[]> {
  const name = query.trim();
  if (name === '') return [];

  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&count=5`;
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Town search failed with status ${response.status}`);
  }

  const data = (await response.json()) as { results?: GeocodingResult[] };
  return (data.results ?? []).map((result) => ({
    name: result.name,
    region: result.admin1,
    country: result.country,
    latitude: result.latitude,
    longitude: result.longitude,
  }));
}

export type Unit = 'celsius' | 'fahrenheit';

export type Forecast = {
  current: { temperature: number; humidity: number; windSpeed: number; code: number };
  daily: { date: string; max: number; min: number; precipitation: number; code: number }[];
};

// The fields we read from the Open-Meteo forecast response.
// The daily values come as parallel arrays: index i in each array is day i.
type ForecastResponse = {
  current: {
    temperature_2m: number;
    relative_humidity_2m: number;
    wind_speed_10m: number;
    weather_code: number;
  };
  daily: {
    time: string[];
    weather_code: number[];
    temperature_2m_max: number[];
    temperature_2m_min: number[];
    precipitation_sum: number[];
  };
};

// Gets the current weather and a 5-day forecast for one place.
export async function getForecast(
  latitude: number,
  longitude: number,
  unit: Unit,
): Promise<Forecast> {
  const params = new URLSearchParams({
    latitude: String(latitude),
    longitude: String(longitude),
    current: 'temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum',
    forecast_days: '5',
    timezone: 'auto',
  });
  // Celsius is the API default, so we send the unit only for fahrenheit.
  if (unit === 'fahrenheit') params.set('temperature_unit', 'fahrenheit');

  const response = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`);
  if (!response.ok) {
    throw new Error(`Forecast request failed with status ${response.status}`);
  }

  const data = (await response.json()) as ForecastResponse;
  return {
    current: {
      temperature: data.current.temperature_2m,
      humidity: data.current.relative_humidity_2m,
      windSpeed: data.current.wind_speed_10m,
      code: data.current.weather_code,
    },
    daily: data.daily.time.map((date, i) => ({
      date,
      max: data.daily.temperature_2m_max[i],
      min: data.daily.temperature_2m_min[i],
      precipitation: data.daily.precipitation_sum[i],
      code: data.daily.weather_code[i],
    })),
  };
}

// Turns a WMO weather code (as Open-Meteo returns it) into a short label.
export function describeWeatherCode(code: number): string {
  if (code === 0) return 'Clear sky';
  if (code === 1) return 'Mainly clear';
  if (code === 2) return 'Partly cloudy';
  if (code === 3) return 'Overcast';
  if (code === 45 || code === 48) return 'Fog';
  if (code >= 51 && code <= 57) return 'Drizzle';
  if (code >= 61 && code <= 67) return 'Rain';
  if (code >= 71 && code <= 77) return 'Snow';
  if (code >= 80 && code <= 82) return 'Rain showers';
  if (code >= 95 && code <= 99) return 'Thunderstorm';
  return 'Unknown';
}
