import { extensionKeyInfo, newExtensionKey, revokeExtensionKey } from "@/lib/extension";
import { withUser } from "@/lib/auth";

export const runtime = "nodejs";
// Behind the normal login (middleware), so only the signed-in owner can create a key.
export const GET = withUser(async () => {
  return Response.json(extensionKeyInfo());
});
export const POST = withUser(async () => {
  return Response.json({ key: newExtensionKey(), ...extensionKeyInfo() });
});
export const DELETE = withUser(async () => {
  revokeExtensionKey();
  return Response.json(extensionKeyInfo());
});
