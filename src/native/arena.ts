import {NativeModules, Platform, PermissionsAndroid} from 'react-native';
import type {RawAnalysis} from '../types';

export type CameraPermission = 'granted' | 'denied' | 'blocked';

type ArenaNativeModule = {
  analyzeImage(path: string): Promise<RawAnalysis>;
  pickImage(): Promise<string | null>;
  importToCollection(path: string, id: string): Promise<string>;
  readStore(): Promise<string | null>;
  writeStore(json: string): Promise<boolean>;
  readAuthSession(): Promise<string | null>;
  writeAuthSession(json: string): Promise<boolean>;
  readCardFileBase64(path: string): Promise<string | null>;
  readExifTime(path: string): Promise<number | null>;
  saveToGallery(path: string, fileName: string): Promise<string>;
  shareFile(path: string, mime: string, title: string): Promise<boolean>;
  deleteFile(path: string): Promise<boolean>;
  hapticTick(): void;
  getDetectorInfo(): Promise<{
    detector: string;
    bundled: boolean;
    offline: boolean;
    details: string;
  }>;
};

type ArenaCameraModule = {
  capturePhoto(): Promise<{path: string; capturedAt: number}>;
  setFacing(facing: 'back' | 'front'): void;
};

const nativeArena = NativeModules.ArenaNative as ArenaNativeModule | undefined;
const nativeCamera = NativeModules.ArenaCamera as ArenaCameraModule | undefined;

export const isNativeRuntime = Boolean(nativeArena);

const mockAnalysis = (path: string): RawAnalysis => {
  const seed = Array.from(path).reduce((sum, ch) => sum + ch.charCodeAt(0), 7);
  const jitter = (base: number, range: number) =>
    base + ((seed * 13) % range);
  return {
    uri: path,
    width: 1024,
    height: 1024,
    capturedAt: Date.now(),
    exifTime: false,
    laplacianVariance: jitter(180, 600),
    meanLuma: jitter(110, 70),
    stdLuma: jitter(40, 35),
    meanSaturation: 0.3 + (seed % 30) / 100,
    colorfulness: jitter(25, 35),
    thirdsBalance: 0.45 + (seed % 40) / 100,
    darkRatio: 0.2 + (seed % 25) / 100,
    brightRatio: 0.12,
    labels: [
      {text: 'Food', confidence: 0.82},
      {text: 'Dish', confidence: 0.71},
      {text: 'Tableware', confidence: 0.58},
    ],
    dominantColors: ['#FF9A3D', '#7A3B1E', '#F2D2A0'],
  };
};

type WebStorage = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
};

const webStorage = (): WebStorage | null =>
  (globalThis as unknown as {localStorage?: WebStorage}).localStorage ?? null;

const webFallback: ArenaNativeModule = {
  analyzeImage: async (path: string) => mockAnalysis(path),
  pickImage: async () => null,
  importToCollection: async (path: string) => path,
  readStore: async () => webStorage()?.getItem('arena-save') ?? null,
  writeStore: async (json: string) => {
    const store = webStorage();
    if (!store) {
      return false;
    }
    store.setItem('arena-save', json);
    return true;
  },
  readAuthSession: async () => webStorage()?.getItem('auth-session') ?? null,
  writeAuthSession: async (json: string) => {
    const store = webStorage();
    if (!store) {
      return false;
    }
    store.setItem('auth-session', json);
    return true;
  },
  saveToGallery: async () => 'web',
  shareFile: async () => true,
  deleteFile: async () => true,
  readCardFileBase64: async () => null,
  readExifTime: async () => null,
  hapticTick: () => {},
  getDetectorInfo: async () => ({
    detector: 'ML Kit Image Labeling (bundled)',
    bundled: true,
    offline: true,
    details: 'Web preview uses a mock detector.',
  }),
};

const arena = nativeArena ?? webFallback;

export const analyzeImage = (path: string): Promise<RawAnalysis> =>
  arena.analyzeImage(path);

export const pickImage = (): Promise<string | null> => arena.pickImage();

export const importToCollection = (path: string, id: string): Promise<string> =>
  arena.importToCollection(path, id);

export const readStore = (): Promise<string | null> => arena.readStore();

export const writeStore = (json: string): Promise<boolean> =>
  arena.writeStore(json);

export const readAuthSession = (): Promise<string | null> =>
  arena.readAuthSession();

export const writeAuthSession = (json: string): Promise<boolean> =>
  arena.writeAuthSession(json);

export const readCardFileBase64 = (path: string): Promise<string | null> =>
  arena.readCardFileBase64(path);

/** Photo taken time from EXIF, or null when the file has no date tag. */
export const readExifTime = (path: string): Promise<number | null> =>
  arena.readExifTime(path);

export const saveToGallery = (path: string, fileName: string): Promise<string> =>
  arena.saveToGallery(path, fileName);

export const shareFile = (
  path: string,
  mime: string,
  title: string,
): Promise<boolean> => arena.shareFile(path, mime, title);

export const deleteFile = (path: string): Promise<boolean> =>
  arena.deleteFile(path);

export const hapticTick = (): void => {
  try {
    arena.hapticTick();
  } catch {
    // Haptics are a nicety, never a blocker.
  }
};

export const getDetectorInfo = () =>
  arena.getDetectorInfo();

export async function requestCameraPermission(): Promise<CameraPermission> {
  if (Platform.OS !== 'android') {
    return 'granted';
  }
  const permission = PermissionsAndroid.PERMISSIONS.CAMERA;
  const already = await PermissionsAndroid.check(permission);
  if (already) {
    return 'granted';
  }
  const result = await PermissionsAndroid.request(permission, {
    title: 'Camera access',
    message:
      'PhotoCard Arena uses your camera to take the photo that becomes your card. Photos stay on this phone.',
    buttonPositive: 'Allow camera',
    buttonNegative: 'Not now',
  });
  if (result === PermissionsAndroid.RESULTS.GRANTED) {
    return 'granted';
  }
  if (result === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN) {
    return 'blocked';
  }
  return 'denied';
}

/**
 * Android 9 and older need WRITE_EXTERNAL_STORAGE to add a PNG to Pictures.
 * Android 10 and newer save through MediaStore, so no permission is asked.
 */
export async function requestLegacyStoragePermission(): Promise<boolean> {
  if (Platform.OS !== 'android' || Platform.Version >= 29) {
    return true;
  }
  const result = await PermissionsAndroid.request(
    PermissionsAndroid.PERMISSIONS.WRITE_EXTERNAL_STORAGE,
    {
      title: 'Save the card',
      message:
        'PhotoCard Arena needs storage access to put the card PNG in your Pictures folder.',
      buttonPositive: 'Allow',
      buttonNegative: 'Cancel',
    },
  );
  return result === PermissionsAndroid.RESULTS.GRANTED;
}

export function capturePhoto(): Promise<{path: string; capturedAt: number}> {
  if (!nativeCamera) {
    return Promise.reject(
      new Error('Camera preview is only available in the Android app.'),
    );
  }
  return nativeCamera.capturePhoto();
}

export function setCameraFacing(facing: 'back' | 'front'): void {
  nativeCamera?.setFacing(facing);
}
