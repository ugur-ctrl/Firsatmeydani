import { Platform } from 'react-native';
import type { ExpoSpeechRecognitionModule as SpeechModule } from 'expo-speech-recognition';

/**
 * Cihazın/tarayıcının ses tanıma hizmetine ince sarmalayıcı. Ses kaydı tutulmaz; yalnız yazıya çevrilen metin
 * döner. ÖNEMLİ: çağıran taraf önce açık onayı almış olmalıdır (useVoice.ts); burada onay denetimi yoktur.
 */
export type SpeechProblem = 'denied' | 'silent' | 'failed';

export interface SpeechCallbacks {
  onInterim: (text: string) => void;
  onFinal: (text: string) => void;
  onProblem: (p: SpeechProblem) => void;
  onEnd: () => void;
}

let cached: typeof SpeechModule | null | undefined;

/** Yerel modül derlemede yoksa (Expo Go, testler) null: mikrofon düğmesi hiç gösterilmez. */
function load(): typeof SpeechModule | null {
  if (cached === undefined) {
    try {
      // Statik import, yerel modül yokken uygulamayı açılışta düşürürdü; bu yüzden koşullu yüklenir.
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const mod = require('expo-speech-recognition') as {
        ExpoSpeechRecognitionModule: typeof SpeechModule;
      };
      cached = mod.ExpoSpeechRecognitionModule;
    } catch {
      cached = null;
    }
  }
  return cached;
}

export function speechAvailable(): boolean {
  try {
    return load()?.isRecognitionAvailable() ?? false;
  } catch {
    return false;
  }
}

/** Sistem iznini ister. Web'de izni tarayıcı dinleme başlarken kendisi sorar. */
export async function requestSystemPermission(): Promise<boolean> {
  if (Platform.OS === 'web') return true;
  return (await load()?.requestPermissionsAsync())?.granted ?? false;
}

export interface SpeechSession {
  /** Dinlemeyi bitirir, söylenenin sonucunu bekler */
  stop: () => void;
  /** Hemen bırakır; bundan sonra hiçbir geri çağrı gelmez */
  abort: () => void;
}

export function listen(cb: SpeechCallbacks): SpeechSession | null {
  const m = load();
  if (!m) return null;
  let done = false;
  const subs = [
    m.addListener('result', (e) => {
      const text = e.results[0]?.transcript.trim() ?? '';
      if (done || !text) return;
      if (!e.isFinal) return cb.onInterim(text);
      finish();
      cb.onFinal(text);
      cb.onEnd();
    }),
    m.addListener('error', (e) => {
      if (done) return;
      finish();
      if (e.error === 'not-allowed') cb.onProblem('denied');
      else if (e.error === 'no-speech' || e.error === 'speech-timeout') cb.onProblem('silent');
      else if (e.error !== 'aborted') cb.onProblem('failed');
      cb.onEnd();
    }),
    m.addListener('nomatch', () => {
      if (done) return;
      finish();
      cb.onProblem('silent');
      cb.onEnd();
    }),
    m.addListener('end', () => {
      if (done) return;
      finish();
      cb.onEnd();
    }),
  ];
  function finish() {
    done = true;
    subs.forEach((s) => s.remove());
  }
  try {
    m.start({ lang: 'tr-TR', interimResults: true, continuous: false, maxAlternatives: 1 });
  } catch {
    finish();
    return null;
  }
  return {
    stop: () => {
      if (!done) m.stop();
    },
    abort: () => {
      if (done) return;
      finish();
      m.abort();
    },
  };
}
