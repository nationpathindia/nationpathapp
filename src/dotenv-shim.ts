// Shim for dotenv — not needed in Cloudflare Workers (env vars set via wrangler.toml [vars])
export const config = () => ({ parsed: {} });
export default { config };
