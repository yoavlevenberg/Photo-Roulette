import { DurableObject } from "cloudflare:workers";

// Counts one thing per UTC day for the whole site. Stores only the date and a number.
export class DailyLimit extends DurableObject {
  take(limit) {
    const day = new Date().toISOString().slice(0, 10);
    const saved = this.ctx.storage.kv.get("used");
    const count = saved?.day === day ? saved.count : 0;
    if (count >= limit) return false;
    this.ctx.storage.kv.put("used", { day, count: count + 1 });
    return true;
  }
}
