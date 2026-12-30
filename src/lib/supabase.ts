import 'react-native-url-polyfill/auto';
import {createClient} from '@supabase/supabase-js';
import {readAuthSession, writeAuthSession} from '../native/arena';

const SUPABASE_URL = 'https://vldekswybolnvesdsuav.supabase.co';
const SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZsZGVrc3d5Ym9sbnZlc2RzdWF2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTg1MzE2NDUsImV4cCI6MjExNDEwNzY0NX0.UfEZKF1oiBG4nFu-p6NiQHfeVupalOuhd-ZkZujIF5g';

// The auth session is a single JSON file. Supabase refreshes tokens and writes
// more than one key at the same time, so writes must run one after another.
let storageQueue: Promise<unknown> = Promise.resolve();
function withStorageLock<T>(task: () => Promise<T>): Promise<T> {
  const run = storageQueue.then(task, task);
  storageQueue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

const storage = {
  getItem: async (key: string) => {
    try {
      const raw = await readAuthSession();
      if (!raw) return null;
      const parsed = JSON.parse(raw) as Record<string, string>;
      return parsed[key] ?? null;
    } catch {
      return null;
    }
  },
  setItem: (key: string, value: string) =>
    withStorageLock(async () => {
      try {
        const raw = await readAuthSession();
        const parsed = raw ? (JSON.parse(raw) as Record<string, string>) : {};
        parsed[key] = value;
        await writeAuthSession(JSON.stringify(parsed));
      } catch {
        // ignore
      }
    }),
  removeItem: (key: string) =>
    withStorageLock(async () => {
      try {
        const raw = await readAuthSession();
        if (!raw) return;
        const parsed = JSON.parse(raw) as Record<string, string>;
        delete parsed[key];
        await writeAuthSession(JSON.stringify(parsed));
      } catch {
        // ignore
      }
    }),
};

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    storage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});
