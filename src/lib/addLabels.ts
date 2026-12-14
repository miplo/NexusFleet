import type { HtcListKey } from "../types/fleet";

/** Libellés explicites des boutons « + Ajouter … » par liste HTC (CDC V0.3.2). */
export const ADD_LABEL_KEYS: Record<HtcListKey, string> = {
  compteur: "add.compteur",
  specs: "add.specs",
  entretiens: "add.entretiens",
  echeances: "add.echeances",
  relevesKm: "add.relevesKm",
  consommationsCarb: "add.consommationsCarb",
  cartesCarb: "add.cartesCarb",
  sinistres: "add.sinistres",
  equipementsSec: "add.equipementsSec",
  conflitsOutlook: "add.conflitsOutlook",
  agents: "add.agents",
  fournisseurs: "add.fournisseurs",
};

/** Libellé « + Ajouter … » FR par défaut (repli si la clé i18n est absente). */
export const ADD_LABELS_FR: Record<HtcListKey, string> = {
  compteur: "+ Ajouter un compteur véhicule",
  specs: "+ Ajouter un véhicule",
  entretiens: "+ Ajouter un entretien",
  echeances: "+ Ajouter un contrôle",
  relevesKm: "+ Ajouter un relevé km",
  consommationsCarb: "+ Ajouter une consommation",
  cartesCarb: "+ Ajouter une carte carburant",
  sinistres: "+ Ajouter un sinistre",
  equipementsSec: "+ Ajouter une check-list sécurité",
  conflitsOutlook: "+ Ajouter un conflit Outlook",
  agents: "+ Ajouter un agent",
  fournisseurs: "+ Ajouter un fournisseur",
};

export const addLabel = (key: HtcListKey): string => ADD_LABELS_FR[key];
