import type { MetadataRoute } from "next";

const PRIVATE = ["/api/", "/profile", "/login", "/signup", "/upload", "/admin"];
const PRIVATE_ALL = PRIVATE.flatMap((p) => [p, `/fr${p}`, `/ar${p}`]);

// Search engines and AI answer engines (ChatGPT, Claude, Perplexity, Gemini)
// are welcome on every public page. Named explicitly so no crawler reads the
// file as a doubt. Account, upload and admin pages stay out of the index.
const AI_BOTS = [
  "GPTBot",
  "OAI-SearchBot",
  "ChatGPT-User",
  "ClaudeBot",
  "Claude-SearchBot",
  "Claude-User",
  "PerplexityBot",
  "Perplexity-User",
  "Google-Extended",
  "Applebot-Extended",
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: PRIVATE_ALL },
      { userAgent: AI_BOTS, allow: "/", disallow: PRIVATE_ALL },
    ],
    sitemap: "https://mapma.org/sitemap.xml",
    host: "https://mapma.org",
  };
}
