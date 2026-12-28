// Shared by the server pages and the client views.
export const VIEWS = [
  { href: "/art-deco/carte", key: "volumes", img: "carte" },
  { href: "/art-deco/plan", key: "plan", img: "plan" },
  { href: "/art-deco/temps", key: "years", img: "temps" },
] as const;
export type ViewKey = (typeof VIEWS)[number]["key"];
