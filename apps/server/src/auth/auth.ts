import { mongodbAdapter } from "@better-auth/mongo-adapter";
import { betterAuth } from "better-auth";
import { bearer, emailOTP } from "better-auth/plugins";
import type { Db } from "mongodb";

export interface CreateAuthOptions {
  db: Db;
  baseURL: string;
  secret?: string;
  trustedOrigins?: string[];
}

export function createAuth(options: CreateAuthOptions) {
  return betterAuth({
    baseURL: options.baseURL,
    secret: options.secret,
    trustedOrigins: options.trustedOrigins,
    // Do NOT pass { client } here: MongoDB 3.6 does not support multi-document transactions.
    database: mongodbAdapter(options.db),
    emailAndPassword: {
      enabled: true,
    },
    plugins: [
      bearer(),
      emailOTP({
        async sendVerificationOTP({ email, type }) {
          // Placeholder until SMTP/email transport is wired up.
          console.info(`[auth] OTP requested (${type}) for ${email}`);
        },
      }),
    ],
  });
}

export type AuthInstance = ReturnType<typeof createAuth>;
