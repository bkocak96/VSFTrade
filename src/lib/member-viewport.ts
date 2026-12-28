import type { Viewport } from "next";

/** US-176: üye sayfalarında safe-area ve klavye açıkken içeriğin küçülmesi. */
export const memberViewport: Viewport = {
  themeColor: "#0C0F16",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
};
