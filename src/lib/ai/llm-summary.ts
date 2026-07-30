import type { PreventiveMaintenanceReport } from "@/lib/ai/preventive-maintenance";

const OPENAI_URL = "https://api.openai.com/v1/chat/completions";

export async function enrichReportWithLlm(
  report: PreventiveMaintenanceReport,
  locale: "en" | "fr" = "fr",
): Promise<PreventiveMaintenanceReport> {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) return report;

  const systemFr =
    "Tu es ingénieur O&M solaire pour le parc PV d'Agadir, Maroc. Rédige 2 phrases concises pour les opérateurs : priorités de maintenance préventive. Pas de listes à puces.";
  const systemEn =
    "You are a solar O&M engineer for utility-scale PV in Morocco (Agadir region). Write 2 concise sentences for operators: fleet preventive maintenance priorities. No bullet lists.";

  const payload = {
    model: process.env.OPENAI_MODEL ?? "gpt-4o-mini",
    temperature: 0.3,
    max_tokens: 280,
    messages: [
      {
        role: "system",
        content: locale === "fr" ? systemFr : systemEn,
      },
      {
        role: "user",
        content: JSON.stringify({
          fleet_summary: report.fleet_summary,
          top_risks: report.stations
            .sort((a, b) => b.risk_score - a.risk_score)
            .slice(0, 5)
            .map((s) => ({
              name: s.station_name,
              score: s.risk_score,
              level: s.risk_level,
              top_rec: s.recommendations[0]?.title,
            })),
        }),
      },
    ],
  };

  try {
    const res = await fetch(OPENAI_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    if (!res.ok) return report;

    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = data.choices?.[0]?.message?.content?.trim();
    if (!text) return report;

    return {
      ...report,
      model: `${report.model}+llm`,
      fleet_summary: text,
    };
  } catch {
    return report;
  }
}
