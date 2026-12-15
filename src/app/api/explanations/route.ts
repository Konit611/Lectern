import { getDb } from "@/db";
import { publishedExplanations } from "@/lib/explanations/queries";

export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("sentence");
  const headers = { "Cache-Control": "private, no-store" };
  if (!id || !/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id))) {
    return Response.json(null, { status: 400, headers });
  }
  try {
    return Response.json(await publishedExplanations(getDb(), Number(id)), { headers });
  } catch {
    return Response.json(null, { status: 503, headers });
  }
}
