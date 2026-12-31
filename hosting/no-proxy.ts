export class ProxyAgent {
  constructor() {
    throw new Error("Proxy unsupported on this host");
  }
}
export const fetch = globalThis.fetch;
