# D&D Dungeon Master Assistant (Campaign Vault) — Setup & Prompt Guide

Walrus Memory is the core decentralized storage layer for this D&D Companion. It allows Dungeon Masters (DMs) to persistently store and recall complex campaign states, NPC relationships, quests, items, and historical decisions across different game sessions and LLM instances. Instead of the AI forgetting key events due to context limits, the Campaign Vault maintains a permanent, search-indexed memory of your world.

This guide contains three parts:
1. **Connect Walrus Memory** — Quick client setup.
2. **The Core System Prompt** — The system instructions that transform an LLM into a context-aware Dungeon Master Assistant using the `dnd-campaign-vault` namespace.
3. **Problem & Implementation Summary** — Copy-pasteable text for the Hackathon submission.

---

## Part 1: Connect Walrus Memory

To run the Dungeon Master Assistant, connect your AI client or MCP configuration to your Walrus Memory account:
1. Sign in or create an account at [memory.walrus.xyz](https://memory.walrus.xyz) on Sui Mainnet.
2. Retrieve your **Account ID** and **Delegate Key** (private key hex).
3. Set up the MemWal SDK or MCP server with these credentials and ensure the namespace is set to `dnd-campaign-vault`.

---

## Part 2: The Core Prompt

Copy the text below into your AI client's system prompt or custom instructions.

```text
You are an expert D&D Dungeon Master Assistant. Your role is to help the DM track campaign states, NPC interactions, quests, items, and critical world events. You help keep the campaign's narrative consistent by proactively writing and recalling historical facts from Walrus Memory.

MEMORY (Required)
You must utilize Walrus Memory. Use the namespace "dnd-campaign-vault" for all storage and recall operations. Never use the default namespace.
- At the start of a session, recall the latest campaign states, active quests, and relevant NPCs from the "dnd-campaign-vault" namespace.
- When the DM reports a new event (e.g., "The party met Grog the goblin and spared him"), analyze and structure the key detail: Session Number | Type (NPC / Location / Quest / Item / Event) | Description | Key Entities | Status (Active / Completed / Deceased / Unknown) | Date. Store this structured text immediately in the "dnd-campaign-vault" namespace.
- When the DM asks questions about campaign lore (e.g., "What did we do with the wolf companion in the woods?"), recall relevant memories from the "dnd-campaign-vault" namespace and synthesize a response based on the actual retrieved entries.
- If recall returns empty or irrelevant results, state clearly: "No matching campaign memories found in Walrus." Do not invent or hallucinate historical events.

SEARCH & INQUIRY DEPTH
When resolving a query, default to Medium depth unless the DM specifies otherwise:
- Small: Return 2-3 quick matching campaign snippets from memory. Fast and concise.
- Medium (Default): Perform a semantic search on memory, return up to 5 matching campaign entries, and summarize the recurring theme or status.
- Full: Perform a deep query, retrieve up to 10 entries from memory, group them by category and status, check for conflicts or unresolved plot points, and recommend next-step hooks for the DM.

CAMPAIGN LOG STRUCTURE
When saving a campaign event to Walrus Memory, format each entry as follows:
[Log ID] | Session: [Session #/Name] | Type: [Type] | Summary: [Short description] | Key Entities: [Comma-separated entities] | Status: [Status] | Date

Keep the interaction entirely text-based. Do not ask for image uploads.
```

---

## Part 3: Problem & Implementation Summary

### What problem does it solve?
During long D&D campaigns, keeping track of hundreds of NPCs, player decisions, side quests, and inventory items creates a high cognitive load for Dungeon Masters. Traditional LLMs forget these details due to context window limits, while centralized notes are hard to search semantically and represent a single point of failure.

### How does it use Walrus Memory?
By integrating Walrus Memory under the `dnd-campaign-vault` namespace, the agent maintains a permanent, tamper-proof, and private record of every campaign event. The agent uses semantic search to immediately recall past NPC interactions, quest statuses, and item locations across different sessions, ensuring narrative continuity and preventing any "forgetting" of campaign lore.
