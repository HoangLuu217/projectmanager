type JwtPayload = {
  role?: string;
  sub?: number | string;
};

const decodeBase64Url = (value: string): string => {
  let normalized = value.replace(/-/g, '+').replace(/_/g, '/');
  const pad = normalized.length % 4;
  if (pad) {
    normalized += '='.repeat(4 - pad);
  }
  return atob(normalized);
};

export const getPostLoginPath = (token: string | null | undefined): string => {
  if (!token) {
    return '/my-projects';
  }

  const parts = token.split('.');
  if (parts.length < 2) {
    return '/my-projects';
  }

  try {
    const payload = JSON.parse(decodeBase64Url(parts[1])) as JwtPayload;
    return payload.role === 'admin' ? '/admin/users' : '/my-projects';
  } catch {
    return '/my-projects';
  }
};

export const getTokenRole = (token: string | null | undefined): string | null => {
  if (!token) {
    return null;
  }

  const parts = token.split('.');
  if (parts.length < 2) {
    return null;
  }

  try {
    const payload = JSON.parse(decodeBase64Url(parts[1])) as JwtPayload;
    return typeof payload.role === 'string' ? payload.role : null;
  } catch {
    return null;
  }
};

export const getTokenSubject = (token: string | null | undefined): number | null => {
  if (!token) {
    return null;
  }

  const parts = token.split('.');
  if (parts.length < 2) {
    return null;
  }

  try {
    const payload = JSON.parse(decodeBase64Url(parts[1])) as JwtPayload;
    const subject = Number(payload.sub);
    return Number.isFinite(subject) ? subject : null;
  } catch {
    return null;
  }
};

export const getTokenRole = (token: string | null | undefined): string | null => {
  if (!token) {
    return null;
  }

  const parts = token.split('.');
  if (parts.length < 2) {
    return null;
  }

  try {
    const payload = JSON.parse(decodeBase64Url(parts[1])) as JwtPayload;
    return typeof payload.role === 'string' ? payload.role : null;
  } catch {
    return null;
  }
};

export const getTokenSubject = (token: string | null | undefined): number | null => {
  if (!token) {
    return null;
  }

  const parts = token.split('.');
  if (parts.length < 2) {
    return null;
  }

  try {
    const payload = JSON.parse(decodeBase64Url(parts[1])) as JwtPayload;
    const subject = Number(payload.sub);
    return Number.isFinite(subject) ? subject : null;
  } catch {
    return null;
  }
};
