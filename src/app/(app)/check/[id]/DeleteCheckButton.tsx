"use client";
import { useRouter } from "next/navigation";

export function DeleteCheckButton({ id }: { id: string }) {
  const router = useRouter();
  return (
    <button className="ml-2 font-medium text-red-600 hover:underline" onClick={async () => {
      if (!confirm("Delete this report and its photos?")) return;
      await fetch(`/api/check/${id}`, { method: "DELETE" });
      router.push("/check");
      router.refresh();
    }}>Delete</button>
  );
}
