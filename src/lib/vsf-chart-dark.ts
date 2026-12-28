/**
 * US-166: VSF Charts koyu tema — grafik renkleri ve indikatör çizim dönüştürücüsü.
 * İndikatör kodları değişmez; koyu zeminde okunmayan renkler çizim anında çevrilir.
 */
import { VSF_CHART_TOKENS } from "@/lib/vsf-chart-tokens";

export function getVsfChartPalette(isDark: boolean) {
  const t = VSF_CHART_TOKENS;
  return {
    background: isDark ? "#0C0F16" : t.canvas.background,
    axisBorder: isDark ? "#252C3D" : t.canvas.axisBorder,
    axisText: isDark ? "#94A3B8" : t.typography.axisText,
    ink: isDark ? "#E4E9F1" : t.candles.borderUpColor,
    upColor: isDark ? "#E4E9F1" : t.candles.upColor,
    downColor: isDark ? "#0C0F16" : t.candles.downColor,
    crosshairLabel: isDark ? "#252C3D" : t.crosshair.labelBackgroundColor,
    watermarkOpacity: isDark ? 0.05 : t.watermark.opacity,
  };
}

type Rgb = string;

// Indikatörlerdeki koyu nötr / koyu tonlar ve beyaz etiket zeminleri
const SERIES_MAP: Record<Rgb, Rgb> = {
  "12,15,22": "228,233,241",
  "15,23,42": "228,233,241",
  "255,255,255": "26,31,45",
  "6,95,70": "52,211,153",
  "153,27,27": "248,113,113",
  "29,78,216": "96,165,250",
};

export function toDarkColor(color: string, map: Record<Rgb, Rgb> = SERIES_MAP): string {
  const value = color.trim();
  let rgb: number[];
  let alpha = 1;
  const hex = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(value);
  if (hex) {
    rgb = [0, 2, 4].map((i) => parseInt(hex[1].slice(i, i + 2), 16));
    if (hex[2]) alpha = parseInt(hex[2], 16) / 255;
  } else {
    const fn = /^rgba?\(([^)]+)\)$/i.exec(value);
    if (!fn) return color;
    const parts = fn[1].split(",").map(Number);
    rgb = parts.slice(0, 3);
    if (parts.length > 3) alpha = parts[3];
  }
  const next = map[rgb.join(",")];
  return next ? `rgba(${next},${alpha})` : color;
}

export function toDarkContext(
  ctx: CanvasRenderingContext2D
): CanvasRenderingContext2D {
  return new Proxy(ctx, {
    get(target, prop) {
      const value = Reflect.get(target, prop);
      return typeof value === "function" ? value.bind(target) : value;
    },
    set(target, prop, value) {
      const isPaint =
        prop === "fillStyle" || prop === "strokeStyle" || prop === "shadowColor";
      return Reflect.set(
        target,
        prop,
        isPaint && typeof value === "string"
          ? toDarkColor(value)
          : value
      );
    },
  });
}

// Açık tema PNG lejantı: koyu karşılığıyla aynı tonu kullanan noktalar koyu tona döner
const LIGHT_MAP: Record<Rgb, Rgb> = Object.fromEntries(
  Object.entries(SERIES_MAP)
    // slate-900 ve navy aynı tona gider; geri dönüşte navy kullanılır
    .filter(([light]) => light !== "15,23,42")
    .map(([light, dark]) => [dark, light])
);

export function toLightColor(color: string): string {
  return toDarkColor(color, LIGHT_MAP);
}

/** Seri / fiyat çizgisi seçeneklerindeki `color` ve `*Color` alanlarını çevirir. */
export function toDarkOptions<T>(options: T): T {
  if (!options || typeof options !== "object") return options;
  return Object.fromEntries(
    Object.entries(options).map(([key, value]) => [
      key,
      typeof value === "string" && /color$/i.test(key) ? toDarkColor(value) : value,
    ])
  ) as T;
}

type AnyFn = (...args: unknown[]) => unknown;
type Obj = Record<string, unknown>;

const themedPrimitives = new WeakSet<object>();

function themeTarget(target: Obj): Obj {
  const wrapSpace = (name: string) => (draw: AnyFn) =>
    (target[name] as AnyFn).call(target, (scope: Obj) =>
      draw({ ...scope, context: toDarkContext(scope.context as CanvasRenderingContext2D) })
    );
  return {
    useBitmapCoordinateSpace: wrapSpace("useBitmapCoordinateSpace"),
    useMediaCoordinateSpace: wrapSpace("useMediaCoordinateSpace"),
  };
}

function themeRenderer(renderer: Obj | null): Obj | null {
  if (!renderer) return renderer;
  const wrapped: Obj = {};
  for (const name of ["draw", "drawBackground"]) {
    const fn = renderer[name] as AnyFn | undefined;
    if (fn) {
      wrapped[name] = (target: Obj, ...rest: unknown[]) =>
        fn.call(renderer, themeTarget(target), ...rest);
    }
  }
  return wrapped;
}

function themePrimitive(primitive: Obj) {
  const paneViews = primitive?.paneViews as AnyFn | undefined;
  if (!paneViews || themedPrimitives.has(primitive)) return;
  themedPrimitives.add(primitive);
  primitive.paneViews = () =>
    (paneViews.call(primitive) as Obj[]).map((view) => ({
      zOrder: view.zOrder ? () => (view.zOrder as AnyFn).call(view) : undefined,
      renderer: () => themeRenderer((view.renderer as AnyFn).call(view) as Obj | null),
    }));
}

/** İndikatöre verilen seriyi sarar; çizim, fiyat çizgisi ve seçenek renkleri çevrilir. */
export function themeSeries<T extends object>(series: T): T {
  return new Proxy(series, {
    get(target, prop) {
      const value = Reflect.get(target, prop);
      if (typeof value !== "function") return value;
      const fn = (value as AnyFn).bind(target);
      if (prop === "attachPrimitive") {
        return (primitive: Obj) => {
          themePrimitive(primitive);
          return fn(primitive);
        };
      }
      if (prop === "createPriceLine" || prop === "applyOptions") {
        return (options: unknown) => fn(toDarkOptions(options));
      }
      return fn;
    },
  });
}
