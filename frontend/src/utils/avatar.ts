export const resolveAvatarUrl = (avatarUrl?: string | null): string | null => {
  if (!avatarUrl) {
    return null;
  }

  if (/^(https?:)?\/\//i.test(avatarUrl) || avatarUrl.startsWith('data:') || avatarUrl.startsWith('blob:')) {
    return avatarUrl;
  }

  const apiBase = import.meta.env.VITE_API_URL || 'http://localhost:3000/api';
  const apiOrigin = apiBase.replace(/\/api\/?$/, '');

  if (avatarUrl.startsWith('/')) {
    return `${apiOrigin}${avatarUrl}`;
  }

  return `${apiOrigin}/${avatarUrl}`;
};

export const getAvatarInitials = (value?: string | null): string => {
  const normalized = (value ?? '').trim();
  if (!normalized) {
    return '?';
  }

  const parts = normalized.split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return normalized.slice(0, 2).toUpperCase() || '?';
  }

  return parts
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('') || normalized.slice(0, 2).toUpperCase() || '?';
};
