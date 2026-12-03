import { BLUEPRINT_CONSTRAINTS } from './bingo';

const DEVICE_ID_STORAGE_KEY = 'ghb_device_id';

export function getOrCreateDeviceId(): string {
  if (typeof window === 'undefined') {
    return 'dev-ssr';
  }
  try {
    const existing = window.localStorage.getItem(DEVICE_ID_STORAGE_KEY);
    if (existing && BLUEPRINT_CONSTRAINTS.ID_PATTERN.test(existing) && existing.length <= 48) {
      return existing;
    }
    const randomPart =
      typeof window.crypto?.randomUUID === 'function'
        ? window.crypto.randomUUID().replace(/-/g, '').slice(0, 20)
        : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
    const nextId = `dev-${randomPart}`;
    window.localStorage.setItem(DEVICE_ID_STORAGE_KEY, nextId);
    return nextId;
  } catch {
    return `dev-${Date.now().toString(36)}`;
  }
}

export function getDeviceLabel(): string {
  if (typeof navigator === 'undefined') {
    return 'Web Browser';
  }
  const ua = navigator.userAgent;

  let browser = 'Browser';
  if (ua.includes('Edg/')) browser = 'Edge';
  else if (ua.includes('OPR/') || ua.includes('Opera')) browser = 'Opera';
  else if (ua.includes('Chrome/') && !ua.includes('Edg/')) browser = 'Chrome';
  else if (ua.includes('Firefox/')) browser = 'Firefox';
  else if (ua.includes('Safari/') && !ua.includes('Chrome/')) browser = 'Safari';

  let os = 'Device';
  if (ua.includes('iPhone')) os = 'iPhone';
  else if (ua.includes('iPad')) os = 'iPad';
  else if (ua.includes('Android')) os = 'Android';
  else if (ua.includes('Windows')) os = 'Windows';
  else if (ua.includes('Macintosh') || ua.includes('Mac OS')) os = 'macOS';
  else if (ua.includes('Linux')) os = 'Linux';

  return `${browser} · ${os}`.slice(0, 80);
}

export function getCurrentOriginHost(): string {
  if (typeof window === 'undefined') {
    return 'localhost';
  }
  return (window.location.hostname || window.location.host || 'localhost').slice(0, 120);
}
