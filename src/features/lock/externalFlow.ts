/**
 * 사진 선택창·공유창·권한창·Google 로그인은 잠깐 앱을 배경으로 보낸다. 사이가 직접 연 화면에서
 * 돌아왔는데 잠금 화면이 뜨면 하던 일이 끊기므로, 그 사이에 배경으로 간 것은 따로 구분한다.
 */
let depth = 0;

export async function withExternalFlow<T>(run: () => Promise<T>): Promise<T> {
  depth++;
  try { return await run(); }
  finally { depth--; }
}

export function isExternalFlowActive() {
  return depth > 0;
}
