export function localDateKey(value: string) {
  const date = new Date(value);
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

export function formatTime(value: string) {
  return new Date(value).toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' });
}

export function englishMonth(value: string) {
  return new Date(value).toLocaleDateString('en-US', { month: 'long' }).toUpperCase();
}

export function formatRecordDate(value: string) {
  const date = new Date(value);
  return `${date.getFullYear()}. ${String(date.getMonth() + 1).padStart(2, '0')}. ${String(date.getDate()).padStart(2, '0')}. ${date.toLocaleDateString('ko-KR', { weekday: 'long' })}`;
}

export function selectRecordDay(value: Date, day: Date, now: Date) {
  const date = new Date(value);
  date.setFullYear(day.getFullYear(), day.getMonth(), day.getDate());
  const adjusted = date > now && localDateKey(date.toISOString()) === localDateKey(now.toISOString());
  return { date: adjusted ? now : date, adjusted };
}
