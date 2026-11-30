'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import type { ResponderStatus } from '@/lib/supabase/types';
import { responderLocationSchema } from '@/lib/validation';

type LocationIssue = 'none' | 'permission' | 'unavailable' | 'timeout' | 'stalled' | 'background';

export type LocationSharingState = {
  active: boolean;
  issue: LocationIssue;
  message: string | null;
  lastSuccessAt: string | null;
};

type WakeLockLike = {
  released: boolean;
  release: () => Promise<void>;
};

type WakeLockNavigator = Navigator & {
  wakeLock: {
    request: (type: 'screen') => Promise<WakeLockLike>;
  };
};

function isWakeLockNavigator(value: object): value is WakeLockNavigator {
  if (!('wakeLock' in value)) return false;
  const manager: unknown = value.wakeLock;
  if (typeof manager !== 'object' || manager === null) return false;
  if (!('request' in manager)) return false;
  return typeof manager.request === 'function';
}

function hasGeolocation() {
  return (
    typeof navigator !== 'undefined' &&
    typeof navigator.geolocation?.getCurrentPosition === 'function' &&
    typeof navigator.geolocation?.watchPosition === 'function' &&
    typeof navigator.geolocation?.clearWatch === 'function'
  );
}

export function useLocationSharing({
  responderId,
  responderStatus,
  enabled = true,
  standalone = false
}: {
  responderId?: string | null;
  responderStatus?: ResponderStatus | null;
  enabled?: boolean;
  standalone?: boolean;
}) {
  const supabase = useMemo(() => createClient(), []);
  const [state, setState] = useState<LocationSharingState>({
    active: false,
    issue: 'none',
    message: null,
    lastSuccessAt: null
  });
  const [restartKey, setRestartKey] = useState(0);

  const watchId = useRef<number | null>(null);
  const wakeLock = useRef<WakeLockLike | null>(null);
  const lastSentAt = useRef(0);
  const lastHistoryAt = useRef(0);
  const lastSuccessAt = useRef(0);
  const autoOfflineDone = useRef(false);
  const activeTrip = useRef(false);
  const disposedRef = useRef(false);
  const cancelledRef = useRef(false);

  const requestWakeLock = useCallback(async () => {
    if (!isWakeLockNavigator(navigator)) return;

    try {
      if (wakeLock.current && !wakeLock.current.released) return;
      const lock = await navigator.wakeLock.request('screen');
      if (disposedRef.current) {
        void lock.release().catch(() => undefined);
        return;
      }
      wakeLock.current = lock;
    } catch {
      return;
    }
  }, []);

  const releaseWakeLock = useCallback(async () => {
    const current = wakeLock.current;
    wakeLock.current = null;
    if (!current || current.released) return;

    try {
      await current.release();
    } catch {
      return;
    }
  }, []);

  const markOffline = useCallback(async () => {
    if (!responderId || autoOfflineDone.current) return;
    autoOfflineDone.current = true;

    let failed = false;
    try {
      const { error } = await supabase
        .from('responders')
        .update({ status: 'offline', updated_at: new Date().toISOString() })
        .eq('id', responderId);
      failed = Boolean(error);
    } catch {
      failed = true;
    }

    if (cancelledRef.current) return;
    setState({
      active: false,
      issue: 'stalled',
      message: failed
        ? 'Location updates stopped. Go offline and check your connection.'
        : 'Location updates stopped. You were marked offline.',
      lastSuccessAt: lastSuccessAt.current
        ? new Date(lastSuccessAt.current).toISOString()
        : null
    });
  }, [responderId, supabase]);

  const retry = useCallback(() => {
    setRestartKey((value) => value + 1);
  }, []);

  const shouldShare = Boolean(
    enabled &&
      !standalone &&
      responderId &&
      (responderStatus === 'available' || responderStatus === 'busy')
  );

  useEffect(() => {
    disposedRef.current = false;
    cancelledRef.current = false;

    if (!shouldShare || !hasGeolocation()) {
      activeTrip.current = false;
      if (watchId.current !== null && hasGeolocation()) {
        navigator.geolocation.clearWatch(watchId.current);
        watchId.current = null;
      }
      disposedRef.current = true;
      void releaseWakeLock();
      setState({
        active: false,
        issue: 'none',
        message: null,
        lastSuccessAt: lastSuccessAt.current
          ? new Date(lastSuccessAt.current).toISOString()
          : null
      });
      return;
    }

    let cancelled = false;
    const startedAt = Date.now();
    autoOfflineDone.current = false;
    activeTrip.current = responderStatus === 'busy';

    setState({
      active: true,
      issue: 'none',
      message: null,
      lastSuccessAt: lastSuccessAt.current
        ? new Date(lastSuccessAt.current).toISOString()
        : null
    });

    void requestWakeLock();

    const sendLocation = async (position: GeolocationPosition, recordHistory: boolean) => {
      if (cancelled) return;

      const parsed = responderLocationSchema.safeParse({
        lat: position.coords.latitude,
        lng: position.coords.longitude,
        accuracy: position.coords.accuracy,
        heading: position.coords.heading,
        speed: position.coords.speed
      });

      if (!parsed.success) return;

      let error: Error | null = null;
      try {
        const result = await supabase.rpc('upsert_responder_location', {
          p_lat: parsed.data.lat,
          p_lng: parsed.data.lng,
          p_heading: parsed.data.heading ?? null,
          p_speed: parsed.data.speed ?? null,
          p_accuracy: parsed.data.accuracy ?? null,
          p_record_history: recordHistory
        });
        if (result.error) error = new Error(result.error.message);
      } catch {
        error = new Error('Location update failed.');
      }

      if (cancelled) return;

      if (error) {
        setState((current) => ({
          ...current,
          issue: 'unavailable',
          message: 'Could not send your location. Check your connection and try again.'
        }));
        return;
      }

      lastSuccessAt.current = Date.now();
      setState({
        active: true,
        issue: 'none',
        message: null,
        lastSuccessAt: new Date(lastSuccessAt.current).toISOString()
      });
    };

    watchId.current = navigator.geolocation.watchPosition(
      (position) => {
        if (cancelled) return;

        const now = Date.now();
        const intervalMs = activeTrip.current ? 5000 : 15000;
        if (now - lastSentAt.current < intervalMs) return;

        const recordHistory = now - lastHistoryAt.current >= 30000;
        lastSentAt.current = now;
        if (recordHistory) lastHistoryAt.current = now;

        void sendLocation(position, recordHistory);
      },
      (error) => {
        if (cancelled) return;

        if (error.code === error.PERMISSION_DENIED) {
          setState((current) => ({
            ...current,
            issue: 'permission',
            message: 'Location access is blocked. Allow location permission to stay discoverable.'
          }));
          return;
        }

        if (error.code === error.TIMEOUT) {
          setState((current) => ({
            ...current,
            issue: 'timeout',
            message: 'GPS took too long. Keep the phone outdoors and try again.'
          }));
          return;
        }

        setState((current) => ({
          ...current,
          issue: 'unavailable',
          message: 'GPS is unavailable. Check location services and try again.'
        }));
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 12000 }
    );

    const watchdog = window.setInterval(() => {
      if (autoOfflineDone.current) return;
      const reference = lastSuccessAt.current || startedAt;
      if (Date.now() - reference >= 60000) void markOffline();
    }, 5000);

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void requestWakeLock();
        setState((current) =>
          current.issue === 'background'
            ? { ...current, issue: 'none', message: null }
            : current
        );
        return;
      }

      setState((current) => ({
        ...current,
        issue: 'background',
        message: 'Location updates may pause while the app is in the background.'
      }));
    };

    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      cancelled = true;
      disposedRef.current = true;
      cancelledRef.current = true;
      if (watchId.current !== null && hasGeolocation()) {
        navigator.geolocation.clearWatch(watchId.current);
        watchId.current = null;
      }
      window.clearInterval(watchdog);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      void releaseWakeLock();
    };
  }, [
    enabled,
    markOffline,
    releaseWakeLock,
    requestWakeLock,
    responderId,
    responderStatus,
    restartKey,
    shouldShare,
    standalone,
    supabase
  ]);

  return { ...state, retry };
}
