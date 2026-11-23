import Constants, { ExecutionEnvironment } from 'expo-constants';
import { File, Paths } from 'expo-file-system';
import { downloadAsync, uploadAsync } from 'expo-file-system/legacy';
import { Platform } from 'react-native';
import { BACKUP_LIMITS } from '@/features/backup/manifest';
import { withExternalFlow } from '@/features/lock/externalFlow';

const driveScope = 'https://www.googleapis.com/auth/drive.file';
const filesUrl = 'https://www.googleapis.com/drive/v3/files';
const backupProperty = 'saiBackup';
const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;

export const driveBackupAvailable = process.env.EXPO_PUBLIC_GOOGLE_DRIVE_ENABLED === 'true'
  && Constants.executionEnvironment !== ExecutionEnvironment.StoreClient
  && (Platform.OS === 'android' || (Platform.OS === 'ios' && !!iosClientId?.endsWith('.apps.googleusercontent.com')));

async function googleSignIn() {
  if (!driveBackupAvailable) throw new Error('이 빌드에는 Google Drive 연결이 설정되지 않았어요.');
  const sdk = await import('@react-native-google-signin/google-signin');
  sdk.GoogleSignin.configure({ scopes: [driveScope], iosClientId });
  return sdk;
}

export async function connectDrive() {
  const { GoogleSignin, isSuccessResponse } = await googleSignIn();
  let response = await GoogleSignin.signInSilently();
  if (response.type !== 'success') {
    if (Platform.OS === 'android') await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    const interactive = await withExternalFlow(() => GoogleSignin.signIn());
    if (!isSuccessResponse(interactive)) return null;
    response = interactive;
  }
  if (!response.data.scopes.includes(driveScope)) {
    const granted = await withExternalFlow(() => GoogleSignin.addScopes({ scopes: [driveScope] }));
    if (!granted || !isSuccessResponse(granted) || !granted.data.scopes.includes(driveScope)) return null;
  }
  const { accessToken } = await GoogleSignin.getTokens();
  return { accessToken, email: response.data.user.email };
}

export async function disconnectDrive() {
  const { GoogleSignin } = await googleSignIn();
  await GoogleSignin.signOut();
}

function authorization(accessToken: string) {
  return { Authorization: `Bearer ${accessToken}` };
}

function requireSuccess(status: number) {
  if (status >= 200 && status < 300) return;
  if (status === 401) throw new Error('Google 인증이 만료됐어요. Drive 연결을 해제한 뒤 다시 로그인해주세요.');
  if (status === 403) throw new Error('Google Drive에 접근할 수 없어요. 접근 권한과 Drive 저장 공간을 확인해주세요.');
  if (status === 404) throw new Error('Google Drive에서 백업을 찾지 못했어요. 목록을 다시 열어주세요.');
  throw new Error('Google Drive 작업을 완료하지 못했어요. 네트워크를 확인하고 다시 시도해주세요.');
}

export async function uploadDriveBackup(file: File, accessToken: string) {
  const headers = authorization(accessToken);
  const start = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable', {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json', 'X-Upload-Content-Type': 'application/zip', 'X-Upload-Content-Length': String(file.size) },
    body: JSON.stringify({ name: file.name, mimeType: 'application/zip', appProperties: { [backupProperty]: '1' } }),
  });
  requireSuccess(start.status);
  const session = start.headers.get('location');
  if (!session?.startsWith('https://www.googleapis.com/upload/drive/v3/files?')) {
    throw new Error('Google Drive 업로드 주소를 확인하지 못했어요.');
  }
  const result = await uploadAsync(session, file.uri, {
    httpMethod: 'PUT', headers: { ...headers, 'Content-Type': 'application/zip' },
  });
  requireSuccess(result.status);
}

export interface DriveBackup {
  id: string;
  name: string;
  createdTime: string;
  size: string;
}

export async function listDriveBackups(accessToken: string) {
  const backups: DriveBackup[] = [];
  let pageToken: string | undefined;
  do {
    const query = new URLSearchParams({
      q: `trashed = false and appProperties has { key='${backupProperty}' and value='1' }`,
      orderBy: 'createdTime desc', fields: 'nextPageToken,files(id,name,createdTime,size)', pageSize: '100',
    });
    if (pageToken) query.set('pageToken', pageToken);
    const response = await fetch(`${filesUrl}?${query}`, { headers: authorization(accessToken) });
    requireSuccess(response.status);
    const page = await response.json() as { files?: DriveBackup[]; nextPageToken?: string };
    backups.push(...(page.files ?? []));
    pageToken = page.nextPageToken;
  } while (pageToken);
  return backups;
}

export function removeCachedDriveFile(file: File) {
  try { if (file.exists) file.delete(); } catch { /* OS 캐시 정리에 맡긴다. */ }
}

export async function downloadDriveBackup(backup: DriveBackup, accessToken: string) {
  const size = Number(backup.size);
  if (!Number.isSafeInteger(size) || size <= 0 || size > BACKUP_LIMITS.totalBytes) {
    throw new Error('지원하는 백업 용량은 최대 2GB예요.');
  }
  if (Paths.availableDiskSpace < size * 3 + 32 * 1024 * 1024) {
    throw new Error('복원할 저장 공간이 부족해요. 공간을 확보한 뒤 다시 시도해주세요.');
  }
  const file = new File(Paths.cache, `drive-backup-${Date.now()}-${Math.random().toString(36).slice(2)}.zip`);
  try {
    const result = await downloadAsync(`${filesUrl}/${encodeURIComponent(backup.id)}?alt=media`, file.uri, {
      headers: authorization(accessToken),
    });
    requireSuccess(result.status);
    if (file.size !== size) throw new Error('백업 다운로드가 완료되지 않았어요. 다시 시도해주세요.');
    return file;
  } catch (error) {
    removeCachedDriveFile(file);
    throw error;
  }
}
