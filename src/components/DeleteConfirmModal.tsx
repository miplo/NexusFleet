import { useTranslation } from "react-i18next";
import ModalDialog from "./ModalDialog";
import { btnGhost } from "./ui";

/** Modale de confirmation de suppression (fond flouté, suppression définitive et irréversible). */
export function DeleteConfirmModal({ label, busy, onCancel, onConfirm }: {
  label: string; busy?: boolean; onCancel: () => void; onConfirm: () => void;
}) {
  const { t } = useTranslation();
  return (
    <ModalDialog onClose={onCancel} title={t("common.confirmDeleteTitle")}>
      <div className="space-y-4">
        <p className="text-sm" role="alert">{t("common.confirmDeleteBody", { label })}</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="rounded-lg bg-red-600 px-4 py-2 text-sm font-bold text-white hover:bg-red-700 disabled:opacity-50"
            disabled={busy} onClick={onConfirm}>🗑 {t("common.confirmDeleteBtn")}</button>
          <button type="button" className={btnGhost} disabled={busy} onClick={onCancel}>{t("common.cancel")}</button>
        </div>
      </div>
    </ModalDialog>
  );
}
