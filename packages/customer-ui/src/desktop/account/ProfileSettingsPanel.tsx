import type { AuthSessionUser } from "@in-and-out/domain";
import { Button } from "@in-and-out/ui";
import { createEffect, createSignal, Show, type Accessor } from "solid-js";
import { useCustomerPlatform } from "../../CustomerHomePage";
import { useAuth } from "../authStore";
import { COPY, readPreferredLocale, useLocale, type Locale } from "../i18n";
import { useLocaleSwitch } from "../useLocaleSwitch";
import { buildUserSyncKey } from "./accountFormatting";

export interface ProfileSettingsPanelProps {
  user: Accessor<AuthSessionUser>;
  upcomingBookingsCount: Accessor<number>;
  onViewBookings: () => void;
  onOpenDeleteModal: () => void;
}

interface ProfileFormFieldsProps {
  profileName: Accessor<string>;
  setProfileName: (value: string) => void;
  profileSurname: Accessor<string>;
  setProfileSurname: (value: string) => void;
  profilePhone: Accessor<string>;
  setProfilePhone: (value: string) => void;
  profileLocale: Accessor<Locale>;
  setProfileLocale: (value: Locale) => void;
  bookReminder: Accessor<"email" | "push">;
  setBookReminder: (value: "email" | "push") => void;
  promotionsPref: Accessor<"email" | "push" | "none">;
  setPromotionsPref: (value: "email" | "push" | "none") => void;
}

function ProfileFormFields(props: ProfileFormFieldsProps) {
  const { t } = useLocale();

  return (
    <div class="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
      <div>
        <label
          for="profile-name"
          class="block text-xs font-semibold tracking-wide text-[#555555] uppercase"
        >
          {t(COPY.auth.nameLabel)}
        </label>
        <input
          id="profile-name"
          type="text"
          required
          value={props.profileName()}
          onInput={(e) => props.setProfileName(e.currentTarget.value)}
          class="mt-1.5 w-full rounded-xl border border-stone-300 px-4 py-2.5 text-sm text-[#111111] focus:border-[#56ab29] focus:outline-none"
        />
      </div>
      <div>
        <label
          for="profile-surname"
          class="block text-xs font-semibold tracking-wide text-[#555555] uppercase"
        >
          {t(COPY.auth.surnameLabel)}
        </label>
        <input
          id="profile-surname"
          type="text"
          value={props.profileSurname()}
          onInput={(e) => props.setProfileSurname(e.currentTarget.value)}
          class="mt-1.5 w-full rounded-xl border border-stone-300 px-4 py-2.5 text-sm text-[#111111] focus:border-[#56ab29] focus:outline-none"
        />
      </div>
      <div>
        <label
          for="profile-phone"
          class="block text-xs font-semibold tracking-wide text-[#555555] uppercase"
        >
          {t(COPY.auth.phoneLabel)}
        </label>
        <input
          id="profile-phone"
          type="tel"
          value={props.profilePhone()}
          onInput={(e) => props.setProfilePhone(e.currentTarget.value)}
          class="mt-1.5 w-full rounded-xl border border-stone-300 px-4 py-2.5 text-sm text-[#111111] focus:border-[#56ab29] focus:outline-none"
        />
      </div>
      <div>
        <label
          for="profile-locale"
          class="block text-xs font-semibold tracking-wide text-[#555555] uppercase"
        >
          {t(COPY.account.preferredLocaleLabel)}
        </label>
        <select
          id="profile-locale"
          value={props.profileLocale()}
          onChange={(e) => props.setProfileLocale(e.currentTarget.value === "en" ? "en" : "es")}
          class="mt-1.5 w-full rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-sm text-[#111111] focus:border-[#56ab29] focus:outline-none"
        >
          <option value="es">Español</option>
          <option value="en">English</option>
        </select>
      </div>
      <div>
        <label
          for="profile-reminder"
          class="block text-xs font-semibold tracking-wide text-[#555555] uppercase"
        >
          {t(COPY.account.bookReminderLabel)}
        </label>
        <select
          id="profile-reminder"
          value={props.bookReminder()}
          onChange={(e) =>
            props.setBookReminder(e.currentTarget.value === "push" ? "push" : "email")
          }
          class="mt-1.5 w-full rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-sm text-[#111111] focus:border-[#56ab29] focus:outline-none"
        >
          <option value="email">{t(COPY.account.channelEmail)}</option>
          <option value="push">{t(COPY.account.channelPush)}</option>
        </select>
      </div>
      <div>
        <label
          for="profile-promotions"
          class="block text-xs font-semibold tracking-wide text-[#555555] uppercase"
        >
          {t(COPY.account.promotionsLabel)}
        </label>
        <select
          id="profile-promotions"
          value={props.promotionsPref()}
          onChange={(e) => {
            const val = e.currentTarget.value;
            props.setPromotionsPref(val === "push" || val === "none" ? val : "email");
          }}
          class="mt-1.5 w-full rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-sm text-[#111111] focus:border-[#56ab29] focus:outline-none"
        >
          <option value="email">{t(COPY.account.channelEmail)}</option>
          <option value="push">{t(COPY.account.channelPush)}</option>
          <option value="none">{t(COPY.account.channelNone)}</option>
        </select>
      </div>
    </div>
  );
}

interface AccountDeletionCardProps {
  upcomingBookingsCount: Accessor<number>;
  onViewBookings: () => void;
  onOpenDeleteModal: () => void;
}

function AccountDeletionCard(props: AccountDeletionCardProps) {
  const { t } = useLocale();

  return (
    <div class="rounded-3xl border border-rose-200 bg-rose-50/40 p-4 shadow-xs sm:p-6 md:p-8">
      <h2 class="text-lg font-semibold text-rose-900">{t(COPY.account.deleteSectionTitle)}</h2>
      <p class="mt-2 max-w-3xl text-sm leading-relaxed text-[#555555]">
        {t(COPY.account.deleteSectionDesc)}
      </p>

      <Show when={props.upcomingBookingsCount() > 0}>
        <div class="mt-4 flex flex-col gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p class="font-semibold">{t(COPY.account.deleteBlockedUpcomingTitle)}</p>
            <p class="mt-1 opacity-90">{t(COPY.account.deleteBlockedUpcomingDesc)}</p>
          </div>
          <button
            type="button"
            onClick={() => props.onViewBookings()}
            class="shrink-0 cursor-pointer rounded-xl border border-amber-300 bg-white px-4 py-2 text-xs font-semibold text-amber-900 transition-colors hover:bg-amber-100"
          >
            {t(COPY.account.deleteViewBookingsCta)}
          </button>
        </div>
      </Show>

      <div class="mt-5 flex justify-end">
        <button
          type="button"
          disabled={props.upcomingBookingsCount() > 0}
          onClick={() => props.onOpenDeleteModal()}
          class="inline-flex cursor-pointer items-center justify-center rounded-xl border border-rose-300 bg-white px-5 py-2.5 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-600 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
        >
          {t(COPY.account.deleteOpenButton)}
        </button>
      </div>
    </div>
  );
}

export function ProfileSettingsPanel(props: ProfileSettingsPanelProps) {
  const { locale, t } = useLocale();
  const switchLocale = useLocaleSwitch();
  const auth = useAuth();
  const platform = useCustomerPlatform();

  const [profileName, setProfileName] = createSignal("");
  const [profileSurname, setProfileSurname] = createSignal("");
  const [profilePhone, setProfilePhone] = createSignal("");
  const [profileLocale, setProfileLocale] = createSignal<Locale>("es");
  const [bookReminder, setBookReminder] = createSignal<"email" | "push">("email");
  const [promotionsPref, setPromotionsPref] = createSignal<"email" | "push" | "none">("email");
  const [savingProfile, setSavingProfile] = createSignal(false);
  const [profileSaved, setProfileSaved] = createSignal(false);
  const [profileError, setProfileError] = createSignal<string | null>(null);

  createEffect(() => {
    const activeLocale = locale();
    const stored = readPreferredLocale();
    const userPref = props.user().preferredLocale;
    setProfileLocale(stored ?? userPref ?? activeLocale);
  });

  let syncedUserKey = "";
  createEffect(() => {
    const currentUser = props.user();
    const key = buildUserSyncKey(currentUser);
    if (key === syncedUserKey) return;
    syncedUserKey = key;
    setProfileName(currentUser.name);
    setProfileSurname(currentUser.surname ?? "");
    setProfilePhone(currentUser.phone ?? "");
    setBookReminder(currentUser.notifications?.bookReminder ?? "email");
    setPromotionsPref(currentUser.notifications?.promotions ?? "email");
  });

  const handleSaveProfile = async (event: Event) => {
    event.preventDefault();
    setProfileError(null);
    setProfileSaved(false);
    const client = platform().apiClient;
    if (!client) return;

    const cleanName = profileName().trim();
    if (!cleanName) {
      setProfileError(t(COPY.auth.errors.invalidName));
      return;
    }

    const nextLocale = profileLocale();
    setSavingProfile(true);
    try {
      const updated = await client.account.updateProfile.mutate({
        name: cleanName,
        surname: profileSurname().trim(),
        phone: profilePhone().trim(),
        preferredLocale: nextLocale,
        notifications: {
          bookReminder: bookReminder(),
          promotions: promotionsPref(),
        },
      });
      switchLocale(nextLocale);
      auth.setAuthenticatedUser(updated);
      setProfileSaved(true);
    } catch {
      setProfileError(t(COPY.auth.errors.generic));
    } finally {
      setSavingProfile(false);
    }
  };

  return (
    <div class="space-y-3 sm:space-y-6">
      <form
        onSubmit={handleSaveProfile}
        class="rounded-3xl border border-stone-200 bg-white p-4 shadow-xs sm:p-6 md:p-8"
      >
        <h2 class="text-lg font-semibold text-[#111111]">{t(COPY.account.profileTitle)}</h2>

        <Show when={profileError()}>
          {(err) => (
            <div class="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-800">
              {err()}
            </div>
          )}
        </Show>
        <Show when={profileSaved()}>
          <div class="mt-4 rounded-xl border border-[#d3edc4] bg-[#f5f9f2] px-4 py-2.5 text-xs text-[#36671b]">
            {t(COPY.account.profileSavedNotice)}
          </div>
        </Show>

        <ProfileFormFields
          profileName={profileName}
          setProfileName={setProfileName}
          profileSurname={profileSurname}
          setProfileSurname={setProfileSurname}
          profilePhone={profilePhone}
          setProfilePhone={setProfilePhone}
          profileLocale={profileLocale}
          setProfileLocale={setProfileLocale}
          bookReminder={bookReminder}
          setBookReminder={setBookReminder}
          promotionsPref={promotionsPref}
          setPromotionsPref={setPromotionsPref}
        />

        <div class="mt-6 flex justify-end">
          <Button
            variant="brand"
            type="submit"
            disabled={savingProfile()}
            class="px-6 py-2.5 font-semibold"
          >
            {t(COPY.account.saveProfileButton)}
          </Button>
        </div>
      </form>

      <Show when={props.user().role === "customer"}>
        <AccountDeletionCard
          upcomingBookingsCount={props.upcomingBookingsCount}
          onViewBookings={props.onViewBookings}
          onOpenDeleteModal={props.onOpenDeleteModal}
        />
      </Show>
    </div>
  );
}
