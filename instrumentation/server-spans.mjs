import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";
import { DatabaseSync, StatementSync } from "node:sqlite";

const storage = new AsyncLocalStorage();

export function withRequestSpans(marker, location, invoke) {
  if (!/^[0-9a-f-]{36}:[0-9a-f-]{36}$/.test(marker ?? "")) return invoke();
  const events = [];
  const changes = [];
  const branches = new Map();
  return storage.run(
    { events, changes, branches, parent: null, clock: { sequence: 0 } },
    async () => {
      const response = await observeAsync(location, invoke);
      try {
        const evidence = JSON.stringify({ marker, events });
        if (evidence.length <= 4096) response.headers.set("x-sourcepath-spans", evidence);
        if (changes.length) {
          const batch = JSON.stringify({ marker, changes });
          if (batch.length <= 2048) response.headers.set("x-sourcepath-changes", batch);
        }
        if (branches.size) {
          const batch = JSON.stringify({ marker, branches: [...branches.values()] });
          if (batch.length <= 2048) response.headers.set("x-sourcepath-branches", batch);
        }
      } catch {
        // Some responses have immutable headers.
      }
      return response;
    },
  );
}

export function observeBranch(location, value) {
  const scope = storage.getStore();
  if (!scope?.parent) return value;
  const site = `${location.path}:${location.line}:${location.column}`;
  const key = `${scope.parent}:${site}`;
  let entry = scope.branches.get(key);
  if (!entry && scope.branches.size < 8) {
    entry = { ...location, site, span: scope.parent, taken: [] };
    scope.branches.set(key, entry);
  }
  const side = value ? "yes" : "no";
  if (entry && !entry.taken.includes(side)) entry.taken.push(side);
  return value;
}

export function observeWrite(location, database, invoke) {
  const scope = storage.getStore();
  if (
    !scope?.parent ||
    scope.changes.length >= 5 ||
    !(database instanceof DatabaseSync) ||
    Object.getPrototypeOf(database) !== DatabaseSync.prototype ||
    Object.hasOwn(database, "prepare")
  )
    return invoke(database, (statement) => statement);
  const event = { ...location, id: randomUUID(), span: scope.parent, outcome: "attempted" };
  scope.changes.push(event);
  let nativeStatement = false;
  const statement = (prepared) => {
    nativeStatement =
      prepared instanceof StatementSync &&
      Object.getPrototypeOf(prepared) === StatementSync.prototype &&
      !Object.hasOwn(prepared, "run");
    return prepared;
  };
  const autocommit = () => {
    try {
      return database.isTransaction === false;
    } catch {
      return false;
    }
  };
  try {
    // Inside an explicit transaction, a successful statement may later be rolled back.
    const before = autocommit();
    const result = invoke(database, statement);
    if (!nativeStatement || !before || !autocommit()) {
      event.outcome = "unknown";
    } else if (result.changes === 0 || result.changes === 0n) {
      event.outcome = "no-change";
    } else if (result.changes > 0) {
      event.outcome = "confirmed";
    } else {
      event.outcome = "unknown";
    }
    return result;
  } catch (error) {
    event.outcome = "failed";
    throw error;
  }
}

function enter(location) {
  const scope = storage.getStore();
  if (!scope || scope.events.length >= 16) return null;
  const id = randomUUID();
  const event = { ...location, id, parent: scope.parent, entered: ++scope.clock.sequence };
  scope.events.push(event);
  return { event, scope: { ...scope, parent: id } };
}

function finish(span, outcome) {
  span.event.outcome = outcome;
  span.event.exited = ++span.scope.clock.sequence;
}

export function observeSync(location, invoke) {
  const span = enter(location);
  if (!span) return invoke();
  try {
    const result = storage.run(span.scope, invoke);
    finish(span, "returned");
    return result;
  } catch (error) {
    finish(span, "error");
    throw error;
  }
}

export async function observeAsync(location, invoke) {
  const span = enter(location);
  if (!span) return invoke();
  try {
    const result = await storage.run(span.scope, invoke);
    finish(span, "returned");
    return result;
  } catch (error) {
    finish(span, "error");
    throw error;
  }
}
