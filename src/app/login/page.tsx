"use client";

import { useRouter } from "next/navigation";
import { useState, FormEvent } from "react";
import { AlbarrayLogo } from "@/components/brand/AlbarrayLogo";
import { LocaleSwitcher } from "@/components/i18n/LocaleSwitcher";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { PasswordField } from "@/components/ui/PasswordField";

export default function LoginPage() {
  const router = useRouter();
  const { messages } = useLocale();
  const auth = messages.auth;

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        const apiError =
          typeof data?.error === "string" ? data.error : undefined;
        if (apiError === "Invalid credentials") {
          setError(auth.invalidCredentials);
        } else {
          setError(auth.loginFailed);
        }
        return;
      }

      router.push("/map");
      router.refresh();
    } catch {
      setError(auth.loginFailed);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-950 px-4">
      <div className="w-full max-w-md">
        <div className="mb-6 flex justify-end">
          <LocaleSwitcher />
        </div>
        <div className="mb-8 text-center">
          <div className="flex justify-center">
            <AlbarrayLogo size="lg" />
          </div>
          <h1 className="mt-4 text-2xl font-semibold text-white">SolarOps</h1>
          <p className="mt-1 text-sm text-slate-400">{auth.signInContinue}</p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-slate-800 bg-slate-900/50 p-6 ring-1 ring-slate-800/50"
        >
          {error && (
            <p className="mb-4 rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-400 ring-1 ring-red-500/20">
              {error}
            </p>
          )}

          <label className="block text-sm text-slate-400">
            {auth.email}
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-white outline-none focus:border-amber-500/50 focus:ring-1 focus:ring-amber-500/30"
              required
            />
          </label>

          <PasswordField
            className="mt-4"
            label={auth.password}
            name="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            required
          />

          <button
            type="submit"
            disabled={loading}
            className="mt-6 w-full rounded-lg bg-amber-600 py-2.5 text-sm font-medium text-white transition-colors hover:bg-amber-500 disabled:opacity-50"
          >
            {loading ? auth.signingIn : auth.signIn}
          </button>
        </form>
      </div>
    </div>
  );
}
