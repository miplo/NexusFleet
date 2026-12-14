import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { errMsg, getReadmeContent } from "../lib/api";
import { markdownToHtml } from "../lib/markdown";
import ModalDialog from "./ModalDialog";
import { btnGhost, btnPrimary } from "./ui";

/**
 * Modale d'aide « ? » : affiche le README.md complet et formaté,
 * embarqué côté Rust via include_str! (commande get_readme_content).
 * Flou d'arrière-plan (ModalDialog), fermeture Échap / clic extérieur / ✕.
 */
export default function ReadmeModal({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const [html, setHtml] = useState("");
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    getReadmeContent()
      .then((md) => { if (alive) setHtml(markdownToHtml(md)); })
      .catch((e) => { if (alive) setError(errMsg(e)); });
    return () => { alive = false; };
  }, []);

  const copy = async () => {
    try {
      const md = await getReadmeContent();
      await navigator.clipboard.writeText(md);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  const title = (
    <span className="flex flex-wrap items-center gap-2">
      <span>{t("help.title")}</span>
      <button type="button" className={btnGhost} onClick={() => void copy()}>
        {copied ? t("help.copied") : t("help.copy")}
      </button>
    </span>
  );

  return (
    <ModalDialog wide onClose={onClose} title={title}>
      {error ? (
        <p className="text-sm text-red-600 dark:text-red-300" role="alert">{error}</p>
      ) : html ? (
        <div
          className="readme-md text-sm leading-relaxed [&_h1]:mb-2 [&_h1]:text-2xl [&_h1]:font-bold [&_h2]:mb-2 [&_h2]:mt-5 [&_h2]:text-lg [&_h2]:font-semibold [&_h3]:mb-1 [&_h3]:mt-4 [&_h3]:font-semibold [&_h4]:mb-1 [&_h4]:mt-3 [&_h4]:font-semibold [&_h5]:mb-1 [&_h5]:mt-3 [&_h5]:font-semibold [&_h6]:mb-1 [&_h6]:mt-3 [&_h6]:font-semibold [&_li]:my-0.5 [&_ol]:my-2 [&_ol]:list-decimal [&_ol]:pl-6 [&_p]:my-2 [&_pre]:my-3 [&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:bg-surface [&_pre]:p-3 [&_pre]:font-mono [&_pre]:text-xs [&_table]:my-3 [&_table]:w-full [&_table]:border-collapse [&_td]:border [&_td]:border-border [&_td]:px-2 [&_td]:py-1 [&_th]:border [&_th]:border-border [&_th]:bg-surface [&_th]:px-2 [&_th]:py-1 [&_th]:text-left [&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-6"
          dangerouslySetInnerHTML={{ __html: html }}
        />
      ) : (
        <p className="text-sm text-muted">{t("common.loading")}</p>
      )}
      <div className="mt-4 border-t border-border pt-4">
        <button type="button" className={btnPrimary} onClick={onClose}>{t("common.close")}</button>
      </div>
    </ModalDialog>
  );
}
