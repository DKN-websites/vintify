import type { MetadataRoute } from "next";

/** Lets phones install Vintify as an app, and (on Android) share photos, screenshots and links to it. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Vintify",
    short_name: "Vintify",
    description: "List smarter on Vinted, eBay and Depop. Check listings with the Fakeometer.",
    id: "/",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    background_color: "#0b1115",
    theme_color: "#059669",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Fakeometer", url: "/check", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Add item", url: "/new", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
    // Not in Next's type yet, but Chrome on Android reads it: "Share → Vintify" posts here and sw.js handles it.
    ...({
      share_target: {
        action: "/share-target",
        method: "POST",
        enctype: "multipart/form-data",
        params: { title: "title", text: "text", url: "url", files: [{ name: "photos", accept: ["image/*"] }] },
      },
    } as object),
  };
}
