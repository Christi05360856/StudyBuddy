// PATH: src/app/api/health/route.ts
// Tiny "is the server reachable" check used by the connection banner. No login, no database.
export const dynamic = "force-dynamic"

export function GET() {
  return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } })
}
export const HEAD = GET
