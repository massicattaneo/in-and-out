import { initTRPC } from "@trpc/server";
import type { Db } from "mongodb";
import type { AuthInstance } from "../auth/auth.js";

export interface TrpcContext {
  headers: Headers;
  session: Awaited<ReturnType<AuthInstance["api"]["getSession"]>> | null;
  db: Db | null;
}

const t = initTRPC.context<TrpcContext>().create();

export const router = t.router;
export const publicProcedure = t.procedure;
