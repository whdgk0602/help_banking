import { describe } from "vitest";
import { MemoryStore } from "@/lib/requests/store";
import { storeContract } from "./storeContract";

describe("메모리 저장소", () => storeContract(() => new MemoryStore()));
