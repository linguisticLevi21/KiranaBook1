import type { MetadataRoute } from "next";

/**
 * Web App Manifest for Dukan Saathi PWA (installable on Android & iOS).
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "दुकान साथी - Dukan Saathi",
    short_name: "दुकान साथी",
    description:
      "किराना और बेकरी की दुकान का आसान हिसाब, स्टॉक और उधार खाता — Dukan Saathi",
    start_url: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#FFFBF5",
    theme_color: "#B45309",
    lang: "hi",
    icons: [
      {
        src: "/icons/icon-192x192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-192x192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: "/icons/icon-512x512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512x512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
