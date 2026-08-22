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
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return res.status(503).json({ error: "Gemini image generation is not configured." });
  try {
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash-image",
      contents: imagePrompt,
      config: { responseModalities: ["IMAGE"] },
    });
    const part = response.candidates?.[0]?.content?.parts?.find((candidate) => candidate.inlineData?.data);
    if (!part?.inlineData?.data) {
      return res.status(502).json({ error: "Gemini returned no image for this prompt." });
    }
    return res.json({
      imageData: part.inlineData.data,
      mimeType: part.inlineData.mimeType || "image/png",
      source: "Gemini",
    });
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