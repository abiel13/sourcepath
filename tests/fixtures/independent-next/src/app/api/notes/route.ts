import { validateNote } from "../../../server/notes";

export async function POST(request: Request) {
  const first = new URL(request.url).searchParams.get("attempt") === "1";
  if (first) await new Promise((resolve) => setTimeout(resolve, 1500));
  return Response.json(
    { accepted: validateNote(request.method) && first },
    { status: first ? 201 : 422 },
  );
}
