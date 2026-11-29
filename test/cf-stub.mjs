// Stand-in for Cloudflare's DurableObject base class, for tests run in Node.
export class DurableObject {
  constructor(ctx, env) { this.ctx = ctx; this.env = env; }
}
