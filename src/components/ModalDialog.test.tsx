// @vitest-environment jsdom
import { act, useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { createRoot } from "react-dom/client";
import ModalDialog from "./ModalDialog";

// React 19 : active le mode environnement de test pour act() (sinon warnings stderr).
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// react-i18next ne doit pas exiger d'i18nProvider complet pour ce test unitaire.
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (k: string) => k }),
}));

// V0.4.3 — non-régression perte de focus : un parent qui passe un `onClose` inline
// neuf à chaque frappe (cas « + Nouvel utilisateur ») ne doit jamais voler le focus
// de l'<input> vers le bouton ✕, et l'auto-focus initial vise le 1er champ du corps.
describe("ModalDialog — focus à la frappe (V0.4.3)", () => {
  it("garde le focus sur l'input malgré un onClose inline neuf à chaque rendu", async () => {
    const host = document.createElement("div");
    document.body.appendChild(host);
    const root = createRoot(host);
    let setText: (v: string) => void = () => undefined;
    function Harness() {
      const [text, setTextState] = useState("");
      setText = setTextState;
      // onClose inline : nouvelle identité à CHAQUE frappe (cause racine du bug).
      return (
        <ModalDialog title="Nouvel utilisateur" onClose={() => undefined}>
          <label>Nom<input data-testid="name" value={text} onChange={(e) => setTextState(e.target.value)} /></label>
          <select data-testid="role"><option value="a">A</option></select>
        </ModalDialog>
      );
    }
    await act(async () => { root.render(<Harness />); });
    const input = host.querySelector<HTMLInputElement>('[data-testid="name"]');
    const closeBtn = host.querySelector<HTMLButtonElement>("button");
    expect(input).not.toBeNull();
    // Auto-focus initial : premier champ du corps, jamais le bouton ✕.
    expect(document.activeElement).toBe(input);
    expect(document.activeElement).not.toBe(closeBtn);
    // Saisie continue : plusieurs caractères sans recliquer, focus conservé sur l'input.
    for (const next of ["a", "ab", "abc"]) {
      await act(async () => {
        input!.focus();
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
        setter?.call(input, next);
        input!.dispatchEvent(new Event("input", { bubbles: true }));
      });
      expect(document.activeElement).toBe(input);
    }
    expect(input!.value).toBe("abc");
    expect(setText).toBeTypeOf("function");
    await act(async () => { root.unmount(); });
    host.remove();
  });

  it("Échap ferme toujours la modale via le onClose courant (ref)", async () => {
    const host = document.createElement("div");
    document.body.appendChild(host);
    const root = createRoot(host);
    const closed: string[] = [];
    let setText: (v: string) => void = () => undefined;
    function Harness() {
      const [text, setTextState] = useState("");
      setText = setTextState;
      return (
        <ModalDialog title="T" onClose={() => { closed.push(text); }}>
          <input value={text} onChange={(e) => setTextState(e.target.value)} />
        </ModalDialog>
      );
    }
    await act(async () => { root.render(<Harness />); });
    await act(async () => { setText("dernier"); });
    await act(async () => { document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); });
    expect(closed).toEqual(["dernier"]);
    await act(async () => { root.unmount(); });
    host.remove();
  });
});
