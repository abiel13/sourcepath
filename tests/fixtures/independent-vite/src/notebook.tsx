import { useRef, useState, type FormEvent } from "react";

export function Notebook() {
  const [shown, show] = useState(false);
  const [status, setStatus] = useState("");
  const attempts = useRef(0);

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
      <h1>Vite notebook</h1>
      <p>Synthetic fixture for Sourcepath verification</p>
      <button onClick={() => show(true)}>New note</button>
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
