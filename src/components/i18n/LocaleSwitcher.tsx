"use client";

import { cn } from "@/lib/utils";
import { useLocale } from "@/components/i18n/LocaleProvider";
import type { Locale } from "@/lib/i18n/types";

export function LocaleSwitcher({ className }: { className?: string }) {
  const { locale, setLocale, messages } = useLocale();

  const options: { code: Locale; label: string }[] = [
    { code: "fr", label: messages.common.french },
    { code: "en", label: messages.common.english },
  ];

  return (
    <div
      className={cn(
        "inline-flex rounded-lg border border-slate-700 bg-slate-900/80 p-0.5",
        className,
      )}
      role="group"
      aria-label={messages.common.language}
    >
      {options.map(({ code, label }) => (
        <button
          key={code}
          type="button"
          onClick={() => setLocale(code)}
          className={cn(
            "rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
            locale === code
              ? "bg-amber-500/20 text-amber-300"
              : "text-slate-500 hover:text-slate-300",
          )}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
