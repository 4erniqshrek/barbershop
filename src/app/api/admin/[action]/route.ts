import { admin } from "../../../../server/adminApi";

export const dynamic = "force-dynamic";

async function route(request: Request, { params }: { params: Promise<{ action: string }> }) {
  return admin((await params).action, request);
}

export { route as GET, route as POST };
