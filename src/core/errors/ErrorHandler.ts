/**
 * Central error reporting. Anything that goes wrong is logged to the console and shown in a
 * plain overlay so failures are never silent during development.
 */

let overlay: HTMLElement | null = null;

export function installErrorHandling(overlayElement: HTMLElement): void {
  overlay = overlayElement;

  window.addEventListener('error', (event) => {
    reportError(event.error ?? event.message, 'Uncaught error');
  });
  window.addEventListener('unhandledrejection', (event) => {
    reportError(event.reason, 'Unhandled promise rejection');
  });
}

export function reportError(error: unknown, context = 'Error'): void {
  console.error(`[flow] ${context}:`, error);
  if (!overlay) return;

  const detail =
    error instanceof Error ? `${error.message}\n\n${error.stack ?? ''}` : String(error);
  overlay.textContent = `FLOW hit a problem (${context})\n\n${detail}`;
  overlay.style.display = 'block';
}
