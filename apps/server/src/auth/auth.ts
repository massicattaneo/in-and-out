import { mongodbAdapter } from "@better-auth/mongo-adapter";
import type { AuthProviders } from "@in-and-out/domain";
import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { bearer, emailOTP } from "better-auth/plugins";
import type { Db } from "mongodb";
import {
  AccountDeletionBlockedError,
  assertCustomerEligibleForDeletion,
  buildLegacyEnrichment,
  findLegacyUserByEmail,
  normalizeEmail,
  purgeCustomerDataAfterDeletion,
  resolveAuthenticatedCustomer,
} from "../repositories/customerAccount.js";
import {
  buildOtpEmailMessage,
  buildResetPasswordEmailMessage,
  createAuthMailer,
  type AuthMailer,
} from "./mailer.js";

export interface OAuthProviderCredentials {
  clientId: string;
  clientSecret: string;
}

export interface CreateAuthOptions {
  db: Db;
  baseURL: string;
  secret?: string;
  trustedOrigins?: string[];
  google?: OAuthProviderCredentials;
  apple?: OAuthProviderCredentials;
  facebook?: OAuthProviderCredentials;
  mailer?: AuthMailer;
}

/** Resolves which OAuth providers are enabled from environment/options. */
export function resolveAuthProviders(
  options?: Pick<CreateAuthOptions, "google" | "apple" | "facebook">,
): AuthProviders {
  return {
    google: Boolean(options?.google?.clientId && options?.google?.clientSecret),
    apple: Boolean(options?.apple?.clientId && options?.apple?.clientSecret),
    facebook: Boolean(options?.facebook?.clientId && options?.facebook?.clientSecret),
  };
}

function isLegacyPasswordResetProvisionPath(path: string | undefined, body: unknown): boolean {
  if (path === "/email-otp/request-password-reset" || path === "/forget-password/email-otp") {
    return true;
  }
  if (
    path === "/email-otp/send-verification-otp" &&
    typeof body === "object" &&
    body !== null &&
    (body as { type?: unknown }).type === "forget-password"
  ) {
    return true;
  }
  return false;
}

export function createAuth(options: CreateAuthOptions) {
  const mailer = options.mailer ?? createAuthMailer();
  const providers = resolveAuthProviders(options);
  const trustedOrigins = new Set(options.trustedOrigins ?? []);
  if (providers.apple) {
    trustedOrigins.add("https://appleid.apple.com");
  }

  return betterAuth({
    baseURL: options.baseURL,
    secret: options.secret,
    trustedOrigins: Array.from(trustedOrigins),
    // Do NOT pass { client } here: MongoDB 3.6 does not support multi-document transactions.
    database: mongodbAdapter(options.db),
    user: {
      additionalFields: {
        role: {
          type: "string",
          required: false,
          defaultValue: "customer",
          input: false,
        },
        legacyUserId: {
          type: "string",
          required: false,
          input: false,
        },
        surname: {
          type: "string",
          required: false,
          defaultValue: "",
          input: true,
        },
        phone: {
          type: "string",
          required: false,
          defaultValue: "",
          input: true,
        },
        preferredLocale: {
          type: "string",
          required: false,
          defaultValue: "es",
          input: true,
        },
      },
      deleteUser: {
        enabled: true,
        beforeDelete: async (user) => {
          const customer = await resolveAuthenticatedCustomer(options.db, user);
          try {
            await assertCustomerEligibleForDeletion(options.db, customer);
          } catch (error) {
            if (error instanceof AccountDeletionBlockedError) {
              throw new APIError(error.code === "FORBIDDEN" ? "FORBIDDEN" : "CONFLICT", {
                message: error.reasonCode,
              });
            }
            throw error;
          }
        },
        afterDelete: async (user) => {
          const rawLocale = (user as { preferredLocale?: unknown }).preferredLocale;
          const rawLegacyId = (user as { legacyUserId?: unknown }).legacyUserId;
          await purgeCustomerDataAfterDeletion(
            options.db,
            {
              id: user.id,
              email: normalizeEmail(user.email),
              legacyUserId: typeof rawLegacyId === "string" && rawLegacyId ? rawLegacyId : null,
              emailVerified: Boolean(user.emailVerified),
              preferredLocale: rawLocale === "en" ? "en" : "es",
              name: user.name ?? "",
            },
            { mailer },
          );
        },
      },
    },
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
      async sendResetPassword({ user, url }) {
        await mailer.sendEmail(
          buildResetPasswordEmailMessage({
            email: user.email,
            name: user.name,
            url,
          }),
        );
      },
    },
    socialProviders: {
      ...(providers.google && options.google
        ? {
            google: {
              clientId: options.google.clientId,
              clientSecret: options.google.clientSecret,
            },
          }
        : {}),
      ...(providers.apple && options.apple
        ? {
            apple: {
              clientId: options.apple.clientId,
              clientSecret: options.apple.clientSecret,
            },
          }
        : {}),
      ...(providers.facebook && options.facebook
        ? {
            facebook: {
              clientId: options.facebook.clientId,
              clientSecret: options.facebook.clientSecret,
            },
          }
        : {}),
    },
    rateLimit: {
      enabled: true,
      window: 60,
      max: 60,
      customRules: {
        "/sign-in/*": { window: 60, max: 5 },
        "/sign-up/*": { window: 60, max: 5 },
        "/email-otp/*": { window: 60, max: 3 },
        "/forget-password/*": { window: 60, max: 3 },
      },
    },
    databaseHooks: {
      user: {
        create: {
          before: async (user) => {
            const normalizedEmail = normalizeEmail(user.email);
            const baseData = {
              ...user,
              email: normalizedEmail,
              role: "customer",
            };

            if (!user.emailVerified) {
              return { data: baseData };
            }

            const legacy = await findLegacyUserByEmail(options.db, normalizedEmail);
            if (!legacy) {
              return { data: baseData };
            }

            const enriched = buildLegacyEnrichment(legacy, {
              name: user.name,
              surname: typeof user.surname === "string" ? user.surname : null,
              phone: typeof user.phone === "string" ? user.phone : null,
              preferredLocale:
                typeof user.preferredLocale === "string" ? user.preferredLocale : null,
            });

            return {
              data: {
                ...baseData,
                name: enriched.name,
                surname: enriched.surname ?? "",
                phone: enriched.phone ?? "",
                preferredLocale: enriched.preferredLocale,
                legacyUserId: enriched.legacyUserId,
              },
            };
          },
        },
      },
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        const body = ctx.body as { email?: unknown } | undefined;
        const rawEmail = typeof body?.email === "string" ? body.email : "";
        if (!rawEmail) return;

        const email = normalizeEmail(rawEmail);

        if (ctx.path === "/sign-up/email") {
          const legacy = await findLegacyUserByEmail(options.db, email);
          if (legacy) {
            throw new APIError("BAD_REQUEST", {
              message: "ACCOUNT_EXISTS_USE_OTP_OR_RESET",
            });
          }
          return;
        }

        if (isLegacyPasswordResetProvisionPath(ctx.path, ctx.body)) {
          const existing = await ctx.context.internalAdapter.findUserByEmail(email);
          if (existing) return;

          const legacy = await findLegacyUserByEmail(options.db, email);
          if (!legacy) return;

          const enriched = buildLegacyEnrichment(legacy, {});
          await ctx.context.internalAdapter.createUser(
            {
              email,
              emailVerified: false,
              name: enriched.name || email.split("@")[0] || "Cliente",
              surname: enriched.surname ?? "",
              phone: enriched.phone ?? "",
              preferredLocale: enriched.preferredLocale,
              legacyUserId: enriched.legacyUserId,
              role: "customer",
            },
            { method: "email-otp" },
          );
        }
      }),
    },
    plugins: [
      bearer(),
      emailOTP({
        expiresIn: 600,
        allowedAttempts: 5,
        sendVerificationOnSignUp: true,
        overrideDefaultEmailVerification: true,
        async sendVerificationOTP({ email, otp, type }) {
          await mailer.sendEmail(buildOtpEmailMessage({ email, otp, type }));
        },
      }),
    ],
  });
}

export type AuthInstance = ReturnType<typeof createAuth>;
