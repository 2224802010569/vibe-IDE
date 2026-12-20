export interface SandboxFrameHandle {
  readonly iframe: HTMLIFrameElement;
  postMessage(message: unknown): void;
  destroy(): void;
}

export function createSandboxFrame(params: {
  readonly owner: string;
  readonly srcDoc: string;
  readonly onMessage: (data: unknown) => void;
}): SandboxFrameHandle {
  const iframe = document.createElement('iframe');
  iframe.className = 'vibe-sandbox-frame';
  iframe.dataset.owner = params.owner;
  // Never grant allow-same-origin to sandboxed extension frames
  iframe.setAttribute('sandbox', 'allow-scripts');
  iframe.srcdoc = params.srcDoc;

  const listener = (event: MessageEvent): void => {
    if (event.source !== iframe.contentWindow) {
      return;
    }
    params.onMessage(event.data);
  };

  window.addEventListener('message', listener);

  return {
    iframe,
    postMessage: (message: unknown) => {
      iframe.contentWindow?.postMessage(message, '*');
    },
    destroy: () => {
      window.removeEventListener('message', listener);
      iframe.remove();
    },
  };
}
