import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { AppReferentials } from "../types/fleet";
import { listDef, type FieldDef } from "../lib/schemas";
import { errMsg, fleetUpsert, roleCanWrite, type StoreCtx } from "../types/fleet-adapter";
import { CrudForm } from "./CrudForm";
import ModalDialog from "./ModalDialog";
import type { Row } from "./CrudTable";

/** Modale dédiée « Compteur véhicule » (domaine compteur uniquement). */
export default function CompteurModal({ ctx, compteur, refs, lookupOptions, onClose, onSaved, existingRefs }: {
  ctx: StoreCtx; compteur: Row | null; refs?: AppReferentials;
  lookupOptions?: (f: FieldDef) => { id: string; label: string }[];
  onClose: () => void; onSaved?: () => void;
  existingRefs?: Iterable<string>;
}) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const canWrite = roleCanWrite(ctx.session?.role, "compteur");
  const isNew = !compteur?.id;
  const save = async (v: Row) => {
    setBusy(true); setError("");
    try { await fleetUpsert(ctx, "compteur", v); onSaved?.(); onClose(); }
    catch (e) { setError(errMsg(e)); } finally { setBusy(false); }
  };
  return (
    <ModalDialog wide onClose={onClose} title={`${isNew ? `+ ${t("add.compteur")}` : `✏️ ${t("common.edit")}`} — ${t("fleet.compteurTitle")}`}>
      {error && <div className="mb-3 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-950 dark:text-red-200" role="alert">{error}</div>}
      <CrudForm embedded def={listDef("compteur", refs)} initial={{ ...(compteur ?? {}) }} lookupOptions={lookupOptions} busy={busy} existingRefs={existingRefs}
        onCancel={onClose} onSave={(v) => void save(v)} />
      {!canWrite && <p className="mt-2 text-xs text-muted">{t("common.readOnly")}</p>}
      <p className="mt-2 text-xs text-muted">{t("fleet.compteurHint")}</p>
    </ModalDialog>
  );
}
