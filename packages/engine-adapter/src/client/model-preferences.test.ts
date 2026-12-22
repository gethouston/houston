import { afterEach, expect, it, vi } from "vitest";
import { HoustonClient } from "../client";

afterEach(() => vi.unstubAllGlobals());
for (const controlPlane of [false, true]) {
  it(`reads and writes model picks through scoped preferences (${controlPlane})`, async () => {
    const device = new Map([
      ["houston.pref.default_provider", "anthropic"],
      ["houston.pref.default_model", "claude-fable-5-2"],
    ]);
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => device.get(key) ?? null,
      setItem: (key: string, value: string) => device.set(key, value),
      removeItem: (key: string) => device.delete(key),
    });
    const stored = new Map<string, string>();
    const calls: string[] = [];
    vi.stubGlobal(
      "fetch",
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const headers = new Headers(init?.headers);
        const key = `${headers.get("authorization")}/${headers.get("x-houston-org")}/${input}`;
        calls.push(init?.method ?? "GET");
        if (init?.method === "PUT")
          stored.set(key, JSON.parse(String(init.body)).value);
        return Response.json({ value: stored.get(key) ?? null });
      },
    );
    const client = new HoustonClient({
      baseUrl: "http://host",
      token: "person-a",
      controlPlane,
    });
    client.setActiveOrg("space-a");
    expect(await client.getPreference("default_provider")).toBeNull();
    expect(await client.getPreference("default_model")).toBeNull();
    expect(calls).toEqual(["GET", "GET"]);
    await client.setPreference("default_provider", "anthropic");
    await client.setPreference("default_model", "claude-fable-5-2");
    expect(await client.getPreference("default_model")).toBe(
      "claude-fable-5-2",
    );
    client.setActiveOrg("space-b");
    expect(await client.getPreference("default_model")).toBe(
      controlPlane ? null : "claude-fable-5-2",
    );
    client.setEndpoint({ baseUrl: "http://host", token: "person-b" });
    expect(await client.getPreference("default_model")).toBeNull();
  });
}
