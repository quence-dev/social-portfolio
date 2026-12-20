const youtube = 'https://www.youtube.com';
const tiktok = 'https://www.tiktok.com';

export function pausePlayer(frame: HTMLIFrameElement, platform: string): boolean {
  const player = frame.contentWindow;
  if (!player) return false;
  try {
    const { origin } = new URL(frame.src);
    if (platform === 'youtube' && origin === youtube) {
      player.postMessage(JSON.stringify({ event: 'command', func: 'pauseVideo', args: [] }), youtube);
      return true;
    }
    if (platform === 'tiktok' && origin === tiktok) {
      player.postMessage({ type: 'pause', 'x-tiktok-player': true }, tiktok);
      return true;
    }
  } catch {
    // Discard the frame when the player cannot be reached.
  }
  return false;
}

// A dispatched pause is not an acknowledgement. Drop a hidden player if it
// continues reporting playback or buffering after the switch.
export function watchPlayback(frame: HTMLIFrameElement, discard: () => void) {
  const { origin } = new URL(frame.src);
  if (origin !== youtube && origin !== tiktok) return undefined;
  let timer: number | undefined;
  let playing = false;
  function check() {
    window.clearTimeout(timer);
    if (playing && frame.closest('[hidden]')) {
      timer = window.setTimeout(() => {
        if (frame.closest('[hidden]')) discard();
      }, 500);
    }
  }
  function receive(event: MessageEvent<unknown>) {
    if (event.origin !== origin || event.source !== frame.contentWindow) return;
    try {
      const data = (typeof event.data === 'string' ? JSON.parse(event.data) : event.data) as {
        info?: { playerState?: unknown }; type?: string; value?: unknown;
      } | null;
      const state = origin === youtube ? data?.info?.playerState
        : data?.type === 'onStateChange' && data.value;
      if (typeof state !== 'number') return;
      const active = state === 1 || state === 3;
      if (playing !== active) {
        playing = active;
        check();
      }
    } catch {
      // Ignore unrelated messages from the frame.
    }
  }
  const observer = new MutationObserver(check);
  if (frame.parentElement) observer.observe(frame.parentElement, { attributeFilter: ['hidden'] });
  window.addEventListener('message', receive);
  if (origin === youtube) {
    frame.contentWindow?.postMessage(JSON.stringify({ event: 'listening' }), youtube);
  }
  return () => {
    window.clearTimeout(timer);
    observer.disconnect();
    window.removeEventListener('message', receive);
  };
}
