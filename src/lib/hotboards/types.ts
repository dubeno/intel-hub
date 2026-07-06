export interface HotBoardItem {
  title: string;
  url: string;
  tag?: string;
}

export interface HotBoard {
  id: string;
  name: string;
  subtitle: string;
  items: HotBoardItem[];
  fetchedAt: string;
  error?: string;
}

export type HotBoardId = string;
