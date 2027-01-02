/* Opt-in, local-only click bridge for transformed client handlers. */
(() => {
  if (typeof window === "undefined" || window.parent === window) return;
  const channelKey = Symbol.for("sourcepath.channel.v1");
  if (!globalThis[channelKey]) {
    const allowed = new Set(["http://127.0.0.1:3100", "http://localhost:3100"]);
    const subscribers = [];
    let connected = "";
    const connect = (origin) => {
      if (connected || !allowed.has(origin)) return;
      connected = origin;
      for (const subscribe of subscribers.splice(0)) subscribe(origin);
    };
    globalThis[channelKey] = (subscribe) => {
      if (connected) subscribe(connected);
      else if (subscribers.length < 4) subscribers.push(subscribe);
    };
    window.addEventListener("message", (event) => {
      if (
        event.source === window.parent &&
        allowed.has(event.origin) &&
        event.data?.sourcepath === "init-v1"
      )
        connect(event.origin);
    });
    let referrer = document.currentScript?.dataset.sourcepathOrigin || "";
    try {
      if (!referrer && document.referrer) referrer = new URL(document.referrer).origin;
    } catch {
      // The authenticated parent handshake can establish the channel.
    }
    if (allowed.has(referrer)) connect(referrer);
    else {
      for (const origin of allowed) window.parent.postMessage({ sourcepath: "hello-v1" }, origin);
    }
  }
  globalThis[channelKey]((origin) => {
    const runtimeKey = Symbol.for("sourcepath.runtime.v1");
    if (globalThis[runtimeKey]) return;

    const interactions = new Map();
    let activeInteraction = null;
    const sourcePattern = /^src\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+\.[jt]sx$/;

    globalThis[runtimeKey] = Object.freeze({
      emitHandler({ handler_id, path, line, column }) {
        const current = interactions.get(activeInteraction);
        if (
          !current ||
          current.events >= 12 ||
          typeof handler_id !== "string" ||
          handler_id.length > 256 ||
          typeof path !== "string" ||
          !sourcePattern.test(path) ||
          !Number.isSafeInteger(line) ||
          line < 1 ||
          line > 100000 ||
          !Number.isSafeInteger(column) ||
          column < 1 ||
          column > 10000
        )
          return;
        current.events += 1;
        window.parent.postMessage(
          {
            sourcepath: "trace-v2",
            interaction_id: activeInteraction,
            sequence: current.events,
            timestamp: new Date().toISOString(),
            event_type: "handler_entered",
            handler_id,
            path,
            line,
            column,
          },
          origin,
        );
      },
    });

    document.addEventListener(
      "click",
      (event) => {
        const element = event.target instanceof Element ? event.target.closest("button, a") : null;
        if (
          !event.isTrusted ||
          !element ||
          element.closest("[contenteditable], form") ||
          element.querySelector("input, textarea, select, [contenteditable]")
        )
          return;
        const customLabel = element.getAttribute("data-sourcepath-label")?.trim();
        const label =
          customLabel && customLabel.length <= 100 && !/[\r\n]/.test(customLabel)
            ? customLabel
            : element.tagName === "BUTTON"
              ? "Click button"
              : "Click link";
        const route = location.pathname;
        if (!/^\/(?:[a-zA-Z][a-zA-Z-]*\/?)*$/.test(route) || route.length > 256) return;

        const interactionId = crypto.randomUUID();
        activeInteraction = interactionId;
        interactions.set(interactionId, { events: 0 });
        if (interactions.size > 12) interactions.delete(interactions.keys().next().value);
        window.parent.postMessage(
          {
            sourcepath: "click-v1",
            interaction_id: interactionId,
            label,
            tag: element.tagName,
            route,
          },
          origin,
        );
        window.setTimeout(() => {
          if (activeInteraction === interactionId) activeInteraction = null;
        }, 0);
      },
      { capture: true },
    );
  });
})();
