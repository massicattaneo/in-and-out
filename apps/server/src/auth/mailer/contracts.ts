export type OtpEmailType = "sign-in" | "email-verification" | "forget-password" | "change-email";

export interface EmailAttachment {
  filename: string;
  content: string | Buffer;
  contentType?: string;
}

export interface SendEmailPayload {
  to: string;
  from?: string;
  replyTo?: string;
  subject: string;
  text: string;
  html: string;
  attachments?: EmailAttachment[];
  headers?: Record<string, string>;
}

export interface AuthMailer {
  readonly isConfigured: boolean;
  sendEmail: (payload: SendEmailPayload) => Promise<void>;
}

export interface CreateAuthMailerOptions {
  host?: string;
  port?: number;
  secure?: boolean;
  user?: string;
  pass?: string;
  from?: string;
  /** When set outside production, redirects every outgoing email to this inbox and tags the subject with the original recipient. */
  devRedirectTo?: string;
  onDevLog?: (payload: SendEmailPayload) => void;
}
