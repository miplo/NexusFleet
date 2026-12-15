import { useTranslation } from "react-i18next";
import type { UnifiedVehicle } from "../types/fleet";
import InfoHelpButton from "./InfoHelpButton";

export function CnilPanel({ spec, suppressed }: { spec: UnifiedVehicle["specs"]; suppressed: boolean }) {
  const { t } = useTranslation();
  return (
    <div className="space-y-3 text-sm">
      <p className={`rounded-lg px-3 py-2 ${suppressed ? "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200" : "bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-100"}`} role="status">
        {suppressed ? t("cnil.suppressed") : t("cnil.visible")}
      </p>
      <dl className="grid gap-2 sm:grid-cols-2">
        <div><dt className="flex items-center gap-1.5 text-muted">{t("cnil.geoEnabled")}<InfoHelpButton helpKey="cnilOptOut" /></dt><dd>{spec?.cnilGeoEnabled === false ? t("common.no") : spec?.cnilGeoEnabled ? t("common.yes") : "—"}</dd></div>
        <div><dt className="flex items-center gap-1.5 text-muted">{t("cnil.serviceHours")}<InfoHelpButton helpKey="cnilOptOut" /></dt><dd>{spec?.serviceHoursStart ?? "—"} → {spec?.serviceHoursEnd ?? "—"}</dd></div>
        <div><dt className="flex items-center gap-1.5 text-muted">{t("cnil.obdId")}<InfoHelpButton helpKey="obdTelemetry" /></dt><dd>{spec?.obdDeviceId ?? "—"}</dd></div>
      </dl>
      <p className="text-xs text-muted">{suppressed ? t("cnil.maskedHint") : `${t("cnil.visibleHint")} ${spec?.immat ?? ""}`}</p>
    </div>
  );
}
