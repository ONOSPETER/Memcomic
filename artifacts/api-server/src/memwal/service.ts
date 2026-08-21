import { randomUUID } from "node:crypto";
import { getMemWalClient, getMemWalConfig } from "./client";
import type { ActivityEvent, MemWalHit } from "./types";

const activity: ActivityEvent[] = [];

export function listActivity() {
  return activity.slice(0, 30);
}

function record(
  type: string,
  status: ActivityEvent["status"],
  detail: string,
) {
  activity.unshift({
    id: randomUUID(),
    type,
    at: new Date().toISOString(),
    status,
    detail,
  });
}

export function statusSnapshot() {
  const config = getMemWalConfig();
  return {
    configured: config.configured,
    healthy: false,
    serverUrl: config.serverUrl,
    namespace: config.namespace,
    message: config.configured
      ? "Checking the Walrus Memory relayer..."
      : "MemWal credentials are not configured in server secrets.",
  };
}

export async function health() {
  const config = getMemWalConfig();
  if (!config.configured) {
    return {
      configured: false,
      healthy: false,
      serverUrl: config.serverUrl,
      namespace: config.namespace,
      message: "Add MEMWAL_ACCOUNT_ID and MEMWAL_PRIVATE_KEY to server secrets.",
    };
  }

  const client = getMemWalClient();
  if (!client) throw new Error("MemWal client could not be initialized.");
  try {
    const result = await client.health();
    record("health", "success", "Walrus Memory relayer responded.");
    return {
      configured: true,
      healthy: true,
      serverUrl: config.serverUrl,
      namespace: config.namespace,
      message: result.status ?? "Walrus Memory relayer is reachable.",
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown relayer error";
    record("health", "error", message);
    return {
      configured: true,
      healthy: false,
      serverUrl: config.serverUrl,
      namespace: config.namespace,
      message: `MemWal relayer error: ${message}`,
    };
  }
}

function requireClient() {
  const client = getMemWalClient();
  if (!client) {
    throw new Error(
      "MemWal is not configured. Add MEMWAL_ACCOUNT_ID and MEMWAL_PRIVATE_KEY to server secrets.",
    );
  }
  return client;
}

export async function remember(text: string) {
  const client = requireClient();
  try {
    const result = await client.rememberAndWait(text, getMemWalConfig().namespace, {
      timeoutMs: 120_000,
    });
    record("remember", "success", `Stored memory in ${getMemWalConfig().namespace}.`);
    return {
      ok: true,
      operation: "remember",
      text,
      blobId: result.blob_id,
      source: "Walrus Memory",
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown MemWal error";
    record("remember", "error", message);
    throw new Error(`MemWal remember failed: ${message}`);
  }
}

export async function recall(query: string, limit = 8): Promise<MemWalHit[]> {
  const client = requireClient();
  try {
    const result = await client.recall({
      query,
      limit,
      namespace: getMemWalConfig().namespace,
    });
    record("recall", "success", `Recalled ${result.results.length} matching memories.`);
    return result.results.map((hit) => ({
      text: hit.text,
      blobId: hit.blob_id,
      distance: hit.distance,
      historical: /supersed|historical|previous state|retired/i.test(hit.text),
    }));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown MemWal error";
    record("recall", "error", message);
    throw new Error(`MemWal recall failed: ${message}`);
  }
}

export async function restore() {
  const client = requireClient();
  const result = await client.restore(getMemWalConfig().namespace);
  record("restore", "success", `Restored ${result.restored} memories from Walrus.`);
  return result;
}