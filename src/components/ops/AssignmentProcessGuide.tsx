"use client";

import { useLocale } from "@/components/i18n/LocaleProvider";
import { ArrowRight } from "lucide-react";

export function AssignmentProcessGuide({
  variant,
}: {
  variant: "alerts" | "maintenance";
}) {
  const { messages } = useLocale();
  const a = messages.alerts;

  const steps =
    variant === "alerts"
      ? [a.processStep1, a.processStep2, a.processStep3]
      : [
          a.maintenanceProcessStep1,
          a.maintenanceProcessStep2,
          a.maintenanceProcessStep3,
        ];

  const title =
    variant === "alerts" ? a.processTitle : a.maintenanceProcessTitle;

  return (
    <section className="rounded-xl border border-amber-500/20 bg-amber-500/5 px-4 py-3">
      <p className="text-xs font-medium uppercase tracking-wide text-amber-200/90">
        {title}
      </p>
      <ol className="mt-2 flex flex-col gap-1.5 text-sm text-slate-300 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-2 sm:gap-y-1">
        {steps.map((step, index) => (
          <li key={step} className="flex items-start gap-2 sm:items-center">
            {index > 0 ? (
              <ArrowRight className="mt-0.5 hidden h-3.5 w-3.5 shrink-0 text-amber-500/70 sm:mt-0 sm:block" />
            ) : null}
            <span>
              <span className="me-1.5 inline-flex h-5 w-5 items-center justify-center rounded-full bg-amber-500/20 text-[11px] font-semibold text-amber-200">
                {index + 1}
              </span>
              {step}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
