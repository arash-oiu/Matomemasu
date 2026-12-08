import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import type {
  AutoStampDutyConfig,
  BrokerSettings,
  DailyReflection,
  DailyWatchlist,
  Emiten,
  EquityAdjustment,
  ReminderSettings,
  StockUniverseCategory,
  StudyCaseEntry,
  ThesisEntry,
  TradeRecord,
} from '../types';

export const SCOPES = ['https://www.googleapis.com/auth/drive.file'] as const;

export const DRIVE_BACKUP_FILENAME = 'matomemasu-cloud-sync.json';

export const CHART_STORAGE_KEYS = {
  INDICATORS: 'bursalog_chart_indicators_v1',
  SCALE_MODE: 'bursalog_chart_scale_v1',
  DRAWINGS: 'bursalog_chart_drawings_v1',
} as const;

export interface MatomemasuCloudBackupPayload {
  version: 1;
  appName: 'Matomemasu';
  exportedAt: string;
  trades: TradeRecord[];
  reflections: DailyReflection[];
  dailyWatchlists: DailyWatchlist[];
  stockUniverse: StockUniverseCategory[];
  studyCases: StudyCaseEntry[];
  theses?: ThesisEntry[];
  adjustments: EquityAdjustment[];
  autoStampDuty: AutoStampDutyConfig;
  brokerSettings: BrokerSettings;
  reminderSettings: ReminderSettings;
  customEmitens: Emiten[];
  chartIndicators?: unknown;
  chartDrawings?: Record<string, unknown[]>;
  chartScaleMode?: string;
}

export interface DriveBackupFileMeta {
  id: string;
  name: string;
  modifiedTime: string;
  size?: string;
}

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);

// Plain Google Sign-In provider for private app authentication (no Drive scope prompted)
const loginProvider = new GoogleAuthProvider();
loginProvider.setCustomParameters({ prompt: 'select_account' });

// Google Drive OAuth provider (requests least-privilege drive.file scope only when user connects Drive)
const driveProvider = new GoogleAuthProvider();
for (const scope of SCOPES) {
  driveProvider.addScope(scope);
}

// In-memory access token cache ONLY (never persisted to localStorage or sessionStorage)
let isSigningIn = false;
let cachedAccessToken: string | null = null;

export const subscribeAuthUser = (callback: (user: User | null) => void) => {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (!user) {
      cachedAccessToken = null;
    }
    callback(user);
  });
};

export const signInWithGoogleAccount = async (): Promise<User> => {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, loginProvider);
    return result.user;
  } finally {
    isSigningIn = false;
  }
};

export const getCurrentFirebaseIdToken = async (
  forceRefresh = false
): Promise<string | null> => {
  const user = auth.currentUser;
  if (!user) return null;
  return user.getIdToken(forceRefresh);
};

export interface PrivateAccessCheckResult {
  authorized: boolean;
  isOwner: boolean;
  email: string;
  invitedEmails: string[];
}

export async function checkPrivateAccess(user: User): Promise<PrivateAccessCheckResult> {
  const idToken = await user.getIdToken();
  const res = await fetch('/api/access/check', {
    method: 'GET',
    headers: { Authorization: `Bearer ${idToken}` },
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error || 'Gagal memverifikasi akses akun Google.');
  }
  return (await res.json()) as PrivateAccessCheckResult;
}

export async function addInvitedGoogleEmail(email: string): Promise<string[]> {
  const idToken = await getCurrentFirebaseIdToken();
  if (!idToken) throw new Error('Sesi login Google tidak ditemukan.');
  const res = await fetch('/api/access/invites', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ email }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    invitedEmails?: string[];
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || 'Gagal menambahkan email undangan.');
  }
  return data.invitedEmails ?? [];
}

export async function removeInvitedGoogleEmail(email: string): Promise<string[]> {
  const idToken = await getCurrentFirebaseIdToken();
  if (!idToken) throw new Error('Sesi login Google tidak ditemukan.');
  const res = await fetch('/api/access/invites', {
    method: 'DELETE',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ email }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    invitedEmails?: string[];
    error?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || 'Gagal menghapus email undangan.');
  }
  return data.invitedEmails ?? [];
}

export const initGoogleDriveAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: (user: User | null) => void
) => {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        onAuthSuccess?.(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        onAuthFailure?.(user);
      }
    } else {
      cachedAccessToken = null;
      onAuthFailure?.(null);
    }
  });
};

export const signInWithGoogleDrive = async (): Promise<{
  user: User;
  accessToken: string;
}> => {
  try {
    isSigningIn = true;
    if (auth.currentUser?.email) {
      driveProvider.setCustomParameters({ login_hint: auth.currentUser.email });
    }
    const result = await signInWithPopup(auth, driveProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Tidak mendapatkan izin akses Google Drive dari sesi login.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
};

export const getDriveAccessToken = (): string | null => cachedAccessToken;

export const signOutGoogleDrive = async (): Promise<void> => {
  await auth.signOut();
  cachedAccessToken = null;
};

async function driveFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const token = cachedAccessToken;
  if (!token) {
    throw new Error('AUTH_REQUIRED');
  }
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  const res = await fetch(url, { ...init, headers });
  if (res.status === 401) {
    cachedAccessToken = null;
    throw new Error('AUTH_EXPIRED');
  }
  return res;
}

/**
 * Locate the Matomemasu backup file created by this app in the user's Google Drive.
 */
export async function findDriveBackupFile(): Promise<DriveBackupFileMeta | null> {
  const query = encodeURIComponent(
    `name='${DRIVE_BACKUP_FILENAME}' and trashed=false`
  );
  const fields = encodeURIComponent('files(id,name,modifiedTime,size)');
  const url = `https://www.googleapis.com/drive/v3/files?q=${query}&spaces=drive&fields=${fields}&orderBy=modifiedTime%20desc&pageSize=1`;

  const res = await driveFetch(url);
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Gagal memeriksa Google Drive (${res.status}): ${errText || res.statusText}`);
  }
  const data = (await res.json()) as { files?: DriveBackupFileMeta[] };
  return data.files && data.files.length > 0 ? data.files[0] : null;
}

/**
 * Download and parse the Matomemasu backup payload from Google Drive.
 */
export async function downloadDriveBackup(
  fileId: string
): Promise<MatomemasuCloudBackupPayload> {
  const url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`;
  const res = await driveFetch(url);
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Gagal membaca file backup (${res.status}): ${errText || res.statusText}`);
  }
  const parsed = (await res.json()) as Partial<MatomemasuCloudBackupPayload>;
  if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.trades)) {
    throw new Error('Format file cadangan Matomemasu di Google Drive tidak valid.');
  }
  return parsed as MatomemasuCloudBackupPayload;
}

/**
 * Create or overwrite the Matomemasu backup file in Google Drive.
 * Callers MUST obtain explicit user confirmation before invoking this function.
 */
export async function saveDriveBackup(
  payload: MatomemasuCloudBackupPayload,
  existingFileId?: string | null
): Promise<DriveBackupFileMeta> {
  const jsonBody = JSON.stringify(payload, null, 2);

  if (existingFileId) {
    const url = `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(
      existingFileId
    )}?uploadType=media&fields=id,name,modifiedTime,size`;
    const res = await driveFetch(url, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json; charset=UTF-8' },
      body: jsonBody,
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Gagal memperbarui file Drive (${res.status}): ${errText || res.statusText}`);
    }
    return (await res.json()) as DriveBackupFileMeta;
  }

  // Create new file using multipart upload
  const boundary = 'matomemasu_drive_sync_boundary';
  const metadata = JSON.stringify({
    name: DRIVE_BACKUP_FILENAME,
    mimeType: 'application/json',
    description: "Cadangan data jurnal trading, watchlist, Stockverse, dan chart Matomemasu (JCI'S).",
  });
  const multipartBody = [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    metadata,
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    jsonBody,
    `--${boundary}--`,
  ].join('\r\n');

  const url =
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,modifiedTime,size';
  const res = await driveFetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': `multipart/related; boundary=${boundary}`,
    },
    body: multipartBody,
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Gagal membuat file Drive (${res.status}): ${errText || res.statusText}`);
  }
  return (await res.json()) as DriveBackupFileMeta;
}

/**
 * Permanently delete the Matomemasu backup file from Google Drive.
 * Callers MUST obtain explicit user confirmation before invoking this function.
 */
export async function deleteDriveBackup(fileId: string): Promise<void> {
  const url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`;
  const res = await driveFetch(url, { method: 'DELETE' });
  if (!res.ok && res.status !== 204) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Gagal menghapus file Drive (${res.status}): ${errText || res.statusText}`);
  }
}

export function countChartDrawings(drawings?: Record<string, unknown[]>): number {
  if (!drawings || typeof drawings !== 'object') return 0;
  let total = 0;
  for (const list of Object.values(drawings)) {
    if (Array.isArray(list)) total += list.length;
  }
  return total;
}
