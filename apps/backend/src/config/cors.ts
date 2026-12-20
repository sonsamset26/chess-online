const LOCAL_DEV_ORIGINS = [
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  'capacitor://localhost',
  'http://localhost',
];

export function getAllowedOrigins(): string[] {
  const configured = (process.env.CLIENT_URL || '')
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  if (process.env.NODE_ENV === 'production' && configured.length > 0) {
    return configured;
  }

  return Array.from(new Set([...configured, ...LOCAL_DEV_ORIGINS]));
}

export function isOriginAllowed(origin?: string): boolean {
  // Allow same-origin, server-to-server, Swagger UI, and native mobile requests without Origin
  if (!origin) return true;
  const normalized = origin.replace(/\/+$/, '');
  return getAllowedOrigins().includes(normalized);
}
