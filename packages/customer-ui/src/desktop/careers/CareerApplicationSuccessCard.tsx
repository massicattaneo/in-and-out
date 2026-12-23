import type { CareerApplicationResponse } from "@in-and-out/domain/careers";
import { Button } from "@in-and-out/ui";
import { COPY, useLocale } from "../i18n";
import { formatCvFileSize } from "./cvFileValidation";

export interface CareerApplicationSuccessCardProps {
  result: CareerApplicationResponse;
  onReset: () => void;
}

export function CareerApplicationSuccessCard(props: CareerApplicationSuccessCardProps) {
  const { t } = useLocale();

  return (
    <div class="rounded-3xl border border-black/8 bg-white p-8 text-center shadow-md md:p-10">
      <div class="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-[#d3edc4] text-2xl font-bold text-[#36671b]">
        ✓
      </div>
      <h2 class="font-display mt-5 text-2xl font-bold tracking-tight text-[#111111] uppercase md:text-3xl">
        {t(COPY.careers.successTitle)}
      </h2>
      <p class="mx-auto mt-2.5 max-w-md text-sm leading-relaxed text-[#555555]">
        {t(COPY.careers.successBody)}
      </p>

      <div class="mx-auto mt-6 max-w-md rounded-2xl border border-stone-200 bg-[#fafafa] p-4 text-left text-xs">
        <div class="flex items-center justify-between gap-3">
          <span class="text-[#7d7d7d]">{t(COPY.careers.nameLabel)}</span>
          <span class="font-semibold text-[#111111]">{props.result.name}</span>
        </div>
        <div class="mt-2 flex items-center justify-between gap-3">
          <span class="text-[#7d7d7d]">{t(COPY.careers.fileAttachedLabel)}</span>
          <span class="font-semibold text-[#36671b]">
            {props.result.fileName} ({formatCvFileSize(props.result.fileSize)})
          </span>
        </div>
      </div>

      <div class="mt-7">
        <Button variant="outline" onClick={() => props.onReset()}>
          {t(COPY.careers.sendAnother)}
        </Button>
      </div>
    </div>
  );
}
