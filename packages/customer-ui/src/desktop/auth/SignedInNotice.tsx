import { Button } from "@in-and-out/ui";
import { useAuth } from "../authStore";
import { COPY, useLocale } from "../i18n";
import { getAccountBasePath } from "../treatmentHelpers";

export function SignedInNotice() {
  const { locale, t } = useLocale();
  const auth = useAuth();

  return (
    <div class="space-y-5 py-4 text-center">
      <div class="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#d3edc4] text-lg font-bold text-[#36671b]">
        ✓
      </div>
      <div>
        <h2 class="text-xl font-semibold text-[#111111]">{t(COPY.auth.alreadySignedInTitle)}</h2>
        <p class="mt-1 text-sm text-[#7d7d7d]">
          {auth.user()?.name} · {auth.user()?.email}
        </p>
      </div>
      <div class="flex flex-col gap-3 sm:flex-row sm:justify-center">
        <a
          href={getAccountBasePath(locale())}
          class="inline-flex items-center justify-center rounded-xl bg-[#56ab29] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#36671b]"
        >
          {t(COPY.auth.goToAccount)}
        </a>
        <Button
          variant="outline"
          onClick={() => {
            void auth.signOut();
          }}
        >
          {t(COPY.auth.signOut)}
        </Button>
      </div>
    </div>
  );
}
