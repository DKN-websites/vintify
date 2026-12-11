import { extensionKeyInfo, newExtensionKey, revokeExtensionKey } from "@/lib/extension";

export const runtime = "nodejs";
// Behind the normal login (middleware), so only the signed-in owner can create a key.
export async function GET() {
  return Response.json(extensionKeyInfo());
}
export async function POST() {
  return Response.json({ key: newExtensionKey(), ...extensionKeyInfo() });
}
export async function DELETE() {
  revokeExtensionKey();
  return Response.json(extensionKeyInfo());
}
