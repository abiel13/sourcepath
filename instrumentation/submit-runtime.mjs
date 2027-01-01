const key = Symbol.for("sourcepath.submit.v1");
const channel = globalThis[Symbol.for("sourcepath.channel.v1")];

if (typeof window !== "undefined" && window.parent !== window && channel && !globalThis[key]) {
  channel((origin) => {
    if (globalThis[key]) return;
    const submissions = new WeakMap();
    const parents = new WeakMap();
    let active;
    const fetch = window.fetch;
    const send = (payload) => window.parent.postMessage(payload, origin);

    document.addEventListener(
      "submit",
      (event) => {
        // Keyboard activation can dispatch submit after the click task has ended.
        // Correlate the trusted submit itself, including its actual submit button.
        if (
          !event.isTrusted ||
          !(event.submitter instanceof HTMLButtonElement) ||
          event.submitter.type !== "submit" ||
          !event.submitter.form
        )
          return;
        const id = crypto.randomUUID();
        submissions.set(event, id);
        send({
          sourcepath: "click-v1",
          interaction_id: id,
          label: "Submit form",
          tag: "BUTTON",
          route: location.pathname,
        });
      },
      true,
    );

    function span(interaction, parent, location) {
      const id = crypto.randomUUID();
      const report = (stage) =>
        send({
          sourcepath: "span-v1",
          interaction_id: interaction,
          side: "client",
          stage,
          id,
          parent,
          ...location,
        });
      report("enter");
      return { id, report };
    }

    globalThis[key] = (event, handler, location) => {
      const id = submissions.get(event.nativeEvent);
      if (!id) return handler(event);
      send({
        sourcepath: "trace-v2",
        interaction_id: id,
        sequence: 1,
        timestamp: new Date().toISOString(),
        event_type: "handler_entered",
        handler_id: `${location.path}:${location.line}:${location.column}`,
        ...location,
      });
      const previous = active;
      const root = span(id, null, { ...location, name: "Submit handler" });
      active = { id, budget: { requests: 0 }, parent: root.id };
      parents.set(event, { interaction: id, parent: root.id, count: 0, scope: active });
      try {
        const result = handler(event);
        if (result instanceof Promise) {
          result.then(
            () => root.report("returned"),
            () => root.report("error"),
          );
        } else {
          root.report("returned");
        }
        return result;
      } catch (error) {
        root.report("error");
        throw error;
      } finally {
        active = previous;
      }
    };
    globalThis[key].observeAwait = (event, location, invoke) => {
      const context = parents.get(event);
      if (!context || context.count >= 8) return invoke();
      context.count++;
      const child = span(context.interaction, context.parent, location);
      const previous = active;
      active = { ...context.scope, parent: child.id };
      try {
        const result = invoke();
        if (result instanceof Promise) {
          result.then(
            () => child.report("returned"),
            () => child.report("error"),
          );
        } else {
          child.report("returned");
        }
        return result;
      } catch (error) {
        child.report("error");
        throw error;
      } finally {
        active = previous;
      }
    };

    window.fetch = function (input, options) {
      const scope = active;
      const method = options?.method?.toUpperCase();
      if (
        !scope ||
        scope.budget.requests >= 8 ||
        typeof input !== "string" ||
        !method ||
        !["POST", "PUT", "PATCH", "DELETE"].includes(method)
      ) {
        return fetch.apply(this, arguments);
      }
      const url = new URL(input, location.href);
      if (url.origin !== location.origin || !url.pathname.startsWith("/api/")) {
        return fetch.apply(this, arguments);
      }
      scope.budget.requests++;
      const requestId = crypto.randomUUID();
      const marker = `${scope.id}:${requestId}`;
      const headers = new Headers(options.headers);
      headers.set("x-sourcepath-correlation", marker);
      const report = (stage, extra = {}) =>
        send({
          sourcepath: "network-v1",
          interaction_id: scope.id,
          request_id: requestId,
          stage,
          method,
          ...extra,
        });
      report("request");
      return fetch.call(this, input, { ...options, headers }).then(
        (response) => {
          let entry;
          try {
            entry = JSON.parse(response.headers.get("x-sourcepath-route-entry") ?? "null");
          } catch {
            // Invalid or unavailable route evidence.
          }
          if (entry?.marker === marker) {
            report("route", { path: entry.path, line: entry.line, column: entry.column });
          }
          const rawSpans = response.headers.get("x-sourcepath-spans");
          if (rawSpans && rawSpans.length <= 4096) {
            try {
              const batch = JSON.parse(rawSpans);
              if (
                batch?.marker === marker &&
                Array.isArray(batch.events) &&
                batch.events.length <= 16
              ) {
                const ordered = [];
                for (const {
                  id,
                  parent,
                  name,
                  path,
                  line,
                  column,
                  outcome,
                  entered,
                  exited,
                } of batch.events) {
                  const source = {
                    sourcepath: "span-v1",
                    interaction_id: scope.id,
                    side: "server",
                    request_id: requestId,
                    id,
                    parent: parent ?? scope.parent,
                    name,
                    path,
                    line,
                    column,
                  };
                  ordered.push({ ...source, stage: "enter", sequence: entered });
                  if (outcome === "returned" || outcome === "error") {
                    ordered.push({ ...source, stage: outcome, sequence: exited });
                  }
                }
                ordered.sort((a, b) => a.sequence - b.sequence).forEach(send);
              }
            } catch {
              // Invalid span batches do not alter the application response.
            }
          }
          const rawChanges = response.headers.get("x-sourcepath-changes");
          if (rawChanges && rawChanges.length <= 2048) {
            try {
              const batch = JSON.parse(rawChanges);
              if (
                batch?.marker === marker &&
                Array.isArray(batch.changes) &&
                batch.changes.length <= 5
              ) {
                for (const {
                  id,
                  span,
                  operation,
                  entity,
                  outcome,
                  path,
                  line,
                  column,
                } of batch.changes) {
                  send({
                    sourcepath: "change-v1",
                    interaction_id: scope.id,
                    request_id: requestId,
                    id,
                    span,
                    operation,
                    entity,
                    outcome,
                    path,
                    line,
                    column,
                  });
                }
              }
            } catch {
              // Invalid change evidence does not alter the application response.
            }
          }
          const rawBranches = response.headers.get("x-sourcepath-branches");
          if (rawBranches && rawBranches.length <= 2048) {
            try {
              const batch = JSON.parse(rawBranches);
              if (
                batch?.marker === marker &&
                Array.isArray(batch.branches) &&
                batch.branches.length <= 8
              ) {
                for (const branch of batch.branches) {
                  send({
                    sourcepath: "branch-v1",
                    interaction_id: scope.id,
                    request_id: requestId,
                    branch,
                  });
                }
              }
            } catch {
              // Invalid branch evidence is ignored.
            }
          }
          report("response", { status: response.status });
          return response;
        },
        (error) => {
          report("failure");
          throw error;
        },
      );
    };
  });
}
