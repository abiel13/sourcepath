"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";

export default function Page() {
  const [shown, show] = useState(false);
  const [status, setStatus] = useState("");
  const [hydrated, setHydrated] = useState(false);
  const attempts = useRef(0);
  useEffect(() => setHydrated(true), []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    attempts.current++;
    const response = await fetch(`/api/notes?attempt=${attempts.current}`, {
      method: "POST",
      body: "synthetic-private-note",
    });
    setStatus(response.ok ? "Note accepted" : "Note rejected");
  }

  function reset() {
    setStatus("");
  }

  return (
    <main style={{ padding: 36, fontFamily: "system-ui" }}>
      <h1>Local notebook</h1>
      <p>Synthetic fixture for Sourcepath verification</p>
      <button disabled={!hydrated} data-sourcepath-label="New note" onClick={() => show(true)}>
        New note
      </button>
      <button onClick={reset}>Reset status</button>
      {shown && (
        <form onSubmit={submit}>
          <button type="submit">Save note</button>
        </form>
      )}
      <p role="status">{status}</p>
    </main>
  );
}
