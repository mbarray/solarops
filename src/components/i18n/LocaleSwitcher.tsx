"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/utils";
import { useLocale } from "@/components/i18n/LocaleProvider";
import type { Locale } from "@/lib/i18n/types";

export function LocaleSwitcher({
  className,
  compact = false,
}: {
  className?: string;
  compact?: boolean;
}) {
  const { locale, setLocale, messages } = useLocale();
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const options: { code: Locale; label: string; short: string }[] = [
    { code: "fr", label: messages.common.french, short: "FR" },
    { code: "en", label: messages.common.english, short: "EN" },
  ];

  function switchLocale(code: Locale) {
    if (code === locale) return;
    setLocale(code);
    startTransition(() => {
      router.refresh();
    });
  }

  return (
    <div
      className={cn(
        "inline-flex rounded-lg border border-slate-700 bg-slate-900/80 p-0.5",
        pending && "opacity-70",
        className,
      )}
      role="group"
      aria-label={messages.common.language}
    >
      {options.map(({ code, label, short }) => (
        <button
          key={code}
          type="button"
          onClick={() => switchLocale(code)}
          disabled={pending}
          title={label}
          className={cn(
            "rounded-md font-medium transition-colors",
            compact ? "px-1.5 py-1 text-[10px]" : "px-2.5 py-1 text-xs",
            locale === code
              ? "bg-amber-500/20 text-amber-300"
              : "text-slate-500 hover:text-slate-300",
          )}
        >
          {compact ? short : label}
        </button>
      ))}
    </div>
  );
}
