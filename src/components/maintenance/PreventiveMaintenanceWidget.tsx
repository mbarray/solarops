import { getLatestPreventiveReport } from "@/lib/db/queries";
import { isReportStale } from "@/lib/ai/run-preventive-scan";
import { localizePreventiveReport } from "@/lib/ai/localize-report";
import { getServerLocale } from "@/lib/i18n/server";
import { PreventiveMaintenanceWidgetView } from "@/components/maintenance/PreventiveMaintenanceWidgetView";

export async function PreventiveMaintenanceWidget() {
  const locale = await getServerLocale();
  const raw = await getLatestPreventiveReport();
  const report = raw ? localizePreventiveReport(raw, locale) : null;

  return (
    <PreventiveMaintenanceWidgetView
      report={report}
      stale={report ? isReportStale(report.generated_at) : false}
    />
  );
}
