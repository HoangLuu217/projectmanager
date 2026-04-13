const vietnamTimeZone = 'Asia/Ho_Chi_Minh';

const buildDate = (value: string | Date): Date => (value instanceof Date ? value : new Date(value));

const isValidDate = (value: Date): boolean => !Number.isNaN(value.getTime());

export const formatVietnamDateTime = (value?: string | Date | null): string => {
  if (!value) {
    return '-';
  }

  const date = buildDate(value);
  if (!isValidDate(date)) {
    return '-';
  }

  return new Intl.DateTimeFormat('en-US', {
    dateStyle: 'short',
    timeStyle: 'medium',
    timeZone: vietnamTimeZone,
  }).format(date);
};

export const formatVietnamDate = (value?: string | Date | null): string => {
  if (!value) {
    return '-';
  }

  const date = buildDate(value);
  if (!isValidDate(date)) {
    return '-';
  }

  return new Intl.DateTimeFormat('en-US', {
    dateStyle: 'medium',
    timeZone: vietnamTimeZone,
  }).format(date);
};