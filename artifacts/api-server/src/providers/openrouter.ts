import { buildBriefingPrompt, fetchProvider, parseBriefingJson, providerError } from "./shared";
import type { BriefingProvider } from "./types";

export const openRouterProvider: BriefingProvider = {
  async generate(analytics, apiKey) {
    const response = await fetchProvider("OpenRouter", "https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${apiKey}`,
        "HTTP-Referer": "https://marttrack.app",
        "X-Title": "MartTrack Retail",
      },
      body: JSON.stringify({
        model: process.env["OPENROUTER_MODEL"] ?? "anthropic/claude-3.5-sonnet",
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content: "Return only the requested JSON object containing summary and recommendations.",
          },
          { role: "user", content: buildBriefingPrompt(analytics) },
        ],
      }),
    });
    if (!response.ok) await providerError("OpenRouter", response);
    const data = await response.json() as {
      choices?: Array<{ message?: { content?: string | null } }>;
    };
    const text = data.choices?.[0]?.message?.content || "";
    if (!text) throw new Error("OpenRouter returned no briefing text");
    return parseBriefingJson(text);
  },
};
