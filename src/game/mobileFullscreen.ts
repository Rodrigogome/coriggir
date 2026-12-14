import { useCallback, useEffect, useState } from 'react';

type FullscreenDocument = Document & {
  webkitFullscreenEnabled?: boolean;
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
};

type FullscreenElement = HTMLElement & {
  webkitRequestFullscreen?: () => Promise<void> | void;
};

type OrientationLockCapable = ScreenOrientation & {
  lock?: (orientation: 'landscape' | 'portrait' | 'any') => Promise<void>;
  unlock?: () => void;
};

export function isFullscreenSupported(): boolean {
  if (typeof document === 'undefined') return false;
  const doc = document as FullscreenDocument;
  const root = document.documentElement as FullscreenElement | null;
  return Boolean(
    doc.fullscreenEnabled ||
      doc.webkitFullscreenEnabled ||
      root?.requestFullscreen ||
      root?.webkitRequestFullscreen,
  );
}

export function isDocumentFullscreen(): boolean {
  if (typeof document === 'undefined') return false;
  const doc = document as FullscreenDocument;
  return Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);
}

export async function tryLockLandscapeOrientation(): Promise<void> {
  if (typeof screen === 'undefined' || !screen.orientation) return;
  const orientation = screen.orientation as OrientationLockCapable;
  if (typeof orientation.lock !== 'function') return;
  try {
    await orientation.lock('landscape');
  } catch {
    // Some browsers only allow orientation lock inside fullscreen or ignore it silently
  }
}

export async function enterMobileFullscreenAndLandscape(): Promise<boolean> {
  if (typeof document === 'undefined') return false;
  const root = document.documentElement as FullscreenElement;
  try {
    if (!isDocumentFullscreen()) {
      if (typeof root.requestFullscreen === 'function') {
        await root.requestFullscreen({ navigationUI: 'hide' }).catch(() => root.requestFullscreen());
      } else if (typeof root.webkitRequestFullscreen === 'function') {
        await root.webkitRequestFullscreen();
      }
    }
  } catch {
    // Graceful fallback if fullscreen is blocked by iframe/browser policy
  }
  await tryLockLandscapeOrientation();
  return isDocumentFullscreen();
}

export async function exitMobileFullscreen(): Promise<void> {
  if (typeof document === 'undefined') return;
  const doc = document as FullscreenDocument;
  try {
    if (isDocumentFullscreen()) {
      if (typeof doc.exitFullscreen === 'function') {
        await doc.exitFullscreen();
      } else if (typeof doc.webkitExitFullscreen === 'function') {
        await doc.webkitExitFullscreen();
      }
    }
  } catch {
    // Ignore exit errors
  }
  try {
    const orientation = screen.orientation as OrientationLockCapable | undefined;
    orientation?.unlock?.();
  } catch {
    // Ignore
  }
}

export async function toggleMobileFullscreen(): Promise<boolean> {
  if (isDocumentFullscreen()) {
    await exitMobileFullscreen();
    return false;
  }
  return enterMobileFullscreenAndLandscape();
}

export function isPortraitViewport(width: number, height: number): boolean {
  return height > width + 24;
}

export function useMobileDisplayState(isTouchLayout: boolean) {
  const [isFullscreen, setIsFullscreen] = useState<boolean>(isDocumentFullscreen);
  const [isPortrait, setIsPortrait] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return isTouchLayout && isPortraitViewport(window.innerWidth, window.innerHeight);
  });

  useEffect(() => {
    const sync = () => {
      setIsFullscreen(isDocumentFullscreen());
      setIsPortrait(
        isTouchLayout && isPortraitViewport(window.innerWidth, window.innerHeight),
      );
    };
    sync();
    window.addEventListener('resize', sync);
    window.addEventListener('orientationchange', sync);
    document.addEventListener('fullscreenchange', sync);
    document.addEventListener('webkitfullscreenchange', sync);
    return () => {
      window.removeEventListener('resize', sync);
      window.removeEventListener('orientationchange', sync);
      document.removeEventListener('fullscreenchange', sync);
      document.removeEventListener('webkitfullscreenchange', sync);
    };
  }, [isTouchLayout]);

  const toggleFullscreen = useCallback(async () => {
    const next = await toggleMobileFullscreen();
    setIsFullscreen(next);
    return next;
  }, []);

  const enterLandscapeFullscreen = useCallback(async () => {
    const next = await enterMobileFullscreenAndLandscape();
    setIsFullscreen(next);
    return next;
  }, []);

  return {
    isFullscreen,
    isPortrait,
    fullscreenSupported: isFullscreenSupported(),
    toggleFullscreen,
    enterLandscapeFullscreen,
  };
}
