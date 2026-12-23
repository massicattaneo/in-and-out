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

function hasOAuthCredentials(credentials?: OAuthProviderCredentials): boolean {
  return Boolean(credentials && credentials.clientId && credentials.clientSecret);
}

/** Resolves which OAuth providers are enabled from environment/options. */
export function resolveAuthProviders(
  options?: Pick<CreateAuthOptions, "google" | "apple" | "facebook">,
): AuthProviders {
  return {
    google: hasOAuthCredentials(options?.google),
    apple: hasOAuthCredentials(options?.apple),
    facebook: hasOAuthCredentials(options?.facebook),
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

const USER_ADDITIONAL_FIELDS = {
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
} as const;

const AUTH_RATE_LIMIT = {
  enabled: true,
  window: 60,
  max: 60,
  customRules: {
    "/sign-in/*": { window: 60, max: 5 },
    "/sign-up/*": { window: 60, max: 5 },
    "/email-otp/*": { window: 60, max: 3 },
    "/forget-password/*": { window: 60, max: 3 },
  },
};

function buildSocialProviders(options: CreateAuthOptions, providers: AuthProviders) {
  return {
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
  };
}

function buildDeleteUserConfig(db: Db, mailer: AuthMailer) {
  return {
    enabled: true as const,
    beforeDelete: async (user: Parameters<typeof resolveAuthenticatedCustomer>[1]) => {
      const customer = await resolveAuthenticatedCustomer(db, user);
      try {
        await assertCustomerEligibleForDeletion(db, customer);
      } catch (error) {
        if (error instanceof AccountDeletionBlockedError) {
          throw new APIError(error.code === "FORBIDDEN" ? "FORBIDDEN" : "CONFLICT", {
            message: error.reasonCode,
          });
        }
        throw error;
      }
    },
    afterDelete: async (user: {
      id: string;
      email: string;
      emailVerified: boolean;
      name?: string | null;
      preferredLocale?: unknown;
      legacyUserId?: unknown;
    }) => {
      await purgeCustomerDataAfterDeletion(
        db,
        {
          id: user.id,
          email: normalizeEmail(user.email),
          legacyUserId:
            typeof user.legacyUserId === "string" && user.legacyUserId ? user.legacyUserId : null,
          emailVerified: Boolean(user.emailVerified),
          preferredLocale: user.preferredLocale === "en" ? "en" : "es",
          name: user.name ?? "",
        },
        { mailer },
      );
    },
  };
}

async function enrichNewUserFromLegacyRecord(
  db: Db,
  user: Record<string, unknown> & { email: string; emailVerified?: boolean; name?: string },
) {
  const normalizedEmail = normalizeEmail(user.email);
  const baseFields = {
    ...user,
    email: normalizedEmail,
    role: "customer",
  };

  if (!user.emailVerified) {
    return { data: baseFields };
  }

  const legacy = await findLegacyUserByEmail(db, normalizedEmail);
  if (!legacy) {
    return { data: baseFields };
  }

  const enriched = buildLegacyEnrichment(legacy, {
    name: user.name,
    surname: typeof user.surname === "string" ? user.surname : null,
    phone: typeof user.phone === "string" ? user.phone : null,
    preferredLocale: typeof user.preferredLocale === "string" ? user.preferredLocale : null,
  });

  return {
    data: {
      ...baseFields,
      name: enriched.name,
      surname: enriched.surname ?? "",
      phone: enriched.phone ?? "",
      preferredLocale: enriched.preferredLocale,
      legacyUserId: enriched.legacyUserId,
    },
  };
}

type LegacyResetUserPayload = {
  email: string;
  emailVerified: boolean;
  name: string;
  surname: string;
  phone: string;
  preferredLocale: string;
  legacyUserId: string;
  role: string;
};

interface InternalUserProvisionAdapter {
  findUserByEmail: (email: string) => Promise<unknown>;
  createUser: (user: LegacyResetUserPayload, source: { method: "email-otp" }) => Promise<unknown>;
}

async function rejectSignUpIfLegacyAccountExists(db: Db, email: string): Promise<void> {
  const legacy = await findLegacyUserByEmail(db, email);
  if (legacy) {
    throw new APIError("BAD_REQUEST", {
      message: "ACCOUNT_EXISTS_USE_OTP_OR_RESET",
    });
  }
}

async function provisionLegacyUserForReset(
  db: Db,
  internalAdapter: InternalUserProvisionAdapter,
  email: string,
): Promise<void> {
  const existing = await internalAdapter.findUserByEmail(email);
  if (existing) return;

  const legacy = await findLegacyUserByEmail(db, email);
  if (!legacy) return;

  const enriched = buildLegacyEnrichment(legacy, {});
  await internalAdapter.createUser(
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

function buildAuthBeforeMiddleware(db: Db) {
  return createAuthMiddleware(async (ctx) => {
    const body = ctx.body as { email?: unknown } | undefined;
    const rawEmail = typeof body?.email === "string" ? body.email : "";
    if (!rawEmail) return;

    const email = normalizeEmail(rawEmail);

    if (ctx.path === "/sign-up/email") {
      await rejectSignUpIfLegacyAccountExists(db, email);
      return;
    }

    if (isLegacyPasswordResetProvisionPath(ctx.path, ctx.body)) {
      await provisionLegacyUserForReset(db, ctx.context.internalAdapter, email);
    }
  });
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
      additionalFields: USER_ADDITIONAL_FIELDS,
      deleteUser: buildDeleteUserConfig(options.db, mailer),
    },
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
      async sendResetPassword({ user, url }) {
        await mailer.sendEmail(
          buildResetPasswordEmailMessage({ email: user.email, name: user.name, url }),
        );
      },
    },
    socialProviders: buildSocialProviders(options, providers),
    rateLimit: AUTH_RATE_LIMIT,
    databaseHooks: {
      user: {
        create: {
          before: (user) => enrichNewUserFromLegacyRecord(options.db, user),
        },
      },
    },
    hooks: {
      before: buildAuthBeforeMiddleware(options.db),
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
