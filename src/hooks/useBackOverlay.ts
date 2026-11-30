import { useEffect, useRef } from 'react';

export const OVERLAY_STATE_KEY = '__examflowOverlay';

interface OverlayEntry {
  id: symbol;
  onClose: () => void;
  canClose: () => boolean;
}

const overlayStack: OverlayEntry[] = [];
let listenerAttached = false;
let cleanupScheduled = false;

export function isOverlayHistoryState(
  state: unknown = typeof window !== 'undefined' ? window.history.state : null
): boolean {
  return Boolean(
    state &&
      typeof state === 'object' &&
      (state as Record<string, unknown>)[OVERLAY_STATE_KEY] === true
  );
}

export function buildNonOverlayState(
  state: unknown = typeof window !== 'undefined' ? window.history.state : null
): Record<string, unknown> {
  if (!state || typeof state !== 'object') return {};
  const copy = { ...(state as Record<string, unknown>) };
  delete copy[OVERLAY_STATE_KEY];
  return copy;
}

function pushOverlaySentinel() {
  if (typeof window === 'undefined') return;
  if (isOverlayHistoryState(window.history.state)) return;
  const base = buildNonOverlayState(window.history.state);
  window.history.pushState(
    { ...base, [OVERLAY_STATE_KEY]: true },
    '',
    window.location.href
  );
}

function schedulePostCloseSync() {
  if (cleanupScheduled || typeof window === 'undefined') return;
  cleanupScheduled = true;
  queueMicrotask(() => {
    cleanupScheduled = false;
    if (overlayStack.length === 0 && isOverlayHistoryState(window.history.state)) {
      window.history.back();
    } else if (overlayStack.length > 0 && !isOverlayHistoryState(window.history.state)) {
      pushOverlaySentinel();
    }
  });
}

function handleGlobalPopState() {
  if (overlayStack.length === 0) return;

  const top = overlayStack[overlayStack.length - 1];
  if (!top.canClose()) {
    pushOverlaySentinel();
    return;
  }

  top.onClose();

  window.setTimeout(() => {
    if (overlayStack.length > 0 && !isOverlayHistoryState(window.history.state)) {
      pushOverlaySentinel();
    }
  }, 0);
}

function ensureGlobalListener() {
  if (listenerAttached || typeof window === 'undefined') return;
  window.addEventListener('popstate', handleGlobalPopState);
  listenerAttached = true;
}

export function useBackOverlay(
  isOpen: boolean,
  onClose: () => void,
  canClose: boolean = true
) {
  const onCloseRef = useRef(onClose);
  const canCloseRef = useRef(canClose);
  onCloseRef.current = onClose;
  canCloseRef.current = canClose;

  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return;

    ensureGlobalListener();

    const entry: OverlayEntry = {
      id: Symbol('back-overlay'),
      onClose: () => onCloseRef.current(),
      canClose: () => canCloseRef.current,
    };

    overlayStack.push(entry);
    pushOverlaySentinel();

    return () => {
      const idx = overlayStack.findIndex((item) => item.id === entry.id);
      if (idx !== -1) {
        overlayStack.splice(idx, 1);
      }
      schedulePostCloseSync();
    };
  }, [isOpen]);
}
