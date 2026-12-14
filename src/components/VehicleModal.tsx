import { useState } from "react";
import { useTranslation } from "react-i18next";
import { listDef, type FieldDef } from "../lib/schemas";
import { errMsg, htcUpsert, roleCanWrite, type StoreCtx } from "../types/fleet-adapter";
import { CrudForm } from "./CrudForm";
import ModalDialog from "./ModalDialog";
import type { Row } from "./CrudTable";
import { btnGhost, btnPrimary } from "./ui";

export default function VehicleModal({ ctx, compteur, specs, lookupOptions, onClose, onChanged }: {
  ctx: StoreCtx; compteur: Row | null; specs: Row | null;
  lookupOptions?: (f: FieldDef) => { id: string; label: string }[];
  onClose: () => void; onChanged?: () => void;
}) {
  const { t } = useTranslation();
  const [tab, setTab] = useState<"compteur" | "specs">("specs");
  const [cVal, setCVal] = useState<Row>({ ...(compteur ?? {}), vehiculeSpecId: specs?.id ?? (compteur?.vehiculeSpecId as string | undefined) ?? null });
  const [sVal, setSVal] = useState<Row>({ ...(specs ?? {}) });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const canWrite = roleCanWrite(ctx.session?.role, "specs") && roleCanWrite(ctx.session?.role, "compteur");
  const isNew = !specs?.id && !compteur?.id;

  const save = async () => {
    setBusy(true); setError("");
    try {
      const specRow = { ...sVal };
      if (cVal.refId) specRow.refVehiculeCompteurId = cVal.refId;
      const savedSpec = await htcUpsert(ctx, "specs", specRow);
      const specId = String(savedSpec.id ?? specRow.id ?? specs?.id ?? "");
      const compRow = { ...cVal, vehiculeSpecId: specId || cVal.vehiculeSpecId };
      await htcUpsert(ctx, "compteur", compRow);
      onChanged?.(); onClose();
    } catch (e) { setError(errMsg(e)); } finally { setBusy(false); }
  };

  return (
    <ModalDialog wide onClose={onClose} title={`${isNew ? `+ ${t("common.add")}` : t("common.edit")} — ${t("fleet.unifiedTitle")}`}>
      {error && <div className="mb-3 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-950 dark:text-red-200" role="alert">{error}</div>}
      <div className="mb-4 flex flex-wrap gap-2">
        {(["specs", "compteur"] as const).map((k) => (
          <button key={k} type="button" onClick={() => setTab(k)}
            className={`rounded-lg px-3 py-1.5 text-sm focus-visible:ring-2 focus-visible:ring-accent ${tab === k ? "bg-accent text-white hover:bg-accent-dark" : "border border-border bg-card"}`}>
            {listDef(k).title}
          </button>
        ))}
      </div>
      {tab === "specs" ? (
        <CrudForm embedded hideFooter def={listDef("specs")} initial={sVal} onCancel={onClose} onSave={(v) => setSVal(v)} onChange={(v) => setSVal(v)} lookupOptions={lookupOptions} />
      ) : (
        <CrudForm embedded hideFooter def={listDef("compteur")} initial={cVal} onCancel={onClose} onSave={(v) => setCVal(v)} onChange={(v) => setCVal(v)} lookupOptions={lookupOptions} />
      )}
      <div className="mt-4 flex flex-wrap gap-2 border-t border-border pt-4">
        <button type="button" className={btnPrimary} disabled={!canWrite || busy} onClick={() => void save()}>{t("common.save")}</button>
        <button type="button" className={btnGhost} onClick={onClose}>{t("common.cancel")}</button>
        {!canWrite && <span className="text-xs text-muted">{t("common.readOnly")}</span>}
      </div>
      <p className="mt-2 text-xs text-muted">{t("fleet.unifiedHint")}</p>
    </ModalDialog>
  );
}
