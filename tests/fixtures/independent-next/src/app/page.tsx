"use client";

import { useState, type FormEvent } from "react";

export default function Page() {
  const [shown, show] = useState(false);
  const [status, setStatus] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const response = await fetch("/api/notes", { method: "POST" });
    setStatus(response.ok ? "Note accepted" : "Note rejected");
  }

  return (
    <main style={{ padding: 36, fontFamily: "system-ui" }}>
      <h1>Local notebook</h1>
      <p>Independent Sourcepath verification fixture</p>
      <button data-sourcepath-label="New note" onClick={() => show(true)}>
        New note
      </button>
      {shown && (
        <form onSubmit={submit}>
          <button type="submit">Save note</button>
        </form>
      )}
      <p role="status">{status}</p>
    </main>
  );
}
