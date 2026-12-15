import { useTranslation } from "react-i18next";
import type { Row } from "./CrudTable";
import { btnGhost, strVal } from "./ui";
import { cnilSuppressed } from "../lib/business";
import { CnilPanel } from "./VehicleFleet";
import InfoHelpButton from "./InfoHelpButton";

export default function SpecsDetail({ row, onClose }: { row: Row; onClose: () => void }) {
  const { t } = useTranslation();
  const item = (k: string, v: unknown, helpKey?: string) => <div key={k}><dt className="flex items-center gap-1.5 text-muted">{k}{helpKey && <InfoHelpButton helpKey={helpKey} />}</dt><dd>{strVal(v)}</dd></div>;
  return (
    <div className="rounded-2xl border border-border bg-card p-5 shadow">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="font-semibold">{strVal(row.immat ?? row.titre)} — {strVal(row.marque)}</h3>
        <button className={btnGhost} onClick={onClose}>{t("common.close")}</button>
      </div>
      <dl className="grid gap-2 text-sm sm:grid-cols-2">
        {item(t("fleet.category"), row.categorie)}{item(t("fleet.firstRegistered"), row.miseEnCirc)}
        {item(t("fleet.valueHt"), row.valeurHt, "valueHt")}{item(t("fleet.outlookAgenda"), row.agendaOutlook, "outlookAgenda")}
      </dl>
      <div className="mt-3"><CnilPanel spec={row as never} suppressed={cnilSuppressed(row as never)} /></div>
    </div>
  );
}
