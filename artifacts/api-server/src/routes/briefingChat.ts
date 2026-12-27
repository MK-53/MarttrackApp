import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { getProvider, resolveApiKey, MissingApiKeyError } from "../providers";
import { ProviderRequestError, buildBriefingPrompt } from "../providers/shared";
import type { BriefingAnalytics } from "../providers/types";

const router: IRouter = Router();

router.post("/business-briefing/chat", async (req, res) => {
  const body = req.body && typeof req.body === "object" ? (req.body as Record<string, unknown>) : {};
  const rawApiKey = typeof body.userApiKey === "string" ? body.userApiKey : undefined;
  const providerName = typeof body.provider === "string" ? body.provider : "anthropic";
  const message = typeof body.message === "string" ? body.message : "";
  const analytics = (body.analytics && typeof body.analytics === "object" ? body.analytics : {
    salesTrend: [],
    topSellers: [],
    slowMovers: [],
    stockHealth: [],
  }) as BriefingAnalytics;

  let apiKey: string;
  try {
    apiKey = resolveApiKey(rawApiKey);
  } catch (error) {
    if (error instanceof MissingApiKeyError) {
      return res.status(400).json({ error: error.message, code: "MISSING_API_KEY" });
    }
    throw error;
  }

  if (!message.trim()) {
    return res.status(400).json({ error: "Message is required", code: "INVALID_REQUEST" });
  }

  try {
    const provider = getProvider(providerName);
    const prompt = `${buildBriefingPrompt(analytics)}\n\nUser Question: ${message}\n\nProvide a direct, helpful retail advisory response. If the user asks to update notification settings or restock thresholds (e.g. set stock alert threshold to N), acknowledge it and include a command instruction like [SET_ALERT_THRESHOLD: N] or [SET_NOTIFICATION_ENABLED: true/false] in your reply.`;
    const result = await provider.generate(analytics, apiKey);
    return res.json({
      reply: result.summary + "\n\nRecommendations:\n" + result.recommendations.map(r => "• " + r).join("\n"),
    });
  } catch (error) {
    const providerFailure = error instanceof ProviderRequestError;
    return res.status(502).json({
      error: providerFailure ? error.userMessage : "The AI chat provider returned an error. Try again shortly.",
      code: "PROVIDER_ERROR",
    });
  }
});

export default router;
