"use client";

import { useLocale } from "@/components/i18n/LocaleProvider";
import { interpolate } from "@/lib/i18n/format";
import type { VisualizationMessages } from "@/lib/i18n/types";

type MessagePath = string;

function resolvePath(
  messages: VisualizationMessages,
  path: MessagePath,
): string | undefined {
  const parts = path.split(".");
  let current: unknown = messages;
  for (const part of parts) {
    if (current == null || typeof current !== "object") return undefined;
    current = (current as Record<string, unknown>)[part];
  }
  return typeof current === "string" ? current : undefined;
}

/**
 * Page title/description that tracks the client locale switcher.
 * Server-rendered AppShell strings stay FR when the user picks EN otherwise.
 */
export function PageHeader({
  title,
  description,
  titleKey,
  descriptionKey,
  descriptionVars,
}: {
  /** Literal title (e.g. station name). Used when titleKey is absent. */
  title?: string;
  description?: string;
  /** Dot path into messages, e.g. "pages.dashboardTitle". */
  titleKey?: MessagePath;
  descriptionKey?: MessagePath;
  descriptionVars?: Record<string, string | number>;
}) {
  const { messages } = useLocale();

  const resolvedTitle =
    (titleKey ? resolvePath(messages, titleKey) : undefined) ?? title ?? "";

  let resolvedDescription =
    (descriptionKey ? resolvePath(messages, descriptionKey) : undefined) ??
    description;
  if (resolvedDescription && descriptionVars) {
    resolvedDescription = interpolate(resolvedDescription, descriptionVars);
  }

  return (
    <header className="border-b border-slate-800 bg-slate-950/80 px-4 py-4 backdrop-blur sm:px-8 sm:py-6">
      <h1 className="text-xl font-semibold tracking-tight text-white sm:text-2xl">
        {resolvedTitle}
      </h1>
      {resolvedDescription ? (
        <p className="mt-1 text-sm text-slate-400">{resolvedDescription}</p>
      ) : null}
    </header>
  );
}
