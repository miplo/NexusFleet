import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { adminCreateUser, adminDeleteUser, adminListUsers, adminResetUserPassword, adminUpdateUser, errMsg, type Role, type User } from "../lib/api";
import { adminCtx, getAppReferentials, normalizeRole, roleCanWrite, saveAppReferentials, type StoreCtx } from "../types/fleet-adapter";
import type { AppReferentials } from "../types/fleet";
import { DEFAULT_APP_REFERENTIALS } from "../lib/schemas";
import ModalDialog from "./ModalDialog";
import { btnAdd, btnGhost, selectedRowClass } from "./ui";
import { BulkDeleteBar, RowCheckbox, SelectAllCheckbox } from "./BulkSelection";
import { BulkDeleteConfirmModal } from "./DeleteConfirmModal";
import { SortableColumnHeader, sortByKey, type SortState } from "./Sortable";
import { nextSortState } from "../lib/tableSort";
import TablePagination, { loadPageSize, type PageSize } from "./TablePagination";
import { OrganizationView } from "./ExtraViews";
import EscalationSettingsPanel from "./EscalationSettingsPanel";
import InfoHelpButton from "./InfoHelpButton";
import UpdateModal from "./UpdateModal";
import { loadAppVersion, silentCheckForUpdate, useAppVersion } from "../lib/updater";
import type { Update } from "@tauri-apps/plugin-updater";

/** Onglets Administration : utilisateurs (défaut), organisation, à propos & mises à jour (V1.0.2). */
export type AdminTab = "users" | "organisation" | "referentials" | "about";

/**
 * V1.0.2 — Panneau « À propos & Mises à jour » (Administration) : version installée,
 * bouton « Vérifier les mises à jour » (pastille + modale floutée si disponible),
 * sauvegarde automatique du coffre local avant installation.
 */
function AboutUpdatesPanel({ ctx }: { ctx: StoreCtx }) {
  const installedVersion = useAppVersion();
  const { t } = useTranslation();
  const [checking, setChecking] = useState(false);
  const [availableUpdate, setAvailableUpdate] = useState<Update | null>(null);
  const [showUpdateModal, setShowUpdateModal] = useState(false);
  const [notice, setNotice] = useState("");

  const handleCheck = async () => {
    setChecking(true);
    setNotice("");
    try {
      const { update, error } = await silentCheckForUpdate();
      if (update) {
        setAvailableUpdate(update);
        setShowUpdateModal(true);
      } else {
        setNotice(error ? t("updater.checkingFailed") : t("updater.upToDate", { version: await loadAppVersion() }));
      }
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="space-y-4 rounded-2xl border border-border bg-card p-5 shadow">
      <div>
        <h2 className="flex items-center gap-1.5 text-lg font-semibold">
          {t("updater.aboutTitle")}<InfoHelpButton helpKey="autoUpdate" />
        </h2>
        <p className="mt-1 flex flex-wrap items-center gap-1.5 text-sm text-muted">
          <span>{t("updater.aboutHint")}</span><InfoHelpButton helpKey="autoUpdate" />
        </p>
      </div>
      <p className="text-sm">{t("updater.installedVersion", { version: installedVersion })}</p>
      {availableUpdate && (
        <p className="text-sm font-semibold text-amber-700 dark:text-amber-300" role="status">
          {t("updater.available", { version: availableUpdate.version })}
        </p>
      )}
      {notice && <p className="text-sm" role="status">{notice}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" className={btnAdd} disabled={checking} onClick={() => void handleCheck()}>
          {checking ? t("updater.checking") : t("updater.check")}
        </button>
        {availableUpdate && (
          <button type="button" className={btnGhost} onClick={() => setShowUpdateModal(true)}>
            {t("updater.available", { version: availableUpdate.version })}
          </button>
        )}
      </div>
      {showUpdateModal && availableUpdate && (
        <UpdateModal update={availableUpdate} mode={ctx.mode} onClose={() => setShowUpdateModal(false)} />
      )}
    </div>
  );
}

type ReferentialKey = keyof AppReferentials;
const REFERENTIAL_KEYS: ReferentialKey[] = ["sitesRattachement", "parkings", "services", "budgets", "typesCarburant", "typesControle", "statutsDossier", "typesCarteCarburant", "statutsAgent", "categoriesUtilisationAgent"];
const referentialText = (refs: AppReferentials): Record<ReferentialKey, string> => ({
  sitesRattachement: refs.sitesRattachement.join("\n"),
  parkings: refs.parkings.join("\n"),
  services: refs.services.join("\n"),
  budgets: refs.budgets.join("\n"),
  typesCarburant: refs.typesCarburant.join("\n"),
  typesControle: refs.typesControle.join("\n"),
  statutsDossier: refs.statutsDossier.join("\n"),
  typesCarteCarburant: refs.typesCarteCarburant.join("\n"),
  statutsAgent: refs.statutsAgent.join("\n"),
  categoriesUtilisationAgent: refs.categoriesUtilisationAgent.join("\n"),
});
const referentialLines = (text: string): string[] => text.split(/\r?\n/).map((v) => v.trim()).filter(Boolean);

function ReferentialsPanel({ ctx }: { ctx: StoreCtx }) {
  const { t } = useTranslation();
  const [refs, setRefs] = useState<AppReferentials>(DEFAULT_APP_REFERENTIALS);
  const [drafts, setDrafts] = useState<Record<ReferentialKey, string>>(referentialText(DEFAULT_APP_REFERENTIALS));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const readOnly = !roleCanWrite(ctx.session?.role, "appSettings");

  useEffect(() => {
    let cancelled = false;
    getAppReferentials({ mode: ctx.mode, profile: ctx.profile, session: ctx.session }).then((c) => {
      if (cancelled) return;
      setRefs(c);
      setDrafts(referentialText(c));
    }).catch((e) => setError(errMsg(e)));
    return () => { cancelled = true; };
  }, [ctx.mode, ctx.profile, ctx.session]);

  const save = async () => {
    setBusy(true); setError(""); setNotice("");
    try {
      const next: AppReferentials = {
        sitesRattachement: referentialLines(drafts.sitesRattachement),
        parkings: referentialLines(drafts.parkings),
        services: referentialLines(drafts.services),
        budgets: referentialLines(drafts.budgets),
        typesCarburant: referentialLines(drafts.typesCarburant),
        typesControle: referentialLines(drafts.typesControle),
        statutsDossier: referentialLines(drafts.statutsDossier),
        typesCarteCarburant: referentialLines(drafts.typesCarteCarburant),
        statutsAgent: referentialLines(drafts.statutsAgent),
        categoriesUtilisationAgent: referentialLines(drafts.categoriesUtilisationAgent),
      };
      const saved = await saveAppReferentials(ctx, next);
      setRefs(saved); setDrafts(referentialText(saved)); setNotice(t("referentials.saved"));
    } catch (e) { setError(errMsg(e)); } finally { setBusy(false); }
  };

  return (
    <div className="space-y-4 rounded-2xl border border-border bg-card p-5 shadow">
      <div>
        <h2 className="text-lg font-semibold">{t("referentials.tab")}</h2>
        <p className="mt-1 text-sm text-muted">{t("referentials.hint")}</p>
      </div>
      {error && <div className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-950 dark:text-red-200" role="alert">{error}</div>}
      {notice && <div className="rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200" role="status">{notice}</div>}
      <div className="grid gap-4 sm:grid-cols-2">
        {REFERENTIAL_KEYS.map((key) => (
          <label key={key} className="block text-sm">
            <span className="mb-1 block font-medium">{t(`referentials.${key}`)}</span>
            <textarea className="min-h-28 w-full rounded-lg border border-border bg-card px-3 py-2 text-sm" value={drafts[key]} disabled={readOnly || busy}
              onChange={(e) => setDrafts((p) => ({ ...p, [key]: e.target.value }))} />
          </label>
        ))}
      </div>
      <p className="text-xs text-muted">{t("referentials.entryHint")}</p>
      {readOnly && <p className="text-xs text-muted">{t("escalation.readOnlyHint")}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" className={btnAdd} disabled={readOnly || busy} onClick={() => void save()}>{t("common.save")}</button>
        <button type="button" className={btnGhost} disabled={busy} onClick={() => setDrafts(referentialText(refs))}>{t("common.cancel")}</button>
      </div>
    </div>
  );
}

const ROLES: Role[] = ["Admin", "FleetManager", "Direction", "FieldAgent"];
const cls = "w-full rounded-lg border border-border bg-card px-3 py-2 text-sm";
const roleBadge: Record<Role, string> = {
  Admin: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200",
  FleetManager: "bg-[#62a6a7]/15 text-[#2f6b6c] dark:text-[#9fd4d4]",
  Direction: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200",
  FieldAgent: "bg-slate-200 text-slate-700 dark:text-slate-200",
};

interface UserFormState { username: string; displayName: string; role: Role; email: string; isActive: boolean; password: string }
const emptyForm = (): UserFormState => ({ username: "", displayName: "", role: "FieldAgent", email: "", isActive: true, password: "" });

/**
 * V0.4.3 : champs utilisateur déclarés au niveau racine du module (jamais dans
 * Administration), à identité de composant stable — aucun remontage à la frappe,
 * focus et saisie continue préservés dans « + Nouvel utilisateur » et « Modifier ».
 */
function UserFields({ form, onChange, selfLocked, withPassword }: {
  form: UserFormState; onChange: (v: UserFormState) => void; selfLocked: boolean; withPassword: boolean;
}) {
  const { t } = useTranslation();
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="text-sm">{t("admin.displayName")}<input className={cls} value={form.displayName} onChange={(e) => onChange({ ...form, displayName: e.target.value })} /></label>
      <label className="text-sm">{t("admin.usernameEmail")}<input className={cls} value={form.username} onChange={(e) => onChange({ ...form, username: e.target.value })} /></label>
      <label className="text-sm"><span className="flex items-center gap-1.5">{t("admin.role")}<InfoHelpButton helpKey="rbacRoles" /></span><select className={cls} value={form.role} disabled={selfLocked} onChange={(e) => onChange({ ...form, role: e.target.value as Role })}>
        {ROLES.map((r) => <option key={r} value={r}>{t(`roles.${r}`)}</option>)}
      </select></label>
      <label className="text-sm">{t("admin.status")}<select className={cls} value={form.isActive ? "active" : "inactive"} disabled={selfLocked} onChange={(e) => onChange({ ...form, isActive: e.target.value === "active" })}>
        <option value="active">{t("admin.active")}</option><option value="inactive">{t("admin.disabled")}</option>
      </select></label>
      <label className="text-sm sm:col-span-2">{t("admin.email")}<input className={cls} value={form.email} onChange={(e) => onChange({ ...form, email: e.target.value })} /></label>
      {withPassword && <label className="text-sm sm:col-span-2">{t("admin.password")}<input type="password" className={cls} value={form.password} onChange={(e) => onChange({ ...form, password: e.target.value })} autoComplete="new-password" /></label>}
    </div>
  );
}

export default function Administration({ ctx, initialTab }: { ctx: StoreCtx; initialTab?: AdminTab }) {
  const { t } = useTranslation();
  // V0.4.2 : page Administration à deux onglets — Utilisateurs & Droits (RBAC) / Organisation & Identité.
  // V1.0.2 : troisième onglet « À propos & Mises à jour » (auto-updater signé).
  const [adminTab, setAdminTab] = useState<AdminTab>(initialTab ?? "users");
  useEffect(() => { if (initialTab) setAdminTab(initialTab); }, [initialTab]);
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  // V0.4.1 : rafraîchissement silencieux — les lignes restent affichées (plus de clignotement du tableau).
  const [refreshing, setRefreshing] = useState(false);
  const hasLoadedRef = useRef(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  // V0.3.9 — tri chevrons des utilisateurs.
  const [sort, setSort] = useState<SortState | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSize>(() => loadPageSize("administration-users"));
  const onPageSizeChange = useCallback((size: PageSize) => { setPageSize(size); setPage(1); }, []);
  const onSort = (key: string) => setSort((cur) => nextSortState(cur, key));
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState<UserFormState>(emptyForm());
  const [editing, setEditing] = useState<User | null>(null);
  const [editForm, setEditForm] = useState<UserFormState>(emptyForm());
  const [pwTarget, setPwTarget] = useState<User | null>(null);
  const [pwValue, setPwValue] = useState("");
  const [pwConfirm, setPwConfirm] = useState("");
  const [toDelete, setToDelete] = useState<User | null>(null);
  const [busy, setBusy] = useState(false);
  // V1.1.1 — sélection multiple utilisateurs (compte connecté jamais sélectionnable).
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkOpen, setBulkOpen] = useState(false);

  const actorId = ctx.session?.userId ?? "";
  const actorRole = normalizeRole(ctx.session?.role) ?? ctx.session?.role ?? null;
  const actorUsername = ctx.session?.username ?? null;
  const adminMode = ctx.mode;
  const adminProfile = ctx.profile;
  const isSelf = (u: User) => u.id === actorId && actorId !== "";
  // V0.4.1 : dépendances primitives uniquement (jamais l'objet ctx, recréé à chaque rendu d'App en V0.4.0)
  // → load/useEffect stables, aucun rechargement en boucle. Chargement initial à l'ouverture de la vue
  // Administration puis rafraîchissements silencieux après chaque mutation CRUD (create/edit/password/delete).
  const load = useCallback(async () => {
    const silent = hasLoadedRef.current;
    if (silent) setRefreshing(true); else setLoading(true);
    try { setUsers(await adminListUsers({ mode: adminMode, profile: adminProfile, actorId: actorId || null, actorRole, actorUsername })); setError(""); }
    catch (e) { setError(errMsg(e)); }
    finally { hasLoadedRef.current = true; setLoading(false); setRefreshing(false); }
  }, [adminMode, adminProfile, actorId, actorRole, actorUsername]);
  useEffect(() => { void load(); }, [load]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = users.filter((u) => {
      if (roleFilter && normalizeRole(u.role) !== roleFilter) return false;
      if (statusFilter === "active" && !u.isActive) return false;
      if (statusFilter === "inactive" && u.isActive) return false;
      if (!q) return true;
      const roleLabel = t(`roles.${normalizeRole(u.role) ?? u.role}`).toLowerCase();
      return [u.displayName, u.username, u.email ?? "", roleLabel, u.isActive ? t("admin.active").toLowerCase() : t("admin.disabled").toLowerCase()]
        .some((s) => s.toLowerCase().includes(q));
    });
    // V0.3.9 : tri sur les libellés affichés (rôle traduit, statut traduit).
    const withLabels = filtered.map((u) => ({
      u,
      __displayName: u.displayName,
      __username: u.username,
      __roleLabel: t(`roles.${normalizeRole(u.role) ?? u.role}`),
      __statusLabel: u.isActive ? t("admin.active") : t("admin.disabled"),
    }));
    return sortByKey(withLabels, sort, undefined).map((w) => w.u);
  }, [users, search, roleFilter, statusFilter, t, sort]);
  const pageRows = visible.slice((page - 1) * pageSize, page * pageSize);
  useEffect(() => { setPage(1); }, [search, roleFilter, statusFilter, sort]);

  const activeAdminCount = users.filter((u) => normalizeRole(u.role) === "Admin" && u.isActive).length;
  const isLastActiveAdmin = (u: User) => normalizeRole(u.role) === "Admin" && u.isActive && activeAdminCount <= 1;
  const roleKey = (r: Role | string) => `roles.${normalizeRole(r) ?? r}`;
  // V1.1.1 — sélection des lignes visibles affichées (sauf soi-même) ; reset sur filtres/recherche.
  const visibleIds = pageRows.filter((u) => !isSelf(u)).map((u) => u.id);
  const allSel = visibleIds.length > 0 && visibleIds.every((id) => selectedIds.has(id));
  const someSel = visibleIds.some((id) => selectedIds.has(id));
  const toggleAll = (checked: boolean) => setSelectedIds((p) => { const n = new Set(p); for (const id of visibleIds) { if (checked) n.add(id); else n.delete(id); } return n; });
  const toggleOne = (id: string, checked: boolean) => setSelectedIds((p) => { const n = new Set(p); if (checked) n.add(id); else n.delete(id); return n; });
  useEffect(() => { setSelectedIds(new Set()); setBulkOpen(false); }, [search, roleFilter, statusFilter]);
  const selectedUsers = users.filter((u) => selectedIds.has(u.id) && !isSelf(u));
  const confirmBulkDelete = async () => {
    if (selectedUsers.some((u) => isLastActiveAdmin(u)) && activeAdminCount - selectedUsers.filter((u) => normalizeRole(u.role) === "Admin" && u.isActive).length <= 0) {
      setError(t("admin.lastAdminProtected")); return;
    }
    // Suppressions séquentielles : un échec partiel (ex. garde Rust « dernier admin »)
    // interrompt le lot — on recharge quand même pour refléter l'état réel, on ferme
    // la modale et on conserve la sélection pour reprise manuelle.
    const snapshot = selectedUsers;
    setBusy(true); setError("");
    try {
      for (const u of snapshot) await adminDeleteUser(adminCtx(ctx), u.id);
      setBulkOpen(false); setSelectedIds(new Set());
      setNotice(t("bulk.deleted", { count: snapshot.length }));
    } catch (e) { setError(errMsg(e)); setBulkOpen(false); }
    finally { setBusy(false); await load(); }
  };

  const submitCreate = async () => {
    if (!form.username.trim() || !form.displayName.trim()) { setError(t("admin.requiredFields")); return; }
    setBusy(true); setError("");
    try {
      await adminCreateUser(adminCtx(ctx), {
        username: form.username.trim(), displayName: form.displayName.trim(), role: form.role,
        email: form.email.trim() ? form.email.trim() : null, isActive: form.isActive,
        password: form.password || undefined,
      });
      setCreating(false); setForm(emptyForm()); setNotice(t("common.saved"));
      await load();
    } catch (e) { setError(errMsg(e)); } finally { setBusy(false); }
  };

  const openEdit = (u: User) => {
    setEditing(u);
    setEditForm({ username: u.username, displayName: u.displayName, role: (normalizeRole(u.role) ?? u.role) as Role, email: u.email ?? "", isActive: u.isActive, password: "" });
    setError("");
  };

  const submitEdit = async () => {
    if (!editing) return;
    if (!editForm.username.trim() || !editForm.displayName.trim()) { setError(t("admin.requiredFields")); return; }
    if (isSelf(editing) && editForm.role !== "Admin") { setError(t("admin.selfDemote")); return; }
    if (isSelf(editing) && !editForm.isActive) { setError(t("admin.selfDeactivate")); return; }
    if (isLastActiveAdmin(editing) && (editForm.role !== "Admin" || !editForm.isActive)) { setError(t("admin.lastAdminProtected")); return; }
    setBusy(true); setError("");
    try {
      await adminUpdateUser(adminCtx(ctx), {
        id: editing.id, username: editForm.username.trim(), displayName: editForm.displayName.trim(),
        role: editForm.role, email: editForm.email.trim() ? editForm.email.trim() : null, isActive: editForm.isActive,
      });
      setEditing(null); setNotice(t("common.saved"));
      await load();
    } catch (e) { setError(errMsg(e)); } finally { setBusy(false); }
  };

  const submitPassword = async () => {
    if (!pwTarget) return;
    if (!pwValue) { setError(t("admin.passwordRequired")); return; }
    if (pwValue !== pwConfirm) { setError(t("admin.passwordMismatch")); return; }
    setBusy(true); setError("");
    try {
      await adminResetUserPassword(adminCtx(ctx), pwTarget.id, pwValue);
      setPwTarget(null); setPwValue(""); setPwConfirm(""); setNotice(t("admin.passwordResetDone"));
      await load();
    } catch (e) { setError(errMsg(e)); } finally { setBusy(false); }
  };

  const confirmDelete = async () => {
    if (!toDelete) return;
    if (isSelf(toDelete)) { setError(t("admin.selfDelete")); return; }
    if (isLastActiveAdmin(toDelete)) { setError(t("admin.lastAdminProtected")); return; }
    setBusy(true); setError("");
    try {
      await adminDeleteUser(adminCtx(ctx), toDelete.id);
      setToDelete(null); setNotice(t("common.deleted"));
      await load();
    } catch (e) { setError(errMsg(e)); } finally { setBusy(false); }
  };

  // V0.4.3 : onClose stables (useCallback) — plus aucune identité neuve à chaque frappe,
  // en complément du ref interne de ModalDialog (voir ModalDialog.tsx).
  const closeCreate = useCallback(() => setCreating(false), []);
  const closeEdit = useCallback(() => setEditing(null), []);
  const closePassword = useCallback(() => setPwTarget(null), []);
  const closeDelete = useCallback(() => setToDelete(null), []);

  return (
    <section className="space-y-4">
      {/* V0.4.2 : onglets Administration — toute la configuration globale au même endroit. */}
      <div role="tablist" aria-label={t("admin.tabsLabel")} className="flex flex-wrap gap-2">
        <button
          type="button"
          role="tab"
          aria-selected={adminTab === "users"}
          onClick={() => setAdminTab("users")}
          className={`rounded-lg px-3 py-1.5 text-sm font-semibold focus-visible:ring-2 focus-visible:ring-accent ${adminTab === "users" ? "bg-accent text-white hover:bg-accent-dark" : "border border-border bg-card"}`}
        >
          {t("admin.tabUsers")}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={adminTab === "organisation"}
          onClick={() => setAdminTab("organisation")}
          className={`rounded-lg px-3 py-1.5 text-sm font-semibold focus-visible:ring-2 focus-visible:ring-accent ${adminTab === "organisation" ? "bg-accent text-white hover:bg-accent-dark" : "border border-border bg-card"}`}
        >
          🏢 {t("admin.tabOrganisation")}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={adminTab === "referentials"}
          onClick={() => setAdminTab("referentials")}
          className={`rounded-lg px-3 py-1.5 text-sm font-semibold focus-visible:ring-2 focus-visible:ring-accent ${adminTab === "referentials" ? "bg-accent text-white hover:bg-accent-dark" : "border border-border bg-card"}`}
        >
          🗂 {t("referentials.tab")}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={adminTab === "about"}
          onClick={() => setAdminTab("about")}
          className={`rounded-lg px-3 py-1.5 text-sm font-semibold focus-visible:ring-2 focus-visible:ring-accent ${adminTab === "about" ? "bg-accent text-white hover:bg-accent-dark" : "border border-border bg-card"}`}
        >
          ⬆ {t("admin.tabAbout")}
        </button>
      </div>
      {adminTab === "about" ? (
        <AboutUpdatesPanel ctx={ctx} />
      ) : adminTab === "organisation" ? (
        <div className="space-y-4">
          <OrganizationView ctx={ctx} />
          <EscalationSettingsPanel ctx={ctx} />
        </div>
      ) : adminTab === "referentials" ? (
        <ReferentialsPanel ctx={ctx} />
      ) : (
      <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-1.5 text-lg font-semibold">⚙️ {t("admin.pageTitle")}<InfoHelpButton helpKey="rbacRoles" /></h2>
          <p className="flex flex-wrap items-center gap-1.5 text-sm text-muted">{t("admin.pageHint")}<InfoHelpButton helpKey="rbacRoles" /></p>
        </div>
        <button className={btnAdd} onClick={() => { setForm(emptyForm()); setError(""); setCreating(true); }}>{t("admin.newUser")}</button>
      </div>
      {error && <div className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800 dark:bg-red-950 dark:text-red-200" role="alert">{error}</div>}
      {notice && <div className="rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200" role="status">{notice}</div>}
      <BulkDeleteBar count={selectedUsers.length} busy={busy} onClear={() => setSelectedIds(new Set())} onDelete={() => setBulkOpen(true)} />
      {bulkOpen && (
        <BulkDeleteConfirmModal labels={selectedUsers.map((u) => `${u.displayName} (${u.username})`)} busy={busy}
          onCancel={() => setBulkOpen(false)} onConfirm={() => void confirmBulkDelete()} />
      )}
      <div className="flex flex-wrap items-center gap-2">
        <input className="w-64 rounded-lg border border-border bg-card px-3 py-2 text-sm" placeholder={t("admin.filterPlaceholder")} value={search} onChange={(e) => setSearch(e.target.value)} />
        <select className="rounded-lg border border-border bg-card px-3 py-2 text-sm" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} aria-label={t("admin.role")}>
          <option value="">{t("admin.allRoles")}</option>
          {ROLES.map((r) => <option key={r} value={r}>{t(`roles.${r}`)}</option>)}
        </select>
        <select className="rounded-lg border border-border bg-card px-3 py-2 text-sm" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label={t("admin.status")}>
          <option value="">{t("admin.allStatuses")}</option>
          <option value="active">{t("admin.active")}</option>
          <option value="inactive">{t("admin.disabled")}</option>
        </select>
        {(search.trim() !== "" || roleFilter !== "" || statusFilter !== "") && (
          <button type="button" className={btnGhost} onClick={() => { setSearch(""); setRoleFilter(""); setStatusFilter(""); }}>{t("filters.reset")}</button>
        )}
        <span className="text-sm text-muted" role="status">{t("filters.recordsShown", { shown: visible.length, total: users.length })}</span>
        <button className={btnGhost} disabled={refreshing} onClick={() => void load()}>{t("common.refresh")}</button>
        {refreshing && <span className="text-sm text-muted" role="status">{t("common.loading")}</span>}
      </div>
      {loading && users.length === 0 ? <p className="text-sm text-muted">{t("common.loading")}</p> : (
        <div aria-busy={refreshing} className="overflow-x-auto rounded-2xl border border-border bg-card shadow">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-border text-muted">
                <th className="w-10 px-3 py-2"><SelectAllCheckbox checked={allSel} indeterminate={!allSel && someSel} onChange={toggleAll} label={t("bulk.selectAll")} /></th>
                <SortableColumnHeader label={t("admin.displayName")} labelText={t("admin.displayName")} fieldKey="__displayName" sort={sort} onSort={onSort} className="px-3 py-2 font-medium" />
                <SortableColumnHeader label={t("admin.usernameEmail")} labelText={t("admin.usernameEmail")} fieldKey="__username" sort={sort} onSort={onSort} className="px-3 py-2 font-medium" />
                <SortableColumnHeader label={t("admin.role")} labelText={t("admin.role")} fieldKey="__roleLabel" sort={sort} onSort={onSort} className="px-3 py-2 font-medium" helpKey="rbacRoles" />
                <SortableColumnHeader label={t("admin.status")} labelText={t("admin.status")} fieldKey="__statusLabel" sort={sort} onSort={onSort} className="px-3 py-2 font-medium" />
                <th className="px-3 py-2 text-right">{t("common.actions")}</th>
              </tr>
            </thead>
            <tbody>
              {pageRows.map((u) => {
                const r = (normalizeRole(u.role) ?? u.role) as Role;
                return (
                  <tr key={u.id} className={`border-t border-border hover:bg-surface ${selectedRowClass(selectedIds.has(u.id) && !isSelf(u))}`}>
                    <td className="px-3 py-2"><RowCheckbox checked={selectedIds.has(u.id) && !isSelf(u)} disabled={isSelf(u)} label={`${u.displayName} (${u.username})`} onChange={(v) => toggleOne(u.id, v)} /></td>
                    <td className="px-3 py-2 font-medium">{u.displayName}{isSelf(u) && <span className="ml-2 rounded-full bg-[#62a6a7]/15 px-2 py-0.5 text-xs text-[#2f6b6c] dark:text-[#9fd4d4]">{t("admin.you")}</span>}</td>
                    <td className="px-3 py-2">{u.username}{u.email && u.email !== u.username ? <span className="text-muted"> · {u.email}</span> : null}</td>
                    <td className="px-3 py-2"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${roleBadge[r] ?? roleBadge.FieldAgent}`}>{t(roleKey(r))}</span></td>
                    <td className="px-3 py-2">{u.isActive
                      ? <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">{t("admin.active")}</span>
                      : <span className="rounded-full bg-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-600 dark:text-slate-300">{t("admin.disabled")}</span>}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-right">
                      <button className={btnGhost} onClick={() => openEdit(u)}>✏️ {t("common.edit")}</button>{" "}
                      <button className={btnGhost} onClick={() => { setPwTarget(u); setPwValue(""); setPwConfirm(""); setError(""); }}>🔑 {t("admin.password")}</button>{" "}
                      <button className={btnGhost} disabled={isSelf(u) || isLastActiveAdmin(u)} title={isSelf(u) ? t("admin.selfDelete") : isLastActiveAdmin(u) ? t("admin.lastAdminProtected") : undefined} onClick={() => setToDelete(u)}>🗑 {t("common.delete")}</button>
                    </td>
                  </tr>
                );
              })}
              {visible.length === 0 && <tr><td colSpan={6} className="px-3 py-6 text-center text-muted">{t("common.empty")}</td></tr>}
            </tbody>
          </table>
        </div>
      )}
      <TablePagination storageKey="administration-users" total={visible.length} page={page} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={onPageSizeChange} />

      {creating && (
        <ModalDialog title={t("admin.newUser")} onClose={closeCreate}>
          <div className="space-y-4">
            <UserFields form={form} onChange={setForm} selfLocked={false} withPassword />
            <div className="flex flex-wrap gap-2">
              <button className={btnAdd} disabled={busy} onClick={() => void submitCreate()}>{t("admin.createUser")}</button>
              <button className={btnGhost} disabled={busy} onClick={closeCreate}>{t("common.cancel")}</button>
            </div>
          </div>
        </ModalDialog>
      )}
      {editing && (
        <ModalDialog title={`${t("common.edit")} — ${editing.displayName}`} onClose={closeEdit}>
          <div className="space-y-4">
            <UserFields form={editForm} onChange={setEditForm} selfLocked={isSelf(editing)} withPassword={false} />
            {isSelf(editing) && <p className="text-xs text-muted">{t("admin.selfProtectionHint")}</p>}
            <div className="flex flex-wrap gap-2">
              <button className={btnAdd} disabled={busy} onClick={() => void submitEdit()}>{t("common.save")}</button>
              <button className={btnGhost} disabled={busy} onClick={closeEdit}>{t("common.cancel")}</button>
            </div>
          </div>
        </ModalDialog>
      )}
      {pwTarget && (
        <ModalDialog title={`${t("admin.resetPasswordTitle")} — ${pwTarget.displayName}`} onClose={closePassword}>
          <div className="space-y-4">
            <p className="text-sm text-muted">{t("admin.resetPasswordHint")}</p>
            <label className="block text-sm">{t("admin.newPassword")}<input type="password" className={cls} value={pwValue} onChange={(e) => setPwValue(e.target.value)} autoComplete="new-password" /></label>
            <label className="block text-sm">{t("admin.confirmPassword")}<input type="password" className={cls} value={pwConfirm} onChange={(e) => setPwConfirm(e.target.value)} autoComplete="new-password" /></label>
            <div className="flex flex-wrap gap-2">
              <button className={btnAdd} disabled={busy} onClick={() => void submitPassword()}>🔑 {t("admin.resetPassword")}</button>
              <button className={btnGhost} disabled={busy} onClick={closePassword}>{t("common.cancel")}</button>
            </div>
          </div>
        </ModalDialog>
      )}
      {toDelete && (
        <ModalDialog title={t("common.confirmDeleteTitle")} onClose={closeDelete}>
          <div className="space-y-4">
            <p className="text-sm" role="alert">{t("admin.deleteUserBody", { label: `${toDelete.displayName} (${toDelete.username})` })}</p>
            <div className="flex flex-wrap gap-2">
              <button className="rounded-lg bg-red-600 px-4 py-2 text-sm font-bold text-white hover:bg-red-700 disabled:opacity-50" disabled={busy} onClick={() => void confirmDelete()}>🗑 {t("common.confirmDeleteBtn")}</button>
              <button className={btnGhost} disabled={busy} onClick={closeDelete}>{t("common.cancel")}</button>
            </div>
          </div>
        </ModalDialog>
      )}
      </>
      )}
    </section>
  );
}
