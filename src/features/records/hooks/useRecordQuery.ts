import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';

export function useRecordQuery<T>(query: () => Promise<T>) {
  const [data, setData] = useState<T>();
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useFocusEffect(useCallback(() => {
    // 재시도 횟수가 바뀌면 포커스 중인 화면에서도 조회를 다시 실행한다.
    void attempt;
    let active = true;
    setLoading(true);
    setFailed(false);
    query().then((result) => {
      if (active) setData(result);
    }).catch(() => {
      if (active) setFailed(true);
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [query, attempt]));

  // 이미 받은 데이터가 있으면 다시 조회하는 동안에도 화면을 유지한다.
  // 로딩 표시로 바꾸면 목록이 다시 만들어져 스크롤 위치를 잃는다.
  return { data, updateData: setData, loading: loading && data === undefined, failed, retry: () => setAttempt((value) => value + 1) };
}
