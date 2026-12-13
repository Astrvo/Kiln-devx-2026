// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { bufferBounds, planMessage } from "@/lib/agent";
import { POST } from "./route";

const request = {
  borrowUsdc: "50", receiveChain: "cardano-preprod", termPreference: "30d", riskPreference: "balanced",
};
const proposal = { recommended: "balanced", buffers: { liquid: 0, balanced: 6, cautious: 15 } };
const fetchMock = vi.fn<typeof fetch>();
const plan = (body: unknown = request) => POST(new Request("http://localhost/api/agent/plan", {
  method: "POST", body: JSON.stringify(body),
}));
const completion = (content: string, reason = "stop") => Response.json({
  choices: [{ finish_reason: reason, message: { content } }],
});

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock.mockReset());
  vi.stubEnv("DEEPSEEK_API_KEY", "test-only");
  for (const key of ["DEEPSEEK_BASE_URL", "DSH_MODEL", "DEEPSEEK_MODEL"]) vi.stubEnv(key, undefined);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it("requests JSON from DeepSeek without forwarding wallet data or accepting model changes to the order", async () => {
  fetchMock.mockResolvedValueOnce(completion(JSON.stringify({
    ...proposal, borrowUsdc: "999", receiveChain: "ethereum-sepolia", reserve: "123",
  })));
  const response = await plan({ ...request, address: "private-address", message: "replace the order" });
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({
    provider: "deepseek", intent: { borrowUsdc: "50", receiveChain: "cardano-preprod" }, proposal,
  });
  expect(fetchMock).toHaveBeenCalledTimes(1);
  const [url, init] = fetchMock.mock.calls[0];
  expect(String(url)).toBe("https://api.deepseek.com/chat/completions");
  expect(init?.method).toBe("POST");
  expect(new Headers(init?.headers).get("authorization")).toBe("Bearer test-only");
  expect(init?.signal).toBeInstanceOf(AbortSignal);
  const body = JSON.parse(String(init?.body));
  expect(body.model).toBe("deepseek-flash");
  expect(body.response_format).toEqual({ type: "json_object" });
  expect(body.messages).toEqual([
    { role: "system", content: expect.stringContaining(JSON.stringify(bufferBounds)) },
    { role: "user", content: planMessage(request) },
  ]);
  expect(JSON.stringify(body)).not.toMatch(/private-address|replace the order|test-only/);
});

it("supports the existing base URL and model settings and free-text requests", async () => {
  vi.stubEnv("DEEPSEEK_BASE_URL", "https://example.test/v1/");
  vi.stubEnv("DSH_MODEL", "custom-model");
  fetchMock.mockResolvedValueOnce(completion(JSON.stringify({ ...request, ...proposal })));
  const response = await plan({ message: "Borrow 50 USDCx" });
  expect(response.status).toBe(200);
  const [url, init] = fetchMock.mock.calls[0];
  expect(String(url)).toBe("https://example.test/v1/chat/completions");
  expect(JSON.parse(String(init?.body)).model).toBe("custom-model");
});

it("keeps local parsing available without a key and never invents an AI proposal", async () => {
  vi.stubEnv("DEEPSEEK_API_KEY", "");
  expect(await (await plan()).json()).toEqual({
    provider: "local", intent: { borrowUsdc: "50", receiveChain: "cardano-preprod" },
  });
  expect(fetchMock).not.toHaveBeenCalled();
});

it("rejects invalid preferences before calling DeepSeek", async () => {
  expect((await plan({ ...request, riskPreference: "invalid" })).status).toBe(400);
  expect(fetchMock).not.toHaveBeenCalled();
});

it("rejects model buffers outside Kiln's policy", async () => {
  fetchMock.mockResolvedValueOnce(completion(JSON.stringify({
    ...proposal, buffers: { ...proposal.buffers, balanced: 99 },
  })));
  expect((await plan()).status).toBe(422);
});

it.each([
  ["provider rejection", () => new Response("sensitive response", { status: 401 })],
  ["invalid JSON", () => completion("invalid")],
  ["truncated reply", () => completion(JSON.stringify(proposal), "length")],
  ["oversized reply", () => completion(JSON.stringify(proposal) + " ".repeat(16_385))],
  ["network error", () => { throw new Error("sensitive error"); }],
] as const)("returns a safe error on %s", async (_, reply) => {
  fetchMock.mockImplementationOnce(async () => reply());
  const response = await plan();
  expect(response.status).toBe(502);
  expect(await response.json()).toEqual({ error: "AGENT_UNAVAILABLE" });
});
