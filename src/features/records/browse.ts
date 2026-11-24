import type { RecordPhoto, RecordPlace } from '@/features/records/types';

export interface MonthKey { year: number; /** 0부터 시작한다. */ month: number }
export interface MonthCount extends MonthKey { count: number }

/** 기록 시각은 UTC로 저장하므로 달과 날짜는 기기의 현지 시각으로 나눈다. */
export function countMonths(occurredAts: readonly string[]): MonthCount[] {
  const counts = new Map<number, number>();
  for (const value of occurredAts) {
    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) continue;
    const key = date.getFullYear() * 12 + date.getMonth();
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts].sort(([a], [b]) => b - a).map(([key, count]) => ({ year: Math.floor(key / 12), month: key % 12, count }));
}

/** 그 달의 시작과 다음 달의 시작. 조회는 시작 이상, 끝 미만으로 한다. */
export function monthRange({ year, month }: MonthKey) {
  return { from: new Date(year, month, 1).toISOString(), to: new Date(year, month + 1, 1).toISOString() };
}

export interface CalendarDay { day: number; count: number; photo?: RecordPhoto }

/** 일요일부터 시작하는 주 단위 달력. 그 달에 속하지 않는 칸은 null이다. */
export function buildCalendar({ year, month }: MonthKey, records: readonly { occurredAt: string; photos: readonly RecordPhoto[] }[]): (CalendarDay | null)[][] {
  const days = Array.from({ length: new Date(year, month + 1, 0).getDate() }, (_, index): CalendarDay => ({ day: index + 1, count: 0 }));
  for (const record of records) {
    const date = new Date(record.occurredAt);
    if (date.getFullYear() !== year || date.getMonth() !== month) continue;
    const cell = days[date.getDate() - 1];
    cell.count++;
    // 목록이 최신순이므로 그날 가장 나중에 남긴 사진이 대표가 된다.
    cell.photo ??= record.photos[0];
  }
  const cells: (CalendarDay | null)[] = [...Array<null>(new Date(year, month, 1).getDay()).fill(null), ...days];
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, week) => cells.slice(week * 7, week * 7 + 7));
}

const DISTRICT = /^[^\d].*(동|읍|면|리|가)$/;
const ROAD = /^[^\d].*(로|길)$/;

/**
 * 장소 이름이 있으면 그 이름으로, 주소만 있으면 동·읍·면(도로명 주소는 길 이름)까지 잘라서 묶는다.
 * 주소 글자만 보고 자르므로 해외 주소처럼 규칙에 맞지 않으면 앞의 세 마디를 쓴다.
 */
export function placeGroupLabel(place: RecordPlace | undefined): string | undefined {
  const name = place?.name?.trim();
  if (name) return name;
  const words = place?.address?.trim().split(/\s+/).filter(Boolean) ?? [];
  if (words[0] === '대한민국') words.shift();
  if (!words.length) return undefined;
  // 건물의 동(101동)보다 앞에 나오는 행정구역이나 길 이름에서 끊는다. 첫 마디는 시·도라 건너뛴다.
  const end = words.findIndex((word, index) => index > 0 && index < 5 && (DISTRICT.test(word) || ROAD.test(word)));
  return words.slice(0, end > 0 ? end + 1 : 3).join(' ');
}

export interface PlaceRow { id: string; occurredAt: string; place?: RecordPlace; photo?: RecordPhoto }
export interface PlaceGroup { label: string; count: number; latestAt: string; photo?: RecordPhoto; /** 최신순. */ ids: string[] }

/** 최신순으로 받은 기록을 장소별로 묶어 기록이 많은 곳부터 돌려준다. */
export function groupPlaces(rows: readonly PlaceRow[]): PlaceGroup[] {
  const groups = new Map<string, PlaceGroup>();
  for (const row of rows) {
    const label = placeGroupLabel(row.place);
    if (!label) continue;
    // 띄어쓰기와 대소문자만 다른 이름은 같은 곳으로 본다.
    const key = label.replace(/\s+/g, '').toLowerCase();
    const group = groups.get(key);
    if (group) { group.count++; group.ids.push(row.id); group.photo ??= row.photo; }
    else groups.set(key, { label, count: 1, latestAt: row.occurredAt, photo: row.photo, ids: [row.id] });
  }
  return [...groups.values()].sort((a, b) => b.count - a.count || b.latestAt.localeCompare(a.latestAt));
}
