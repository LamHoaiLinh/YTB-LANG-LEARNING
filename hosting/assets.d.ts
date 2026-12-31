declare module "virtual:ytb-assets" {
  export const assets: Record<string, { type: string; body: string; base64?: boolean }>;
}
