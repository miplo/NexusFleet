import { useState } from "react";
import { useTranslation } from "react-i18next";
import { listDef, type FieldDef } from "../lib/schemas";
import { errMsg, fleetUpsert, roleCanWrite, type StoreCtx } from "../types/fleet-adapter";
import { CrudForm } from "./CrudForm";
import ModalDialog from "./ModalDialog";
import type { Row } from "./CrudTable";
import { btnGhost, btnPrimary } from "./ui";

export default function VehicleModal({ ctx, compteur, specs, lookupOptions, onClose, onChanged, onSaved }: {
  ctx: StoreCtx; compteur: Row | null; specs: Row | null;
  lookupOptions?: (f: FieldDef) => { id: string; label: string }[];
  onClose: () => void; onChanged?: () => void; onSaved?: () => void;
}) {
  const { t } = useTranslation();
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
      const savedSpec = await fleetUpsert(ctx, "specs", specRow);
      const specId = String(savedSpec.id ?? specRow.id ?? specs?.id ?? "");
      const compRow = { ...cVal, vehiculeSpecId: specId || cVal.vehiculeSpecId };
      await fleetUpsert(ctx, "compteur", compRow);
      if (onSaved) onSaved(); else onChanged?.();
      onClose();
    } catch (e) { setError(errMsg(e)); } finally { setBusy(false); }
  };

  return (
    <ModalDialog wide onClose={onClose} title={`${isNew ? `+ ${t("common.add")}` : `✏️ ${t("common.edit")}`} — ${t("fleet.unifiedTitle")}`}>
      {error && <div className="mb-3 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-950 dark:text-red-200" role="alert">{error}</div>}
      <section className="space-y-3">
        <h4 className="font-semibold">{listDef("specs").title}</h4>
        <CrudForm embedded hideFooter def={listDef("specs")} initial={sVal} onCancel={onClose} onSave={(v) => setSVal(v)} onChange={(v) => setSVal(v)} lookupOptions={lookupOptions} />
      </section>
      <section className="mt-5 space-y-3 border-t border-border pt-4">
        <h4 className="font-semibold">{listDef("compteur").title}</h4>
        <CrudForm embedded hideFooter def={listDef("compteur")} initial={cVal} onCancel={onClose} onSave={(v) => setCVal(v)} onChange={(v) => setCVal(v)} lookupOptions={lookupOptions} />
      </section>
      <div className="mt-4 flex flex-wrap gap-2 border-t border-border pt-4">
        <button type="button" className={btnPrimary} disabled={!canWrite || busy} onClick={() => void save()}>{t("common.save")}</button>
        <button type="button" className={btnGhost} onClick={onClose}>{t("common.cancel")}</button>
        {!canWrite && <span className="text-xs text-muted">{t("common.readOnly")}</span>}
      </div>
      <p className="mt-2 text-xs text-muted">{t("fleet.unifiedHint")}</p>
    </ModalDialog>
  );
}
