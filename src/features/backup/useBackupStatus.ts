import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { loadBackupStatus, type BackupStatus } from '@/features/backup/status';

/** 화면에 돌아올 때마다 다시 읽는다. 읽지 못하면 상태 없이 기존 안내만 보여준다. */
export function useBackupStatus() {
  const [status, setStatus] = useState<BackupStatus>();
  const refresh = useCallback(() => {
    let active = true;
    void loadBackupStatus().then((value) => { if (active) setStatus(value); }).catch(() => {});
    return () => { active = false; };
  }, []);
  useFocusEffect(refresh);
  return { status, refresh };
}
