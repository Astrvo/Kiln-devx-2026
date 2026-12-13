import { planningPrompt } from "./prompt";

export const hasDeepSeek = () => Boolean(process.env.DEEPSEEK_API_KEY?.trim());

export async function generateIntent(message: string, signal: AbortSignal): Promise<unknown> {
  const apiKey = process.env.DEEPSEEK_API_KEY?.trim();
  if (!apiKey) throw new Error("DeepSeek is not configured");
  const base = process.env.DEEPSEEK_BASE_URL?.trim() || "https://api.deepseek.com";
  const response = await fetch(`${base.replace(/\/+$/, "")}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: process.env.DEEPSEEK_MODEL?.trim() || process.env.DSH_MODEL?.trim() || "deepseek-flash",
      messages: [
        { role: "system", content: planningPrompt },
        { role: "user", content: message },
      ],
      response_format: { type: "json_object" },
      thinking: { type: "disabled" },
      max_tokens: 2048,
    }),
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.any([signal, AbortSignal.timeout(30_000)]),
  });
  if (!response.ok) throw new Error(`DeepSeek HTTP ${response.status}`);

  const choice = (await response.json())?.choices?.[0];
  const content = choice?.message?.content;
  if (choice?.finish_reason !== "stop" || typeof content !== "string" || content.length > 16_384) {
    throw new Error("Invalid DeepSeek completion");
  }
  return JSON.parse(content);
}
