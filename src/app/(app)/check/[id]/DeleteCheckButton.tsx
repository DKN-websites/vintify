"use client";
import { useRouter } from "next/navigation";
import { send } from "@/lib/send";

export function DeleteCheckButton({ id }: { id: string }) {
  const router = useRouter();
  return (
    <button className="ml-2 font-medium text-red-600 hover:underline" onClick={async () => {
      if (!confirm("Delete this report and its photos?")) return;
      const res = await send(`/api/check/${id}`, { method: "DELETE" });
      if (!res.ok) return alert(res.error);
      router.push("/check");
      router.refresh();
    }}>Delete</button>
  );
}
