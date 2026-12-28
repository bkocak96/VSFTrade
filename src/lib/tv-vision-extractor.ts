export interface TvChartZone {
  kind: "supply" | "demand" | "fvg" | "violet";
  hi: number;
  lo: number;
  startDate?: string;
  xStartFrac?: number;
  label?: string;
}

export interface TvChartLine {
  price: number;
  kind: "res" | "sup" | "blue" | "macro";
  startDate?: string;
  label?: string;
}

export interface TvChartTrendline {
  t1: string;
  p1: number;
  t2: string;
  p2: number;
  dashed?: boolean;
  color?: string;
}

export interface TvChartSpec {
  startDate?: string;
  scale?: "log" | "linear";
  yMin?: number;
  yMax?: number;
  quoteUnit?: string;
  zones: TvChartZone[];
  lines: TvChartLine[];
  trendlines?: TvChartTrendline[];
  extractedFromUrl?: string;
  extractedAt?: string;
  modelUsed?: string;
}
