export const IDLE_TIMEOUT_MS = 5 * 60 * 60 * 1000;

const STORAGE_KEY = "teq.trainer.lastActivityAt";
const CHANNEL_NAME = "teq.trainer.session";

const PERSIST_THROTTLE_MS = 30_000;

type ChannelMessage =
  | { type: "activity"; at: number }
  | { type: "signout" };

const readStoredActivity = (): number => {
  try {
    const raw = Number(window.localStorage.getItem(STORAGE_KEY));
    return Number.isFinite(raw) && raw > 0 ? raw : 0;
  } catch {
    return 0;
  }
};

const writeStoredActivity = (at: number): void => {
  try {
    window.localStorage.setItem(STORAGE_KEY, String(at));
  } catch {
    /* private mode, quota, or a browser that refuses storage: the timer still runs in memory. */
  }
};

export const clearStoredActivity = (): void => {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* nothing to do */
  }
};

export interface IdleWatchOptions {
  idleMs: number;
  onIdle: () => void;
  onRemoteSignOut?: () => void;
}

interface IdleWatch {
  stop: () => void;
  note: () => void;
  signOutEverywhere: () => void;
}

const ACTIVITY_EVENTS: Array<keyof WindowEventMap> = [
  "pointerdown",
  "keydown",
  "touchstart",
  "scroll",
  "wheel"
];

let active: IdleWatch | null = null;

export const noteApiActivity = (): void => active?.note();

export const broadcastSignOut = (): void => active?.signOutEverywhere();

export const startIdleWatch = ({
  idleMs,
  onIdle,
  onRemoteSignOut
}: IdleWatchOptions): IdleWatch => {
  active?.stop();
  let lastActivity = readStoredActivity() || Date.now();
  if (!readStoredActivity()) writeStoredActivity(lastActivity);

  let lastPersisted = lastActivity;
  let timer: number | undefined;
  let finished = false;

  let channel: BroadcastChannel | null = null;
  try {
    channel = typeof BroadcastChannel === "function" ? new BroadcastChannel(CHANNEL_NAME) : null;
  } catch {
    channel = null;
  }

  const fire = (why: "idle" | "remote") => {
    if (finished) return;
    finished = true;
    if (why === "idle") channel?.postMessage({ type: "signout" } satisfies ChannelMessage);
    stopListening();
    if (why === "remote") (onRemoteSignOut ?? onIdle)();
    else onIdle();
  };

  const schedule = () => {
    if (finished) return;
    window.clearTimeout(timer);
    const remaining = lastActivity + idleMs - Date.now();
    if (remaining <= 0) {
      fire("idle");
      return;
    }
    timer = window.setTimeout(schedule, remaining);
  };

  const mark = (at: number, broadcast: boolean) => {
    if (finished || at <= lastActivity) return;
    lastActivity = at;

    if (at - lastPersisted >= PERSIST_THROTTLE_MS) {
      lastPersisted = at;
      writeStoredActivity(at);
      if (broadcast) channel?.postMessage({ type: "activity", at } satisfies ChannelMessage);
    }
    schedule();
  };

  const DOM_THROTTLE_MS = 1_000;
  let lastHandled = 0;

  const onDomActivity = () => {
    const at = Date.now();
    if (at - lastHandled < DOM_THROTTLE_MS) return;
    lastHandled = at;
    mark(at, true);
  };

  const onVisibility = () => {
    if (document.visibilityState !== "visible") return;
    const stored = readStoredActivity();
    if (stored > lastActivity) lastActivity = stored;
    schedule();
  };

  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY && event.newValue) {
      mark(Number(event.newValue), false);
    }
  };

  const onChannelMessage = (event: MessageEvent<ChannelMessage>) => {
    if (event.data?.type === "activity") mark(event.data.at, false);
    else if (event.data?.type === "signout") fire("remote");
  };

  const stopListening = () => {
    window.clearTimeout(timer);
    ACTIVITY_EVENTS.forEach((name) =>
      window.removeEventListener(name, onDomActivity)
    );
    document.removeEventListener("visibilitychange", onVisibility);
    window.removeEventListener("storage", onStorage);
    if (channel) {
      channel.removeEventListener("message", onChannelMessage as EventListener);
      channel.close();
      channel = null;
    }
  };

  ACTIVITY_EVENTS.forEach((name) =>
    window.addEventListener(name, onDomActivity, { passive: true })
  );
  document.addEventListener("visibilitychange", onVisibility);
  window.addEventListener("storage", onStorage);
  channel?.addEventListener("message", onChannelMessage as EventListener);

  timer = window.setTimeout(schedule, 0);

  const watch: IdleWatch = {
    stop: () => {
      finished = true;
      stopListening();
      if (active === watch) active = null;
    },
    note: () => mark(Date.now(), true),
    signOutEverywhere: () => {
      channel?.postMessage({ type: "signout" } satisfies ChannelMessage);
    }
  };

  active = watch;
  return watch;
};
