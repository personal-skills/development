export const motionTokens = {
  microMs: 150,
  overlayMs: 260,
  pageMs: 320,
} as const;

export const gradientTokens = {
  surfaceAccent: (primary: string, surface: string) => [primary, surface] as const,
} as const;
