import { describe, it, expect } from "vitest";
import { verifySignature, hmacHex } from "@/lib/ingest";

describe("laravel ingest signature", () => {
  const now = 1_800_000_000;
  it("accepts a valid signature", async () => {
    const sig = await hmacHex("s3cret", `${now}.{"a":1}`);
    expect(await verifySignature("s3cret", String(now), sig, '{"a":1}', now)).toBe(true);
  });
  it("rejects a tampered body", async () => {
    const sig = await hmacHex("s3cret", `${now}.{"a":1}`);
    expect(await verifySignature("s3cret", String(now), sig, '{"a":2}', now)).toBe(false);
  });
  it("rejects replays older than 5 minutes", async () => {
    const old = now - 301;
    const sig = await hmacHex("s3cret", `${old}.x`);
    expect(await verifySignature("s3cret", String(old), sig, "x", now)).toBe(false);
  });
});
