import type { HtcListKey } from "../types/fleet";

/** Libellés explicites des boutons « + AJOUT … » par liste HTC (CDC V0.3.3). */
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

/** Libellé « + AJOUT … » FR par défaut (repli si la clé i18n est absente). */
export const ADD_LABELS_FR: Record<HtcListKey, string> = {
  compteur: "+ AJOUT VÉHICULE",
  specs: "+ AJOUT SPÉCIFICATION",
  entretiens: "+ AJOUT ENTRETIEN",
  echeances: "+ AJOUT CONTRÔLE",
  relevesKm: "+ AJOUT RELEVÉ KM",
  consommationsCarb: "+ AJOUT CONSOMMATION",
  cartesCarb: "+ AJOUT CARTE CARBURANT",
  sinistres: "+ AJOUT SINISTRE",
  equipementsSec: "+ AJOUT ÉQUIPEMENT SÉCURITÉ",
  conflitsOutlook: "+ AJOUT CONFLIT OUTLOOK",
  agents: "+ AJOUT AGENT",
  fournisseurs: "+ AJOUT FOURNISSEUR",
};

export const addLabel = (key: HtcListKey): string => ADD_LABELS_FR[key];
