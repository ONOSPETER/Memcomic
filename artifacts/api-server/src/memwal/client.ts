import { MemWal } from "@mysten-incubation/memwal";
import {
  MEMWAL_NAMESPACE,
  MEMWAL_SERVER_URL,
  type MemWalClientLike,
} from "./types";

export function getMemWalConfig() {
  const accountId = process.env.MEMWAL_ACCOUNT_ID;
  const privateKey = process.env.MEMWAL_PRIVATE_KEY;
  return {
    accountId,
    privateKey,
    serverUrl: MEMWAL_SERVER_URL,
    namespace: MEMWAL_NAMESPACE,
    configured: Boolean(accountId && privateKey),
  };
}

export function getMemWalClient(): MemWalClientLike | null {
  const config = getMemWalConfig();
  if (!config.configured || !config.accountId || !config.privateKey) {
    return null;
  }

  return MemWal.create({
    key: config.privateKey,
    accountId: config.accountId,
    serverUrl: config.serverUrl,
    namespace: config.namespace,
  });
}