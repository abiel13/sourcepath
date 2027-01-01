import { validateNote } from "../../../server/notes";

export function POST(request: Request) {
  return Response.json({ accepted: validateNote(request.method) }, { status: 201 });
}
