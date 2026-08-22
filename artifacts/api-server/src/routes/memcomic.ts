import { Router, type IRouter } from "express";
import {
  CheckContinuityBody,
  CreateCharacterBody,
  GenerateSceneBody,
  RecallCanonBody,
  UpdateCharacterStateBody,
} from "@workspace/api-zod";
import {
  health,
  recall,
  remember,
  listActivity,
  statusSnapshot,
} from "../memwal/service";
import { getMemWalConfig } from "../memwal/client";
import { GoogleGenAI } from "@google/genai";

const router: IRouter = Router();

function safeError(error: unknown) {
  return error instanceof Error ? error.message : "Unknown MemWal error";
}

function geminiError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  if (/quota|resource_exhausted|rate.?limit|429/i.test(message)) {
    return "Gemini image generation is unavailable because this API account has no image quota. Check the Gemini API plan and billing, then try again.";
  }
  return message || "Gemini could not generate an image.";
}

type ImageProvider = "auto" | "pollinations" | "gemini" | "huggingface" | "fal";

async function imageFromPollinations(prompt: string, model: "gpt-image-2" | "dreamshaper") {
  const encoded = encodeURIComponent(prompt);
  const urls = [
    `https://image.pollinations.ai/prompt/${encoded}?model=${model}&width=1024&height=1024&nologo=true`,
    `https://gen.pollinations.ai/image/${encoded}?model=${model}&width=1024&height=1024&nologo=true`,
  ];
  for (const url of urls) {
    const response = await fetch(url);
    if (response.ok) {
      const mimeType = response.headers.get("content-type") || "image/png";
      return { imageData: Buffer.from(await response.arrayBuffer()).toString("base64"), mimeType, provider: "Pollinations", model };
    }
  }
  throw new Error("Pollinations did not return an image.");
}

async function imageFromGemini(prompt: string) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("Gemini is not configured.");
  const ai = new GoogleGenAI({ apiKey });
  const response = await ai.models.generateContent({
    model: "gemini-2.5-flash-image",
    contents: prompt,
    config: { responseModalities: ["IMAGE"] },
  });
  const part = response.candidates?.[0]?.content?.parts?.find((candidate) => candidate.inlineData?.data);
  if (!part?.inlineData?.data) throw new Error("Gemini returned no image.");
  return { imageData: part.inlineData.data, mimeType: part.inlineData.mimeType || "image/png", provider: "Gemini", model: "gemini-2.5-flash-image" };
}

async function imageFromHuggingFace(prompt: string, model: "FLUX.1-dev" | "Stable Diffusion XL" | "Hyper-SD") {
  const token = process.env.HUGGINGFACE_API_KEY;
  if (!token) throw new Error("Hugging Face is not configured.");
  const modelId = model === "FLUX.1-dev"
    ? "black-forest-labs/FLUX.1-dev"
    : model === "Stable Diffusion XL"
      ? "stabilityai/stable-diffusion-xl-base-1.0"
      : "ByteDance/Hyper-SD";
  const response = await fetch(`https://api-inference.huggingface.co/models/${modelId}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ inputs: prompt }),
  });
  if (!response.ok) throw new Error(`Hugging Face request failed (${response.status}).`);
  return { imageData: Buffer.from(await response.arrayBuffer()).toString("base64"), mimeType: response.headers.get("content-type") || "image/png", provider: "Hugging Face", model };
}

async function imageFromFal(prompt: string, model: "flux/schnell" | "recraft") {
  const token = process.env.FAL_KEY;
  if (!token) throw new Error("fal.ai is not configured.");
  const endpoint = model === "recraft" ? "fal-ai/recraft-v3" : "fal-ai/fast-sdxl";
  const response = await fetch(`https://fal.run/${endpoint}`, {
    method: "POST",
    headers: { Authorization: `Key ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ prompt, image_size: "square_hd", num_images: 1 }),
  });
  if (!response.ok) throw new Error(`fal.ai request failed (${response.status}).`);
  const data = await response.json() as { images?: Array<{ url?: string }> };
  const imageUrl = data.images?.[0]?.url;
  if (!imageUrl) throw new Error("fal.ai returned no image.");
  const image = await fetch(imageUrl);
  if (!image.ok) throw new Error("fal.ai image download failed.");
  return { imageData: Buffer.from(await image.arrayBuffer()).toString("base64"), mimeType: image.headers.get("content-type") || "image/png", provider: "fal.ai", model };
}

function partitionCanon(hits: Awaited<ReturnType<typeof recall>>) {
  const effectiveScenes = hits
    .map((hit) => Number(hit.text.match(/effective from scene (\d+)/i)?.[1] ?? 0))
    .filter(Boolean);
  const latestEffective = Math.max(0, ...effectiveScenes);
  const current = hits.filter((hit) => {
    const effective = Number(hit.text.match(/effective from scene (\d+)/i)?.[1] ?? 0);
    const asOf = Number(hit.text.match(/as of scene (\d+)/i)?.[1] ?? 0);
    return effective > 0 && effective >= latestEffective || (latestEffective === 0 && asOf === Math.max(
      0,
      ...hits.map((candidate) => Number(candidate.text.match(/as of scene (\d+)/i)?.[1] ?? 0)),
    ));
  });
  const historical = hits.filter((hit) => !current.includes(hit));
  return { current, historical };
}

router.get("/memwal/status", async (_req, res) => {
  const result = await health();
  res.json(result);
});

router.post("/canon", async (req, res) => {
  const parsed = CreateCharacterBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.message });
  const { name, profile, story = "memcomic", scene = 1 } = parsed.data;
  const text = `[canon:char] ${name} — ${profile} (story: ${story}; as of scene ${scene}; current state)`;
  try {
    return res.status(201).json(await remember(text));
  } catch (error) {
    return res.status(503).json({ error: safeError(error) });
  }
});

router.post("/canon/recall", async (req, res) => {
  const parsed = RecallCanonBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.message });
  try {
    const hits = await recall(parsed.data.query, parsed.data.limit ?? 8);
    const partitioned = partitionCanon(hits);
    return res.json({
      query: parsed.data.query,
      hits,
      current: partitioned.current.map((hit) => ({ ...hit, historical: false })),
      historical: partitioned.historical.map((hit) => ({ ...hit, historical: true })),
      source: "Walrus Memory",
    });
  } catch (error) {
    return res.status(503).json({ error: safeError(error) });
  }
});

router.post("/canon/update", async (req, res) => {
  const parsed = UpdateCharacterStateBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.message });
  const { character, update, effectiveScene, story = "memcomic", supersedes } = parsed.data;
  const text = `[canon:char] ${character} — ${update} (story: ${story}; effective from scene ${effectiveScene}; supersedes: ${supersedes ?? "previous current state"}; current state)`;
  try {
    return res.status(201).json(await remember(text));
  } catch (error) {
    return res.status(503).json({ error: safeError(error) });
  }
});

router.post("/scenes/generate", async (req, res) => {
  const parsed = GenerateSceneBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.message });
  const { scene, title, prompt, characters = [], story = "memcomic" } = parsed.data;
  try {
    const query = `${story} ${characters.join(" ")} ${prompt}`;
    const context = await recall(query, 8);
    const canonLines = context.map((hit) => `- ${hit.text}`).join("\n");
    const characterNames = characters.length ? characters.join(", ") : "the recalled characters";
    const imagePrompt = [
      `Create a cinematic comic panel for scene ${scene}, "${title}".`,
      `Characters: ${characterNames}.`,
      `Action and emotional beat: ${prompt}.`,
      "Preserve every recalled character detail exactly: appearance, hair, clothing, signature objects, abilities, relationships, and current state.",
      "Use a clear foreground, middle ground, and background; expressive faces and readable poses; consistent proportions; intentional lighting; detailed environment; no extra characters or invented accessories.",
      canonLines
        ? `Persistent canon from Walrus Memory:\n${canonLines}`
        : "No matching canon was returned from Walrus Memory. Do not invent character history; ask the writer to add canon first.",
      "Output a polished single comic panel with space for dialogue lettering, strong visual storytelling, and continuity with prior scenes.",
    ].join("\n\n");
    return res.json({
      scene,
      title,
      description: `SCENE ${scene}: ${title}\n\n${prompt}\n\nCanon-aware direction:\n${canonLines || "No matching canon was found in Walrus Memory. Do not invent character history."}`,
      imagePrompt,
      context,
      source: "Walrus Memory",
    });
  } catch (error) {
    return res.status(503).json({ error: safeError(error) });
  }
});

router.post("/scenes/image", async (req, res) => {
  const imagePrompt = typeof req.body?.imagePrompt === "string" ? req.body.imagePrompt.trim() : "";
  if (!imagePrompt) return res.status(400).json({ error: "imagePrompt is required" });
  const provider = (req.body?.provider || "auto") as ImageProvider;
  const model = typeof req.body?.model === "string" ? req.body.model : undefined;
  try {
    const providers: Array<() => Promise<{ imageData: string; mimeType: string; provider: string; model: string }>> = provider === "pollinations"
      ? [() => imageFromPollinations(imagePrompt, model === "dreamshaper" ? "dreamshaper" : "gpt-image-2")]
      : provider === "gemini"
        ? [() => imageFromGemini(imagePrompt)]
        : provider === "huggingface"
          ? [() => imageFromHuggingFace(imagePrompt, model === "Stable Diffusion XL" ? "Stable Diffusion XL" : model === "Hyper-SD" ? "Hyper-SD" : "FLUX.1-dev")]
          : provider === "fal"
            ? [() => imageFromFal(imagePrompt, model === "recraft" ? "recraft" : "flux/schnell")]
            : [
              () => imageFromPollinations(imagePrompt, "gpt-image-2"),
              () => imageFromPollinations(imagePrompt, "dreamshaper"),
              ...(process.env.GEMINI_API_KEY ? [() => imageFromGemini(imagePrompt)] : []),
              ...(process.env.HUGGINGFACE_API_KEY ? [() => imageFromHuggingFace(imagePrompt, "FLUX.1-dev")] : []),
              ...(process.env.FAL_KEY ? [() => imageFromFal(imagePrompt, "flux/schnell")] : []),
            ];
    let lastError: unknown;
    for (const attempt of providers) {
      try {
        const result = await attempt();
        return res.json({ ...result, source: result.provider });
      } catch (error) {
        lastError = error;
      }
    }
    throw lastError || new Error("No image provider is available.");
  } catch (error) {
    return res.status(502).json({ error: geminiError(error) });
  }
});

router.post("/continuity/check", async (req, res) => {
  const parsed = CheckContinuityBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.message });
  try {
    const canon = await recall(parsed.data.query, 10);
    const issues = canon.flatMap((hit) => {
      const subject = hit.text.split(" — ")[0]?.replace(/^\[canon:\w+\]\s*/, "");
      if (!subject || !parsed.data.sceneText.toLowerCase().includes(subject.toLowerCase())) return [];
      const fact = hit.text.split(" — ")[1] ?? hit.text;
      const mentionsChange = /supersed|effective from scene/i.test(hit.text);
      const mentionsConflict = /dead|destroyed|cut|missing|injured/i.test(fact) &&
        !parsed.data.sceneText.toLowerCase().includes(fact.toLowerCase().split("(")[0].trim().toLowerCase());
      return mentionsConflict
        ? [{ kind: mentionsChange ? "state-update" : "contradiction", severity: mentionsChange ? "review" : "high", detail: fact, evidence: `Matched ${subject} in scene text.` }]
        : [];
    });
    return res.json({
      status: issues.some((issue) => issue.kind === "contradiction") ? "conflicts-found" : "clear",
      issues,
      canon,
      source: "Walrus Memory",
    });
  } catch (error) {
    return res.status(503).json({ error: safeError(error) });
  }
});

router.get("/activity", (_req, res) => res.json(listActivity()));

export default router;