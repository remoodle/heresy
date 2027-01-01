import { createHash, timingSafeEqual } from "node:crypto";

// Hashing first gives both sides the same length, which `timingSafeEqual` requires.
export function secretsMatch(a: string, b: string) {
  return timingSafeEqual(
    createHash("sha256").update(a).digest(),
    createHash("sha256").update(b).digest(),
  );
}
