// 今動いている版の ID。開いたままの画面が古い版のままかどうかを、画面側で比べるのに使う
export const dynamic = "force-dynamic";

export function GET() {
  return Response.json(
    { v: process.env.VERCEL_DEPLOYMENT_ID ?? process.env.VERCEL_GIT_COMMIT_SHA ?? "dev" },
    { headers: { "cache-control": "no-store" } },
  );
}
