import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { AppError } from "./types.ts";

/** Stops the server from making more paid requests per day than you allowed. Survives restarts. */
export class DailyBudget {
  private day = "";
  private used = 0;

  constructor(private limit: number, private file: string) {
    if (existsSync(file)) {
      try {
        const saved = JSON.parse(readFileSync(file, "utf8"));
        if (typeof saved.day === "string" && Number.isInteger(saved.used)) {
          this.day = saved.day;
          this.used = saved.used;
        }
      } catch {
        // An unreadable file must not remove the limit, so count today as used up.
        this.day = today();
        this.used = limit;
      }
    }
  }

  /** Reserve requests before making them, so a burst cannot go past the limit. */
  spend(count: number): void {
    this.roll();
    if (this.used + count > this.limit) {
      throw new AppError(429, "daily_limit", "Today's limit for live searches has been reached. It resets at midnight.");
    }
    this.used += count;
    writeFileSync(this.file, JSON.stringify({ day: this.day, used: this.used }));
  }

  get left(): number {
    this.roll();
    return Math.max(0, this.limit - this.used);
  }

  private roll(): void {
    if (this.day !== today()) {
      this.day = today();
      this.used = 0;
    }
  }
}

function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
