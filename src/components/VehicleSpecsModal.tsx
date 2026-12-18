import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { AppReferentials } from "../types/fleet";
import { listDef, type FieldDef } from "../lib/schemas";
import { errMsg, fleetUpsert, roleCanWrite, type StoreCtx } from "../types/fleet-adapter";
import { CrudForm } from "./CrudForm";
import ModalDialog from "./ModalDialog";
import type { Row } from "./CrudTable";
/** Modale dédiée « Spécifications véhicule » (domaine specs uniquement). */
export default function VehicleSpecsModal({ ctx, specs, refs, lookupOptions, onClose, onSaved, existingRefs }: {
  ctx: StoreCtx; specs: Row | null; refs?: AppReferentials;
  lookupOptions?: (f: FieldDef) => { id: string; label: string }[];
  onClose: () => void; onSaved?: () => void;
  existingRefs?: Iterable<string>;
}) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const canWrite = roleCanWrite(ctx.session?.role, "specs");
  const isNew = !specs?.id;
  const save = async (v: Row) => {
    setBusy(true); setError("");
    try { await fleetUpsert(ctx, "specs", v); onSaved?.(); onClose(); }
    catch (e) { setError(errMsg(e)); } finally { setBusy(false); }
  };
  return (
    <ModalDialog wide onClose={onClose} title={`${isNew ? `+ ${t("add.specs")}` : `✏️ ${t("common.edit")}`} — ${t("fleet.specsTitle")}`}>
      {error && <div className="mb-3 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-950 dark:text-red-200" role="alert">{error}</div>}
      <CrudForm embedded def={listDef("specs", refs)} initial={{ ...(specs ?? {}) }} lookupOptions={lookupOptions} busy={busy} existingRefs={existingRefs}
        onCancel={onClose} onSave={(v) => void save(v)} />
      {!canWrite && <p className="mt-2 text-xs text-muted">{t("common.readOnly")}</p>}
      <p className="mt-2 text-xs text-muted">{t("fleet.specsHint")}</p>
    </ModalDialog>
  );
}
