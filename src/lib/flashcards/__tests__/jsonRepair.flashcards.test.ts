import { describe, it, expect } from "vitest";
import { repairAndExtractCardsJson } from "../jsonRepair";

describe("repairAndExtractCardsJson", () => {
  it("parse un JSON propre sans marquage repaired", () => {
    const raw = JSON.stringify({
      cards: [
        { kind: "concept", front: "Q1 ?", backSummary: "R1." },
        { kind: "qa", front: "Q2 ?", backSummary: "R2." },
      ],
    });
    const res = repairAndExtractCardsJson(raw);
    expect(res.items).toHaveLength(2);
    expect(res.repaired).toBe(false);
    expect(res.truncatedTailRecovered).toBe(false);
  });

  it("nettoie les fences markdown, le préambule, les virgules traînantes et les sauts de ligne bruts", () => {
    const raw = `Voici vos flashcards :
\`\`\`json
{
  "cards": [
    {
      "kind": "qa",
      "front": "Quelle est la règle
de référence ?",
      "backSummary": "Réponse complète.",
    },
  ],
}
\`\`\`
Bonne révision !`;
    const res = repairAndExtractCardsJson(raw);
    expect(res.items).toHaveLength(1);
    expect(res.repaired).toBe(true);
    expect(res.items[0].front).toContain("de référence");
  });

  it("récupère toutes les cartes complètes quand max_tokens tronque la fin du JSON", () => {
    const truncated = `{
      "cards": [
        {"kind":"concept","front":"Carte 1 ?","backSummary":"Réponse 1."},
        {"kind":"versus_match","front":"Duel A vs B","backSummary":"Distinction.","interactive":{"versusMatch":{"leftLabel":"A","rightLabel":"B","traits":[{"id":"1","text":"Critère 1","correctSide":"left"}]}}},
        {"kind":"micro_case","front":"Cas clinique tronq`;
    const res = repairAndExtractCardsJson(truncated);
    expect(res.items).toHaveLength(2);
    expect(res.repaired).toBe(true);
    expect(res.truncatedTailRecovered).toBe(true);
    expect(res.items[1].kind).toBe("versus_match");
  });

  it("gère proprement les accolades à l'intérieur des chaînes {{1}} et {{c1::...}}", () => {
    const raw = `{"cards":[{"kind":"cloze_type","front":"Seuil {{1}} g/dL","backSummary":"13 g/dL","interactive":{"clozeType":{"sentenceWithSlots":"Chez l'homme, < {{1}} g/dL.","blanks":[{"index":1,"answer":"13"}]}}},{"kind":"qa","front":"Tronc`;
    const res = repairAndExtractCardsJson(raw);
    expect(res.items).toHaveLength(1);
    expect(res.items[0].kind).toBe("cloze_type");
  });

  it("renvoie une liste vide sans lancer d'exception sur une entrée invalide", () => {
    const res = repairAndExtractCardsJson("Désolé, je ne peux pas traiter cette demande.");
    expect(res.items).toEqual([]);
  });
});
