/**
 * The client half of the five-hour idle timeout.
 *
 * The server is the authority: it refuses any request, and any token renewal,
 * once a session has gone five hours without meaningful activity. This exists
 * so the app does not sit there looking signed in until the next request
 * happens to fail — it ends the session locally at the same moment, and says
 * why.
 *
 * Four things make it behave the way a person expects:
 *
 *  - **One timer for the whole app.** Not one per page or per component. A
 *    timer per component is how you end up with a tab that keeps itself alive
 *    because something somewhere forgot to clear an interval.
 *
 *  - **Activity survives a reload.** The last-activity moment is kept in
 *    `localStorage`, so refreshing the page or reopening the app continues
 *    the same countdown instead of starting a fresh five hours. That matters:
 *    a reload is not activity, and treating it as such would let someone
 *    extend a session indefinitely by pressing F5.
 *
 *  - **Tabs agree.** Activity in one tab is activity for the session, so it
 *    is broadcast to the others; signing out in one signs out the rest. A
 *    `BroadcastChannel` carries it, falling back to the `storage` event on
 *    browsers without one.
 *
 *  - **It recomputes on wake.** A background tab has its timers throttled,
 *    and a sleeping laptop stops them altogether, so the countdown is
 *    re-derived from the stored timestamp whenever the tab becomes visible
 *    rather than trusted to have fired on time.
 *
 * What counts as activity here is deliberately narrower than "the user is
 * present": pointer presses, keys, touches and scrolling — things a person
 * does on purpose. Mouse movement alone is not enough, because a nudged desk
 * would otherwise keep a lecture-theatre machine signed in all day.
 */

/**
 * Five hours, matching SESSION_IDLE_TIMEOUT_HOURS on the server.
 *
 * Kept as one constant rather than a number typed into each caller, so the
 * two halves cannot drift apart silently. If the server's window is changed,
 * change it here too: the server still decides, but a client counting to a
 * different number would either sign people out early or keep showing them an
 * app the API has already stopped serving.
 */
export const IDLE_TIMEOUT_MS = 5 * 60 * 60 * 1000;

const STORAGE_KEY = "teq.trainer.lastActivityAt";
const CHANNEL_NAME = "teq.trainer.session";

/** How often the moment is written down. A minute is nothing against five hours. */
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
  /** How long without activity before the session is treated as over. */
  idleMs: number;
  /**
   * Called once, when the window has passed. The other tabs have already been told to sign out by then, and it is
   * never called before `startIdleWatch` has returned (a session found already expired is reported a tick later).
   */
  onIdle: () => void;
  /**
   * Called when another tab of this browser signed out.
   *
   * Kept apart from `onIdle` so the two do not tell the person the same
   * story: one of them means "you were away too long", the other means "you
   * signed out over there". Defaults to `onIdle` when a caller does not care
   * about the difference.
   */
  onRemoteSignOut?: () => void;
}

interface IdleWatch {
  stop: () => void;
  /** Record activity that did not come from a DOM event (a real API call, say). */
  note: () => void;
  /** Tell every other tab to sign out. */
  signOutEverywhere: () => void;
}

const ACTIVITY_EVENTS: Array<keyof WindowEventMap> = [
  "pointerdown",
  "keydown",
  "touchstart",
  "scroll",
  "wheel"
];

/**
 * The watch currently running, so code with no React context can report
 * activity. There is at most one: starting a second stops the first.
 */
let active: IdleWatch | null = null;

/**
 * Report activity that happened outside the DOM - a request the server will
 * itself have counted.
 *
 * This is what keeps the two halves aligned. The server pushes its deadline
 * back for any request that is not on its background list, including ones no
 * finger touched the screen for (a page revalidating on focus, say). Without
 * this the browser would count down through such a request and sign the
 * person out while the API still considered them perfectly active.
 *
 * It is a no-op when nobody is signed in.
 */
export const noteApiActivity = (): void => active?.note();

/**
 * Tell the other tabs of this browser that the session is over.
 *
 * Called on a deliberate sign-out. The server has already cleared the cookies
 * for every tab, so they are all signed out whether this fires or not - this
 * only decides whether the second tab finds out now or on its next request.
 *
 * Safe when nothing is running: a sign-out from the login page, or after the
 * watch has stopped, simply has nobody to tell.
 */
export const broadcastSignOut = (): void => active?.signOutEverywhere();

export const startIdleWatch = ({
  idleMs,
  onIdle,
  onRemoteSignOut
}: IdleWatchOptions): IdleWatch => {
  active?.stop();
  // A session that has just been established counts as activity: the sign-in
  // itself is the most meaningful thing a person can do.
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
    // Gone idle here: tell the other tabs now, before stopListening() closes the channel. (A sign-out that came from
    // another tab is not echoed back.)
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
    // setTimeout is capped at ~24.8 days; the idle window is hours, so this is
    // only ever one hop.
    timer = window.setTimeout(schedule, remaining);
  };

  /** Record activity. `broadcast` is false when the news came from another tab. */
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

  /*
   * Scroll and wheel fire many times a second. Re-arming the timer on each
   * one would clear and set a timeout dozens of times per gesture for a
   * deadline measured in hours, so an event within a second of the last
   * recorded one is simply dropped. One second of granularity against five
   * hours is nothing.
   */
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
    // Another tab may have moved the deadline while this one slept, and this
    // tab's own timer may have been throttled into not firing. Re-read and
    // re-derive rather than trusting either.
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
    // passive: these are read-only observers and must never delay a scroll.
    window.addEventListener(name, onDomActivity, { passive: true })
  );
  document.addEventListener("visibilitychange", onVisibility);
  window.addEventListener("storage", onStorage);
  channel?.addEventListener("message", onChannelMessage as EventListener);

  // The first check runs on the next tick, never inside this call: a session that is already past its window would
  // otherwise call onIdle before the caller has the watch this function returns. stop() cancels it like any timer.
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
