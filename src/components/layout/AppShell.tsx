import { Sidebar } from "@/components/layout/Sidebar";
import { PageHeader } from "@/components/layout/PageHeader";
import { requireUserForPath } from "@/lib/auth/session";

export async function AppShell({
  children,
  activePath,
  title,
  description,
  titleKey,
  descriptionKey,
  descriptionVars,
}: {
  children: React.ReactNode;
  activePath: string;
  /** Literal title when not using titleKey (e.g. station name). */
  title?: string;
  description?: string;
  /** Dot path into i18n messages, e.g. "pages.dashboardTitle". */
  titleKey?: string;
  descriptionKey?: string;
  descriptionVars?: Record<string, string | number>;
}) {
  const user = await requireUserForPath(activePath);

  return (
    <div className="flex min-h-dvh bg-slate-950 text-slate-100">
      <Sidebar activePath={activePath} user={user} />
      <main className="min-w-0 flex-1 overflow-auto pb-[env(safe-area-inset-bottom)]">
        <PageHeader
          title={title}
          description={description}
          titleKey={titleKey}
          descriptionKey={descriptionKey}
          descriptionVars={descriptionVars}
        />
        <div className="p-4 sm:p-8">{children}</div>
      </main>
    </div>
  );
}
