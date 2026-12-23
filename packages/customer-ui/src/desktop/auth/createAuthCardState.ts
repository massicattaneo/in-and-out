import { createSignal, type Accessor } from "solid-js";
import { useAuth } from "../authStore";
import { useLocale } from "../i18n";
import {
  submitAccountRegistration,
  submitConfirmResetPassword,
  submitPasswordSignIn,
  submitRequestResetOtp,
  submitSendOtp,
  submitSocialLogin,
  submitVerifyOtp,
  type AuthSubmissionContext,
  type SocialAuthProvider,
} from "./authCardSubmissions";

export type AuthTabMode = "otp" | "password" | "register";

export interface AuthCardStateOptions {
  initialMode: Accessor<AuthTabMode | undefined>;
  redirectTarget: Accessor<string | undefined>;
  onAuthenticated: () => void;
}

export interface AuthCardState {
  mode: Accessor<AuthTabMode>;
  email: Accessor<string>;
  setEmail: (value: string) => void;
  password: Accessor<string>;
  setPassword: (value: string) => void;
  name: Accessor<string>;
  setName: (value: string) => void;
  surname: Accessor<string>;
  setSurname: (value: string) => void;
  phone: Accessor<string>;
  setPhone: (value: string) => void;
  privacyAccepted: Accessor<boolean>;
  setPrivacyAccepted: (accepted: boolean) => void;
  otpCode: Accessor<string>;
  setOtpCode: (value: string) => void;
  otpSent: Accessor<boolean>;
  setOtpSent: (sent: boolean) => void;
  forgotMode: Accessor<boolean>;
  setForgotMode: (forgot: boolean) => void;
  resetOtpSent: Accessor<boolean>;
  setResetOtpSent: (sent: boolean) => void;
  resetOtpCode: Accessor<string>;
  setResetOtpCode: (value: string) => void;
  newPassword: Accessor<string>;
  setNewPassword: (value: string) => void;
  submitting: Accessor<boolean>;
  errorMessage: Accessor<string | null>;
  statusMessage: Accessor<string | null>;
  showLegacyOtpShortcut: Accessor<boolean>;
  resetMessages: () => void;
  switchMode: (next: AuthTabMode) => void;
  handleSendOtp: (event: Event) => Promise<void>;
  handleVerifyOtp: (event: Event) => Promise<void>;
  handlePasswordSignIn: (event: Event) => Promise<void>;
  handleRequestResetOtp: (event: Event) => Promise<void>;
  handleConfirmResetPassword: (event: Event) => Promise<void>;
  handleRegister: (event: Event) => Promise<void>;
  handleSocialLogin: (provider: SocialAuthProvider) => Promise<void>;
}

function createIdentitySignals() {
  const [email, setEmail] = createSignal("");
  const [password, setPassword] = createSignal("");
  const [name, setName] = createSignal("");
  const [surname, setSurname] = createSignal("");
  const [phone, setPhone] = createSignal("");
  const [privacyAccepted, setPrivacyAccepted] = createSignal(false);

  return {
    email,
    setEmail,
    password,
    setPassword,
    name,
    setName,
    surname,
    setSurname,
    phone,
    setPhone,
    privacyAccepted,
    setPrivacyAccepted,
  };
}

function createAuthFlowSignals(initialMode: AuthTabMode) {
  const [mode, setMode] = createSignal<AuthTabMode>(initialMode);
  const [otpCode, setOtpCode] = createSignal("");
  const [otpSent, setOtpSent] = createSignal(false);
  const [forgotMode, setForgotMode] = createSignal(false);
  const [resetOtpSent, setResetOtpSent] = createSignal(false);
  const [resetOtpCode, setResetOtpCode] = createSignal("");
  const [newPassword, setNewPassword] = createSignal("");
  const [submitting, setSubmitting] = createSignal(false);
  const [errorMessage, setErrorMessage] = createSignal<string | null>(null);
  const [statusMessage, setStatusMessage] = createSignal<string | null>(null);
  const [showLegacyOtpShortcut, setShowLegacyOtpShortcut] = createSignal(false);

  const resetMessages = () => {
    setErrorMessage(null);
    setStatusMessage(null);
    setShowLegacyOtpShortcut(false);
  };

  const switchMode = (next: AuthTabMode) => {
    setMode(next);
    setForgotMode(false);
    setResetOtpSent(false);
    setOtpSent(false);
    resetMessages();
  };

  return {
    mode,
    otpCode,
    setOtpCode,
    otpSent,
    setOtpSent,
    forgotMode,
    setForgotMode,
    resetOtpSent,
    setResetOtpSent,
    resetOtpCode,
    setResetOtpCode,
    newPassword,
    setNewPassword,
    submitting,
    setSubmitting,
    errorMessage,
    setErrorMessage,
    statusMessage,
    setStatusMessage,
    showLegacyOtpShortcut,
    setShowLegacyOtpShortcut,
    resetMessages,
    switchMode,
  };
}

export function createAuthCardState(options: AuthCardStateOptions): AuthCardState {
  const { locale, t } = useLocale();
  const auth = useAuth();
  const identity = createIdentitySignals();
  const flow = createAuthFlowSignals(options.initialMode() ?? "otp");

  const submissionContext: AuthSubmissionContext = {
    auth,
    locale,
    t,
    redirectTarget: options.redirectTarget,
    onAuthenticated: options.onAuthenticated,
    ...identity,
    ...flow,
  };

  return {
    ...identity,
    ...flow,
    handleSendOtp: (event) => submitSendOtp(submissionContext, event),
    handleVerifyOtp: (event) => submitVerifyOtp(submissionContext, event),
    handlePasswordSignIn: (event) => submitPasswordSignIn(submissionContext, event),
    handleRequestResetOtp: (event) => submitRequestResetOtp(submissionContext, event),
    handleConfirmResetPassword: (event) => submitConfirmResetPassword(submissionContext, event),
    handleRegister: (event) => submitAccountRegistration(submissionContext, event),
    handleSocialLogin: (provider) => submitSocialLogin(submissionContext, provider),
  };
}
