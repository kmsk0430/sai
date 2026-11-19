import { useDialog } from '@/components/DialogProvider';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useRouter, usePreventRemove } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Sharing from 'expo-sharing';
import { AppText } from '@/components/AppText';
import type { AppTheme } from '@/constants/theme';
import { useThemedStyles } from '@/features/appearance/useThemedStyles';
import { useTheme } from '@/features/appearance/ThemeProvider';
import { SettingsHeader } from '@/features/settings/SettingsHeader';
import { createBackup, discardBackup, inspectBackupFile, prepareBackup, restoreBackup, type PreparedBackup } from '@/features/backup/repository';

import { markBackedUp } from '@/features/backup/status';
import { useBackupStatus } from '@/features/backup/useBackupStatus';
import { connectDrive, disconnectDrive, downloadDriveBackup, driveBackupAvailable, listDriveBackups, removeCachedDriveFile, uploadDriveBackup, type DriveBackup } from '@/features/backup/drive';

export default function BackupScreen() {
  const showDialog = useDialog();
  const router = useRouter();
  const styles = useThemedStyles(createStyles);
  const { theme } = useTheme();
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [progress, setProgress] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [driveEmail, setDriveEmail] = useState('');
  const [driveBackups, setDriveBackups] = useState<DriveBackup[] | null>(null);
  const [prepared, setPrepared] = useState<PreparedBackup | null>(null);
  const preparedRef = useRef<PreparedBackup | null>(null);
  const { status, refresh: refreshStatus } = useBackupStatus();

  usePreventRemove(busy, () => showDialog('백업 처리 중이에요', '작업이 끝날 때까지 잠시 기다려주세요.'));
  useEffect(() => () => {
    if (preparedRef.current) discardBackup(preparedRef.current.directory);
  }, []);

  function clearPrepared() {
    if (preparedRef.current) discardBackup(preparedRef.current.directory);
    preparedRef.current = null;
    setPrepared(null);
  }

  async function run(operation: () => Promise<void>) {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError('');
    setMessage('');
    try { await operation(); }
    catch (cause) {
      setError(cause instanceof Error ? cause.message : '처리하지 못했어요. 저장 공간과 파일을 확인한 뒤 다시 시도해주세요.');
    } finally {
      busyRef.current = false;
      setBusy(false);
      setProgress('');
    }
  }

  async function exportBackup() {
    await run(async () => {
      if (Platform.OS === 'web' || !await Sharing.isAvailableAsync()) throw new Error('백업은 Android·iOS 앱에서 사용할 수 있어요.');
      const file = await createBackup(setProgress);
      setProgress('백업 파일을 저장할 곳을 선택해주세요.');
      // 수신 앱이 읽을 시간을 보장하기 위해 공유 직후 지우지 않고 하루 뒤 정리한다.
      await Sharing.shareAsync(file.uri, { mimeType: 'application/zip', UTI: 'public.zip-archive', dialogTitle: '사이 백업 저장하기' });
      // Android 공유창은 저장 여부를 알려주지 않는다. 파일을 만들어 내보낸 시각으로 기록한다.
      await markBackedUp('file').then(refreshStatus).catch(() => {});
      setMessage('공유창을 닫았어요. 선택한 앱에 백업 파일이 저장됐는지 확인해주세요. 취소했다면 다시 내보낼 수 있어요.');
    });
  }

  async function importBackup() {
    await run(async () => {
      if (Platform.OS === 'web') throw new Error('복원은 Android·iOS 앱에서 사용할 수 있어요.');
      const result = await prepareBackup(setProgress);
      preparedRef.current = result;
      setPrepared(result);
    });
  }

  async function changeDriveConnection() {
    await run(async () => {
      setProgress('Google 계정을 확인하고 있어요.');
      if (driveEmail) {
        await disconnectDrive();
        setDriveEmail('');
        setDriveBackups(null);
        return;
      }
      const account = await connectDrive();
      if (account) setDriveEmail(account.email);
    });
  }

  async function withDrive(operation: (accessToken: string) => Promise<void>) {
    await run(async () => {
      setProgress('Google 계정을 확인하고 있어요.');
      const account = await connectDrive();
      if (!account || account.email !== driveEmail) {
        setDriveEmail(account?.email ?? '');
        setDriveBackups(null);
        if (account) setMessage('변경된 Google 계정을 확인하고 다시 선택해주세요.');
        return;
      }
      await operation(account.accessToken);
    });
  }

  function saveToDrive() {
    return withDrive(async (token) => {
      const file = await createBackup(setProgress);
      try {
        setProgress('Google Drive에 백업을 저장하고 있어요.');
        await uploadDriveBackup(file, token);
        setDriveBackups(null);
        await markBackedUp('drive').then(refreshStatus).catch(() => {});
        setMessage('내 Google Drive에 백업을 저장했어요.');
      } finally {
        discardBackup(file.parentDirectory);
      }
    });
  }

  function openDriveBackups() {
    return withDrive(async (token) => {
      setProgress('Google Drive에서 백업을 찾고 있어요.');
      setDriveBackups(null);
      setDriveBackups(await listDriveBackups(token));
    });
  }

  function selectDriveBackup(backup: DriveBackup) {
    return withDrive(async (token) => {
      setProgress('Google Drive에서 백업을 내려받고 있어요.');
      const file = await downloadDriveBackup(backup, token);
      try {
        const result = await inspectBackupFile(file, setProgress);
        preparedRef.current = result;
        setPrepared(result);
        setDriveBackups(null);
      } finally {
        removeCachedDriveFile(file);
      }
    });
  }

  function confirmRestore() {
    if (!prepared || busyRef.current) return;
    showDialog('백업 내용으로 교체할까요?',
      `현재 기록 ${prepared.currentRecordCount}개를 지우고 백업의 기록 ${prepared.manifest.records.length}개로 교체해요. 먼저 현재 기록을 백업해두세요.`, [
        { text: '취소', style: 'cancel' },
        { text: '기록 교체하기', style: 'destructive', onPress: () => void run(async () => {
          const count = prepared.manifest.records.length;
          try { await restoreBackup(prepared, setProgress); }
          finally { clearPrepared(); }
          setMessage(`기록 ${count}개를 복원했어요.`);
          showDialog('복원했어요', `기록 ${count}개와 사진 ${prepared.manifest.files.length}장을 복원했어요.`, [
            { text: '홈에서 보기', onPress: () => router.dismissTo('/') },
          ]);
        }) },
      ]);
  }

  return <SafeAreaView style={styles.screen}>
    <ScrollView contentContainerStyle={styles.content}>
      <SettingsHeader title="백업과 복원" />
      <AppText variant="title" style={styles.heading}>남긴 순간을 안전하게</AppText>
      <AppText style={styles.description}>기록과 사진을 한 파일로 보관해요.{ '\n' }Google Drive 등 원하는 곳에 직접 저장할 수 있어요.</AppText>
      <View style={styles.notice}>
        <AppText style={styles.noticeText}>앱을 삭제하면 기기에 저장한 기록도 사라질 수 있어요. 중요한 기록은 주기적으로 백업해주세요.</AppText>
      </View>
      {status && <View style={styles.lastBackup}>
        <AppText style={styles.statusTitle}>{status.lastAt
          ? `마지막 백업 · ${new Date(status.lastAt).toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric' })}`
          : '아직 백업한 적 없어요'}</AppText>
        <AppText variant="caption" style={styles.statusDetail}>{status.lastAt
          ? `${status.kind === 'drive' ? 'Google Drive에 저장했어요.' : '백업 파일로 내보냈어요.'} ${status.newRecords ? `그 뒤로 새 기록이 ${status.newRecords}개 늘었어요.` : '그 뒤로 새로 남긴 기록은 없어요.'}`
          : status.newRecords ? `지금까지 남긴 기록 ${status.newRecords}개가 이 기기에만 있어요.` : '기록을 남기면 여기서 백업 상태를 볼 수 있어요.'}</AppText>
      </View>}
      <View style={styles.section}>
        <AppText style={styles.label}>백업 내보내기</AppText>
        <AppText variant="caption" style={styles.description}>모든 글·사진·날짜·장소를 ZIP 파일로 만들어요. 글꼴 설정은 포함하지 않아요.</AppText>
        <Pressable accessibilityRole="button" accessibilityState={{ disabled: busy || !!prepared }} disabled={busy || !!prepared}
          onPress={() => void exportBackup()} style={[styles.primary, (busy || !!prepared) && styles.disabled]}>
          <AppText style={styles.primaryText}>백업 파일 만들기</AppText>
        </Pressable>
      </View>
      <View style={styles.section}>
        <AppText style={styles.label}>백업 가져오기</AppText>
        <AppText variant="caption" style={styles.description}>사이에서 만든 ZIP 파일을 선택해요. 파일을 검사한 뒤 복원 여부를 결정할 수 있어요.</AppText>
        <Pressable accessibilityRole="button" accessibilityState={{ disabled: busy || !!prepared }} disabled={busy || !!prepared}
          onPress={() => void importBackup()} style={[styles.secondary, (busy || !!prepared) && styles.disabled]}>
          <AppText style={styles.secondaryText}>백업 파일 선택하기</AppText>
        </Pressable>
      </View>
      {driveBackupAvailable && <View style={styles.section}>
        <AppText style={styles.label}>Google Drive</AppText>
        {driveEmail ? <AppText variant="caption" style={styles.description}>{driveEmail}</AppText>
          : <AppText variant="caption" style={styles.description}>Google 계정을 연결하면 내 Drive에 백업을 저장하거나 가져올 수 있어요.</AppText>}
        {driveEmail && <>
          <Pressable accessibilityRole="button" disabled={busy || !!prepared} onPress={() => void saveToDrive()}
            style={[styles.primary, (busy || !!prepared) && styles.disabled]}>
            <AppText style={styles.primaryText}>Drive에 백업</AppText>
          </Pressable>
          <Pressable accessibilityRole="button" disabled={busy || !!prepared} onPress={() => void openDriveBackups()}
            style={[styles.secondary, (busy || !!prepared) && styles.disabled]}>
            <AppText style={styles.secondaryText}>Drive에서 복원</AppText>
          </Pressable>
        </>}
        <Pressable accessibilityRole="button" disabled={busy || !!prepared} onPress={() => void changeDriveConnection()}
          style={[styles.secondary, (busy || !!prepared) && styles.disabled]}>
          <AppText style={styles.secondaryText}>{driveEmail ? 'Drive 연결 해제' : 'Google 계정 연결'}</AppText>
        </Pressable>
        {driveBackups?.length === 0 && <AppText variant="caption" style={styles.description}>이 계정에 사이에서 저장한 백업이 없어요.</AppText>}
        {driveBackups?.map((backup) => <Pressable key={backup.id} accessibilityRole="button" disabled={busy || !!prepared}
          onPress={() => void selectDriveBackup(backup)} style={[styles.secondary, (busy || !!prepared) && styles.disabled]}>
          <AppText style={styles.secondaryText}>{backup.name}</AppText>
          <AppText variant="caption">{new Date(backup.createdTime).toLocaleString('ko-KR')}</AppText>
        </Pressable>)}
      </View>}
      {prepared && <View style={styles.preview}>
        <AppText style={styles.label}>복원할 기록을 확인해주세요</AppText>
        <AppText style={styles.description}>백업 시각 · {new Date(prepared.manifest.exportedAt).toLocaleString('ko-KR')}{ '\n' }
          기록 {prepared.manifest.records.length}개 · 사진 {prepared.manifest.files.length}장</AppText>
        <AppText style={styles.warning}>현재 기록 {prepared.currentRecordCount}개를 백업 내용으로 전부 교체해요. 합쳐지지 않으며, 백업 이후의 기록은 사라져요. 현재 글꼴은 유지해요.</AppText>
        <Pressable accessibilityRole="button" disabled={busy} accessibilityState={{ disabled: busy }}
          onPress={confirmRestore} style={[styles.primary, busy && styles.disabled]}>
          <AppText style={styles.primaryText}>이 백업으로 복원하기</AppText>
        </Pressable>
        <Pressable accessibilityRole="button" disabled={busy} accessibilityState={{ disabled: busy }} onPress={clearPrepared} style={styles.cancel}>
          <AppText style={styles.secondaryText}>가져오기 취소</AppText>
        </Pressable>
      </View>}
      <AppText variant="caption" style={styles.footer}>{driveBackupAvailable ? 'Drive에 백업하면 현재 기록과 사진을 연결한 Google 계정에 저장해요. ' : ''}파일에는 개인 글·사진·장소와 사진에 남은 메타데이터가 포함될 수 있어요. 암호화되지 않은 파일이므로 안전한 곳에 보관해주세요.</AppText>
      <AppText variant="caption" style={styles.footer}>백업 한도: 기록 10,000개 · 사진 20,000장 · 사진당 100MB · 전체 ZIP 2GB. 복원할 때는 백업 크기의 약 2배에 해당하는 여유 공간이 필요해요.</AppText>
    </ScrollView>
    {(busy || !!error || !!message) && <View style={styles.status}>
      {busy && <View style={styles.progress}>
        <ActivityIndicator color={theme.colors.olive} accessibilityLabel="백업 처리 중" />
        <AppText variant="caption" accessibilityLiveRegion="polite">{progress || '파일 선택을 기다리고 있어요.'}</AppText>
      </View>}
      {!!error && <AppText accessibilityRole="alert" style={styles.warning}>{error}</AppText>}
      {!!message && <AppText accessibilityLiveRegion="polite" style={styles.description}>{message}</AppText>}
    </View>}
  </SafeAreaView>;
}

const createStyles = (theme: AppTheme) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.paper },
  content: { width: '100%', maxWidth: 600, alignSelf: 'center', paddingHorizontal: theme.spacing.lg, paddingBottom: theme.spacing.xl, paddingTop: 12 },
  heading: { fontSize: 25, marginBottom: theme.spacing.md },
  description: { color: theme.colors.muted, lineHeight: 24, marginBottom: theme.spacing.md },
  notice: { backgroundColor: theme.colors.selection, borderRadius: theme.radius.button, padding: theme.spacing.md, marginBottom: theme.spacing.lg },
  noticeText: { color: theme.colors.olive, lineHeight: 24 },
  lastBackup: { borderWidth: 1, borderColor: theme.colors.border, borderRadius: theme.radius.button, padding: theme.spacing.md, marginBottom: theme.spacing.md, gap: theme.spacing.xs },
  statusTitle: { fontSize: 15, color: theme.colors.ink },
  statusDetail: { color: theme.colors.muted },
  section: { borderBottomWidth: 1, borderColor: theme.colors.border, paddingVertical: theme.spacing.md, gap: theme.spacing.sm },
  label: { fontSize: 17, color: theme.colors.ink, marginBottom: theme.spacing.sm },
  primary: { backgroundColor: theme.colors.olive, borderRadius: theme.radius.button, minHeight: 48, padding: 14, alignItems: 'center' },
  primaryText: { color: theme.colors.onOlive },
  secondary: { borderWidth: 1, borderColor: theme.colors.actionBorder, borderRadius: theme.radius.button, minHeight: 48, padding: 14, alignItems: 'center' },
  secondaryText: { color: theme.colors.olive },
  disabled: { opacity: 0.45 },
  preview: { padding: theme.spacing.md, marginVertical: theme.spacing.md, borderWidth: 1, borderColor: theme.colors.olive, borderRadius: theme.radius.button },
  warning: { color: theme.colors.error, lineHeight: 24, marginBottom: theme.spacing.md },
  cancel: { minHeight: 48, alignItems: 'center', justifyContent: 'center', marginTop: theme.spacing.sm },
  status: { alignSelf: 'center', width: '100%', maxWidth: 600, paddingHorizontal: theme.spacing.lg, paddingVertical: theme.spacing.sm, borderTopWidth: 1, borderColor: theme.colors.border, backgroundColor: theme.colors.paper },
  progress: { alignItems: 'center', gap: theme.spacing.sm, marginVertical: theme.spacing.sm },
  footer: { color: theme.colors.muted, lineHeight: 22, marginTop: theme.spacing.md },
});
