export const motionTokens = {
  microMs: 150,
  overlayMs: 260,
  pageMs: 320,
  easeOut: "cubic-bezier(0.22, 1, 0.36, 1)",
} as const;

export const gradientTokens = {
  primaryAccent: (primary: string, accent: string) =>
    `linear-gradient(135deg, ${primary} 0%, ${accent} 100%)`,
  subtleSurface: (surface: string, bg: string) =>
    `linear-gradient(180deg, ${surface} 0%, ${bg} 100%)`,
} as const;
