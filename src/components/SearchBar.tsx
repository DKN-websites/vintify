"use client";
import { Search } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

/** Search box for the sidebar and the Search page: finds your items and deals, and searches Vinted, eBay and Depop. */
export function SearchBar({ className = "", autoFocus = false, big = false, placeholder = "Search clothes, e.g. Carhartt jacket" }: { className?: string; autoFocus?: boolean; big?: boolean; placeholder?: string }) {
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  const [q, setQ] = useState("");
  useEffect(() => { if (path === "/search") setQ(params.get("q") ?? ""); }, [path, params]);
  return (
    <form role="search" className={`relative ${className}`} onSubmit={(e) => { e.preventDefault(); if (q.trim()) router.push(`/search?q=${encodeURIComponent(q.trim())}`); }}>
      <Search className={`pointer-events-none absolute left-3 text-zinc-400 ${big ? "top-3.5 h-5 w-5" : "top-3 h-4 w-4"}`} />
      <input
        type="search" value={q} onChange={(e) => setQ(e.target.value)} autoFocus={autoFocus} aria-label="Search clothes"
        placeholder={placeholder}
        className={`input ${big ? "h-12 pl-10 text-base" : "pl-9"}`}
      />
    </form>
  );
}
