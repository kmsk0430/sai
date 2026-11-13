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
