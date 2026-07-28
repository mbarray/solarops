import { Sidebar } from "@/components/layout/Sidebar";
import { requireUserForPath } from "@/lib/auth/session";

export async function AppShell({
  children,
  activePath,
  title,
  description,
}: {
  children: React.ReactNode;
  activePath: string;
  title: string;
  description?: string;
}) {
  const user = await requireUserForPath(activePath);

  return (
    <div className="flex min-h-screen bg-slate-950 text-slate-100">
      <Sidebar activePath={activePath} user={user} />
      <main className="flex-1 overflow-auto">
        <header className="border-b border-slate-800 bg-slate-950/80 px-8 py-6 backdrop-blur">
          <h1 className="text-2xl font-semibold tracking-tight text-white">
            {title}
          </h1>
          {description && (
            <p className="mt-1 text-sm text-slate-400">{description}</p>
          )}
        </header>
        <div className="p-8">{children}</div>
      </main>
    </div>
  );
}
