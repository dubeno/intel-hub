import "server-only";

import type { QueryConfig } from "./config";

export interface SourceEntry {
  type: string;
  name?: string;
  premium: boolean;
  url?: string;
  query?: string;
  selectors?: {
    item: string;
    title: string;
    link: string;
    snippet: string;
  };
}

export interface IndustryConfig {
  slug: string;
  name: string;
  enabled: boolean;
  icon: string;
  queries: QueryConfig[];
  sources: SourceEntry[];
}
