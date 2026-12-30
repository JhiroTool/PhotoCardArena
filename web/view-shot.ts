export async function captureRef(): Promise<string> {
  throw new Error('PNG export runs in the Android app only.');
}

export default {captureRef};
