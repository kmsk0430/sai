export function readCapturedAt(exif: Record<string, unknown> | null | undefined): string | undefined {
  const value = exif?.DateTimeOriginal;
  if (typeof value !== 'string') return undefined;
  const match = /^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2}):(\d{2})$/.exec(value);
  if (!match) return undefined;
  const [, year, month, day, hour, minute, second] = match.map(Number);
  const local = new Date(year, month - 1, day, hour, minute, second);
  if (year < 1900 || local.getFullYear() !== year || local.getMonth() !== month - 1 || local.getDate() !== day
    || local.getHours() !== hour || local.getMinutes() !== minute || local.getSeconds() !== second) return undefined;
  const offset = exif?.OffsetTimeOriginal;
  // 시간대가 없는 EXIF는 기기 시간대로 읽는다. 추정한 현재 위치는 사용하지 않는다.
  if (typeof offset !== 'string' || !/^[+-](?:0\d|1[0-4]):[0-5]\d$/.test(offset)) return local.toISOString();
  const iso = `${match[1]}-${match[2]}-${match[3]}T${match[4]}:${match[5]}:${match[6]}${offset}`;
  const timestamp = new Date(iso);
  return Number.isFinite(timestamp.getTime()) ? timestamp.toISOString() : undefined;
}

export interface PhotoCoordinates { latitude: number; longitude: number; }

/** Expo의 소수 좌표와 EXIF 원본의 도·분·초/분수 표현을 함께 지원한다. */
export function readPhotoCoordinates(exif: Record<string, unknown> | null | undefined): PhotoCoordinates | undefined {
  function coordinate(value: unknown, ref: unknown, latitude: boolean): number | undefined {
    const direction = typeof ref === 'string' ? ref.trim().toUpperCase() : undefined;
    if (direction !== undefined && !(latitude ? ['N', 'S'] : ['E', 'W']).includes(direction)) return undefined;
    function number(part: unknown): number {
      if (typeof part === 'number') return part;
      if (typeof part !== 'string' || !part.trim()) return NaN;
      const fraction = /^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/.exec(part.trim());
      return fraction ? Number(fraction[1]) / Number(fraction[2]) : Number(part);
    }
    const parts = Array.isArray(value) ? value : typeof value === 'string' && /[, ]/.test(value.trim()) ? value.trim().split(/[, ]+/) : null;
    let result: number;
    if (parts) {
      if (parts.length !== 3 || !direction) return undefined;
      const [degrees, minutes, seconds] = parts.map(number);
      if (![degrees, minutes, seconds].every(Number.isFinite) || degrees < 0 || minutes < 0 || minutes >= 60 || seconds < 0 || seconds >= 60) return undefined;
      result = degrees + minutes / 60 + seconds / 3600;
    } else result = number(value);
    if (!Number.isFinite(result)) return undefined;
    if (direction) result = Math.abs(result) * (direction === 'S' || direction === 'W' ? -1 : 1);
    return Math.abs(result) <= (latitude ? 90 : 180) ? result : undefined;
  }
  const latitude = coordinate(exif?.GPSLatitude, exif?.GPSLatitudeRef, true);
  const longitude = coordinate(exif?.GPSLongitude, exif?.GPSLongitudeRef, false);
  return latitude === undefined || longitude === undefined || (latitude === 0 && longitude === 0) ? undefined : { latitude, longitude };
}
