/**
 * Web-only stand-in for the native bridge. Used by the docs preview harness so
 * the real screens can render in a browser. The Android app never loads this
 * file: Metro resolves arena.ts first on device.
 */
import type {RawAnalysis} from '../types';

export type CameraPermission = 'granted' | 'denied' | 'blocked';

type WebStorage = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
};

const webStorage = (): WebStorage | null =>
  (globalThis as unknown as {localStorage?: WebStorage}).localStorage ?? null;

export const isNativeRuntime = false;

export async function analyzeImage(path: string): Promise<RawAnalysis> {
  return {
    uri: path,
    width: 1600,
    height: 1200,
    capturedAt: Date.now(),
    exifTime: false,
    laplacianVariance: 520,
    meanLuma: 140,
    stdLuma: 54,
    meanSaturation: 0.44,
    colorfulness: 42,
    thirdsBalance: 0.84,
    darkRatio: 0.08,
    brightRatio: 0.05,
    labels: [{text: 'Food', confidence: 0.82}],
    dominantColors: ['#FF9A3D', '#5B2410', '#F2D2A0'],
  };
}

export async function pickImage(): Promise<string | null> {
  return null;
}

export async function importToCollection(path: string): Promise<string> {
  return path;
}

export async function readStore(): Promise<string | null> {
  return webStorage()?.getItem('arena-save') ?? null;
}

export async function writeStore(json: string): Promise<boolean> {
  const store = webStorage();
  if (!store) {
    return false;
  }
  store.setItem('arena-save', json);
  return true;
}

export async function readAuthSession(): Promise<string | null> {
  return webStorage()?.getItem('auth-session') ?? null;
}

export async function writeAuthSession(json: string): Promise<boolean> {
  const store = webStorage();
  if (!store) {
    return false;
  }
  store.setItem('auth-session', json);
  return true;
}

export async function saveToGallery(): Promise<string> {
  throw new Error('Saving to the gallery works in the Android app only.');
}

export async function shareFile(): Promise<boolean> {
  throw new Error('Sharing works in the Android app only.');
}

export async function deleteFile(): Promise<boolean> {
  return true;
}

export async function readCardFileBase64(
  _path: string,
): Promise<string | null> {
  return null;
}

export async function readExifTime(_path: string): Promise<number | null> {
  return null;
}

export function hapticTick(): void {}

export async function getDetectorInfo() {
  return {
    detector: 'ML Kit Image Labeling (bundled)',
    bundled: true,
    offline: true,
    details: 'Web preview uses a mock detector.',
  };
}

export async function requestCameraPermission(): Promise<CameraPermission> {
  return 'granted';
}

export async function requestLegacyStoragePermission(): Promise<boolean> {
  return true;
}

export async function capturePhoto(): Promise<{path: string; capturedAt: number}> {
  throw new Error('The camera runs in the Android app only.');
}

export function setCameraFacing(): void {}
