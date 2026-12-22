import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useVoiceConsent } from '@/state/hooks';
import {
  listen,
  requestSystemPermission,
  speechAvailable,
  type SpeechProblem,
  type SpeechSession,
} from './speech';

export type VoicePhase = 'idle' | 'consent' | 'starting' | 'listening';

/**
 * Sesle giriş. Sıra değişmez: uygulama içi açık onay → sistem izni → dinleme. Onay yokken ne sistem izni
 * istenir ne mikrofon açılır. Ekrandan çıkınca veya uygulama arka plana geçince mikrofon bırakılır.
 */
export function useVoice(cb: { onInterim: (t: string) => void; onFinal: (t: string) => void }) {
  const consent = useVoiceConsent();
  const [available] = useState(speechAvailable);
  const [phase, setPhase] = useState<VoicePhase>('idle');
  const [problem, setProblem] = useState<SpeechProblem | null>(null);
  const session = useRef<SpeechSession | null>(null);
  /** Bekleyen izin yanıtını geçersiz kılar (kullanıcı bu arada ekrandan çıktıysa). */
  const attempt = useRef(0);
  const callbacks = useRef(cb);
  useEffect(() => {
    callbacks.current = cb;
  });

  const cancel = useCallback(() => {
    attempt.current += 1;
    session.current?.abort();
    session.current = null;
    setPhase('idle');
  }, []);

  useFocusEffect(useCallback(() => cancel, [cancel]));
  useEffect(() => {
    // 'inactive' iOS sistem izin penceresinde de gelir; yalnız gerçek arka plan mikrofonu bırakır.
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'background') cancel();
    });
    return () => sub.remove();
  }, [cancel]);

  const begin = async () => {
    const mine = ++attempt.current;
    setProblem(null);
    setPhase('starting');
    const granted = await requestSystemPermission().catch(() => false);
    if (mine !== attempt.current) return;
    if (!granted) {
      setProblem('denied');
      setPhase('idle');
      return;
    }
    session.current = listen({
      onInterim: (t) => callbacks.current.onInterim(t),
      onFinal: (t) => callbacks.current.onFinal(t),
      onProblem: setProblem,
      onEnd: () => {
        session.current = null;
        setPhase('idle');
      },
    });
    if (session.current) setPhase('listening');
    else {
      setProblem('failed');
      setPhase('idle');
    }
  };

  return {
    /** Onay kaydı okunana kadar düğme gösterilmez: onaylı kullanıcıya yeniden sorulmaz. */
    available: available && !consent.loading,
    phase,
    problem,
    press: () => {
      if (phase === 'listening') session.current?.stop();
      else if (phase === 'idle') {
        setProblem(null);
        if (consent.given) void begin();
        else setPhase('consent');
      }
    },
    accept: async () => {
      await consent.give();
      await begin();
    },
    decline: () => setPhase('idle'),
    cancel,
  };
}
