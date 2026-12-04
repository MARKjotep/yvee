export type PublicArticle = {
  slug: "glasshouse-morning" | "winter-seeds";
  title: string;
  summary: string;
  coverImage?: string;
  index: boolean;
};

const articles: Record<PublicArticle["slug"], PublicArticle> = {
  "glasshouse-morning": {
    slug: "glasshouse-morning",
    title: "A Morning in the Glasshouse",
    summary: "Notes on light, seedlings, and a quiet morning in the glasshouse.",
    coverImage: "/assets/greenhouse.svg",
    index: true,
  },
  "winter-seeds": {
    slug: "winter-seeds",
    title: "Saving Seeds for Winter",
    summary: "A practical guide to drying and storing seeds through winter.",
    // Omitting the cover image demonstrates inheritance from app.head defaults.
    index: false,
  },
};

export function loadPublicArticle(slug: string | undefined): PublicArticle | undefined {
  if (!slug || !Object.hasOwn(articles, slug)) return undefined;
  return articles[slug as PublicArticle["slug"]];
}

export function listPublicArticles(): readonly PublicArticle[] {
  return Object.values(articles);
}
