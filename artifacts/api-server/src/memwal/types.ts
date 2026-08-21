import type {
  MemWal as MemWalClient,
  RecallMemory,
} from "@mysten-incubation/memwal";

export const MEMWAL_NAMESPACE = "memcomic-canon";
export const MEMWAL_SERVER_URL =
  process.env.MEMWAL_SERVER_URL ?? "https://relayer.memory.walrus.xyz";

export type MemWalHit = {
  text: string;
  blobId?: string;
  distance?: number;
  historical?: boolean;
};

export type ActivityEvent = {
  id: string;
  type: string;
  at: string;
  status: "success" | "error";
  detail: string;
};

export type MemWalClientLike = Pick<
  MemWalClient,
  "rememberAndWait" | "recall" | "health" | "restore"
>;

export type { RecallMemory };