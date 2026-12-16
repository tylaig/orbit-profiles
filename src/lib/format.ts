export const GOOGLE_COLORS = [
  { name: 'Google Blue', value: '#1A73E8' },
  { name: 'Emerald', value: '#1E8E3E' },
  { name: 'Crimson', value: '#D93025' },
  { name: 'Amber', value: '#F29900' },
  { name: 'Purple', value: '#9334E6' },
  { name: 'Teal', value: '#007B83' },
  { name: 'Pink', value: '#E52592' },
  { name: 'Indigo', value: '#3F51B5' },
];

export const USER_AGENT_PRESETS = [
  {
    label: 'Padrão do Chrome instalado (Recomendado)',
    value: '',
  },
  {
    label: 'Chrome 134 — Linux x86_64',
    value:
      'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36',
  },
  {
    label: 'Chrome 134 — Windows 11',
    value:
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36',
  },
  {
    label: 'Chrome 134 — macOS Sonoma',
    value:
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36',
  },
];

export const TIMEZONE_OPTIONS = [
  'America/Sao_Paulo',
  'America/Manaus',
  'America/Fortaleza',
  'America/New_York',
  'America/Los_Angeles',
  'Europe/Lisbon',
  'Europe/London',
  'Europe/Madrid',
  'UTC',
];

export const LANGUAGE_OPTIONS = [
  { label: 'Português (Brasil)', value: 'pt-BR' },
  { label: 'English (United States)', value: 'en-US' },
  { label: 'Español (España)', value: 'es-ES' },
  { label: 'Português (Portugal)', value: 'pt-PT' },
];

export function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '0 KB';
  const units = ['B', 'KB', 'MB', 'GB'];
  let idx = 0;
  let value = bytes;
  while (value >= 1024 && idx < units.length - 1) {
    value /= 1024;
    idx++;
  }
  return `${value.toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`;
}

export function formatRelativeDate(iso?: string): string {
  if (!iso) return 'Nunca usado';
  const date = new Date(iso);
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSec < 60) return 'agora mesmo';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `há ${diffMin} min`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `há ${diffHour}h`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 7) return `há ${diffDay}d`;
  return date.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' });
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'OP';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}
