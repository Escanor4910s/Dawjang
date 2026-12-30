// src/components/pdf/RemPdfOptionsModal.tsx
// Modale compacte d'options PDF éditoriales Mode 1 : 3 palettes suisses, Partie II et filigrane DawJang.

import React, { useEffect, useState } from "react";
import * as RadioGroupPrimitive from "@radix-ui/react-radio-group";
import { Check, Download, FileDown, Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import type { Mode1VerbatimDocument } from "@/lib/summaryCompilerClient";
import {
  loadPdfExportPreferences,
  PDF_EDITORIAL_PALETTES,
  savePdfExportPreferences,
  type PdfEditorialPaletteId,
} from "@/utils/pdfEditorialPalettes";
import { downloadRemEditorialPdf } from "@/utils/remEditorialPdfExport";
import { notify } from "@/lib/notificationHub";
import { cn } from "@/lib/utils";

export interface RemPdfOptionsModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  doc: Mode1VerbatimDocument;
  title?: string;
  onExportWord?: () => void;
}

const PALETTE_LIST = Object.values(PDF_EDITORIAL_PALETTES);

export const RemPdfOptionsModal: React.FC<RemPdfOptionsModalProps> = ({
  open,
  onOpenChange,
  doc,
  title,
  onExportWord,
}) => {
  const [prefs, setPrefs] = useState(loadPdfExportPreferences);
  const [isExporting, setIsExporting] = useState(false);

  // Recharge les préférences mémorisées à chaque ouverture
  useEffect(() => {
    if (open) {
      setPrefs(loadPdfExportPreferences());
    }
  }, [open]);

  const part2Count = doc.beyondSlidesInsights?.length || 0;
  const hasPart2 = part2Count > 0;

  const updatePrefs = (patch: Partial<typeof prefs>) => {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    savePdfExportPreferences(next);
  };

  const handleDownload = async () => {
    if (isExporting) return;
    setIsExporting(true);
    try {
      const res = await downloadRemEditorialPdf(doc, {
        overrideTitle: title || doc.courseTitle,
        paletteId: prefs.paletteId,
        includePart2: prefs.includePart2,
        showWatermark: prefs.showWatermark,
      });
      notify.success("PDF téléchargé", `« ${res.fileName} » est enregistré.`, {
        category: "study",
      });
      onOpenChange(false);
    } catch (err) {
      notify.error(
        "Export PDF impossible",
        err instanceof Error ? err.message : "Réessayez dans un instant."
      );
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[480px] rounded-2xl border border-border bg-card p-6">
        <DialogHeader className="space-y-1">
          <DialogTitle className="font-display text-lg font-semibold tracking-tight text-foreground">
            Options PDF — {title || doc.courseTitle}
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground leading-relaxed">
            Choisissez votre palette éditoriale. Vos réglages sont mémorisés pour
            les prochains exports directs en 1 clic.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5 py-2">
          {/* 1. Choix de palette */}
          <div className="space-y-2">
            <span
              id="pdf-palette-group-label"
              className="text-xs font-semibold text-foreground"
            >
              Palette éditoriale
            </span>
            <RadioGroupPrimitive.Root
              aria-labelledby="pdf-palette-group-label"
              value={prefs.paletteId}
              onValueChange={(val) =>
                updatePrefs({
                  paletteId: val as PdfEditorialPaletteId,
                })
              }
              className="grid grid-cols-1 gap-2"
            >
              {PALETTE_LIST.map((pal) => {
                const active = prefs.paletteId === pal.id;
                return (
                  <RadioGroupPrimitive.Item
                    key={pal.id}
                    value={pal.id}
                    className={cn(
                      "flex min-h-[52px] items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer",
                      active
                        ? "border-primary bg-primary/[0.04]"
                        : "border-border/80 bg-background hover:border-border"
                    )}
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-foreground">
                        {pal.name}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {pal.subtitle}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <div
                        className="flex items-center -space-x-1"
                        aria-hidden="true"
                      >
                        {pal.swatches.map((hex, idx) => (
                          <span
                            key={idx}
                            className="h-4 w-4 rounded-full border border-background ring-1 ring-border/60"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                      {active && (
                        <Check
                          className="h-3.5 w-3.5 text-primary"
                          aria-hidden="true"
                        />
                      )}
                    </div>
                  </RadioGroupPrimitive.Item>
                );
              })}
            </RadioGroupPrimitive.Root>
          </div>

          {/* 2. Options sobres */}
          <div className="space-y-2 rounded-xl border border-border/80 bg-background/60 p-3.5">
            {hasPart2 && (
              <label
                htmlFor="pdf-opt-include-part2"
                className="flex items-center justify-between gap-3 cursor-pointer py-1"
              >
                <div>
                  <span className="text-xs font-medium text-foreground block">
                    Inclure la Partie II (Au-delà des diapositives)
                  </span>
                  <span className="text-[11px] text-muted-foreground">
                    {part2Count} éclairage{part2Count > 1 ? "s" : ""} et pièges
                    subtils
                  </span>
                </div>
                <input
                  id="pdf-opt-include-part2"
                  name="pdfIncludePart2"
                  type="checkbox"
                  checked={prefs.includePart2}
                  onChange={(e) =>
                    updatePrefs({ includePart2: e.target.checked })
                  }
                  className="h-4 w-4 accent-primary cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </label>
            )}

            <label
              htmlFor="pdf-opt-show-watermark"
              className="flex items-center justify-between gap-3 cursor-pointer py-1"
            >
              <div>
                <span className="text-xs font-medium text-foreground block">
                  Filigrane centré DawJang
                </span>
                <span className="text-[11px] text-muted-foreground">
                  Logo dragon discret (opacité 4,5 %) et pied de page paginé
                </span>
              </div>
              <input
                id="pdf-opt-show-watermark"
                name="pdfShowWatermark"
                type="checkbox"
                checked={prefs.showWatermark}
                onChange={(e) =>
                  updatePrefs({ showWatermark: e.target.checked })
                }
                className="h-4 w-4 accent-primary cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </label>
          </div>
        </div>

        <DialogFooter className="flex-row items-center justify-between sm:justify-between gap-2 pt-3 border-t border-border/70">
          {onExportWord ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onExportWord}
              className="h-9 gap-1.5 rounded-xl text-xs"
            >
              <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Word (.docx)</span>
            </Button>
          ) : (
            <span />
          )}

          <Button
            type="button"
            disabled={isExporting}
            aria-busy={isExporting}
            onClick={() => void handleDownload()}
            className="h-9 gap-2 rounded-xl bg-foreground text-background hover:bg-primary hover:text-primary-foreground px-4 text-xs font-semibold"
          >
            {isExporting ? (
              <>
                <Loader2
                  className="h-3.5 w-3.5 animate-spin"
                  aria-hidden="true"
                />
                <span>Génération…</span>
              </>
            ) : (
              <>
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Télécharger le PDF</span>
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default RemPdfOptionsModal;
