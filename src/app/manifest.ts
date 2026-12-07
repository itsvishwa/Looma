import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Looma",
    short_name: "Looma",
    description: "Calm, private money tracking.",
    start_url: "/",
    display: "standalone",
    background_color: "#f6f5f1",
    theme_color: "#f6f5f1",
    icons: [
      { src: "/brand/looma-weave-icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/brand/looma-weave-icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/brand/looma-weave-maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/brand/looma-weave-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [{ name: "Add a transaction", short_name: "Add", url: "/add" }],
  };
}
