import { KnowledgeExcerpt } from "../../domain/Evidence";
import type { KnowledgeSource } from "../../application/ports";
import type { FetchFn } from "../../../shared/infrastructure/OpenAiCompatibleClient";

interface SearchResponse {
  query?: { search?: Array<{ title: string; snippet: string }> };
}
interface ExtractResponse {
  query?: { pages?: Record<string, { title: string; extract?: string }> };
}

const stripHtml = (html: string) =>
  html
    .replace(/<[^>]+>/g, "")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/&#0?39;/g, "'");

/** Адаптер порту KnowledgeSource до MediaWiki API (безкоштовно, без ключа). */
export class WikipediaKnowledgeSource implements KnowledgeSource {
  constructor(
    private readonly fetchFn: FetchFn = (...args) => fetch(...args),
    private readonly maxChars = 1800,
  ) {}

  async lookup(query: string, language: string): Promise<KnowledgeExcerpt | null> {
    const lang = /^[a-z]{2,3}$/.test(language) ? language : "uk";
    const api = `https://${lang}.wikipedia.org/w/api.php`;

    const search = (await (
      await this.fetchFn(
        `${api}?action=query&list=search&srsearch=${encodeURIComponent(query)}&srlimit=2&format=json&origin=*`,
      )
    ).json()) as SearchResponse;
    const hits = search.query?.search ?? [];
    if (hits.length === 0) return null;

    const titles = hits.map((h) => h.title);
    const extracts = (await (
      await this.fetchFn(
        `${api}?action=query&prop=extracts&exintro=1&explaintext=1&redirects=1&titles=${encodeURIComponent(titles.join("|"))}&format=json&origin=*`,
      )
    ).json()) as ExtractResponse;

    const snippets = hits.map((h) => `[${h.title}, уривок] …${stripHtml(h.snippet)}…`);
    const intros = Object.values(extracts.query?.pages ?? {}).map(
      (p) => `[${p.title}] ${(p.extract ?? "").slice(0, 700)}`,
    );
    const first = titles[0]!;
    return new KnowledgeExcerpt(
      first,
      `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(first.replace(/ /g, "_"))}`,
      [...snippets, ...intros].join("\n").slice(0, this.maxChars),
    );
  }
}
