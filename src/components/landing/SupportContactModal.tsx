import React, { useCallback, useEffect, useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowUpRight, Check, Copy, Mail, Phone, X } from "lucide-react";
import { DawJangDragonIcon, DawJangWordmark } from "./HippocampusLogo";
import { MOTION_EASE } from "./LandingMotionPrimitives";

export type SupportChannelFocus = "email" | "phone" | "all";

interface SupportContactModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  focusChannel?: SupportChannelFocus;
}

const SUPPORT_EMAIL = "dawjang608@gmail.com";
const SUPPORT_PHONE_DISPLAY = "+221 76 821 91 39";
const SUPPORT_PHONE_TEL = "+221768219139";
const SUPPORT_WHATSAPP_URL = "https://wa.me/221768219139";

export const SupportContactModal: React.FC<SupportContactModalProps> = ({
  open,
  onOpenChange,
  focusChannel = "all",
}) => {
  const reduced = Boolean(useReducedMotion());
  const [copiedField, setCopiedField] = useState<"email" | "phone" | null>(null);

  useEffect(() => {
    if (!open) {
      setCopiedField(null);
    }
  }, [open]);

  const handleOpenChange = useCallback(
    (nextOpen: boolean) => {
      if (nextOpen && typeof document !== "undefined") {
        const active = document.activeElement;
        if (active instanceof HTMLElement && !active.closest('[role="dialog"]')) {
          active.blur();
        }
      }
      onOpenChange(nextOpen);
    },
    [onOpenChange]
  );

  const copyValue = async (field: "email" | "phone", value: string) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
      } else {
        const helper = document.createElement("textarea");
        helper.value = value;
        helper.setAttribute("readonly", "");
        helper.style.position = "fixed";
        helper.style.opacity = "0";
        document.body.appendChild(helper);
        helper.select();
        document.execCommand("copy");
        document.body.removeChild(helper);
      }
      setCopiedField(field);
      window.setTimeout(() => {
        setCopiedField((prev) => (prev === field ? null : prev));
      }, 2200);
    } catch {
      // Clipboard blocked in restricted context
    }
  };

  return (
    <DialogPrimitive.Root open={open} onOpenChange={handleOpenChange}>
      <DialogPrimitive.Portal>
        {/* Crisp Velvet Plum Scrim */}
        <DialogPrimitive.Overlay className="fixed inset-0 z-[80] bg-[#0D0817]/78 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />

        <DialogPrimitive.Content
          className="fixed left-1/2 top-1/2 z-[90] w-[calc(100vw-1.5rem)] sm:w-[calc(100vw-3rem)] max-w-[500px] -translate-x-1/2 -translate-y-1/2 focus:outline-none"
          style={{
            fontFamily:
              "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif",
          }}
        >
          <motion.div
            initial={reduced ? undefined : { opacity: 0, y: 18, scale: 0.96 }}
            animate={reduced ? undefined : { opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.24, ease: MOTION_EASE }}
            className="relative"
          >
            {/* Signature Neon Acid Lime Offset Architectural Backplate */}
            <div
              aria-hidden="true"
              className="absolute inset-0 translate-x-[7px] translate-y-[7px] rounded-[18px] border-[1.5px] border-[#140E21] bg-[#D9FB52] pointer-events-none"
            />

            {/* Main Velvet Plum Neon Modal Frame */}
            <div className="relative overflow-hidden rounded-[18px] border-[1.5px] border-[#D9FB52]/75 bg-[#161024] text-[#FAF6EC] shadow-[0_24px_60px_rgba(8,5,16,0.55)]">
              {/* Crisp Top Neon Hairline */}
              <div
                aria-hidden="true"
                className="h-[3px] w-full bg-gradient-to-r from-[#D9FB52] via-[#F2644E] to-[#6D4AFF]"
              />

              {/* Header Band */}
              <div className="px-5 sm:px-6 pt-5 pb-4 border-b border-white/12 flex items-start justify-between gap-4">
                <div className="space-y-2.5 min-w-0">
                  <div className="inline-flex items-center gap-2 text-[#FAF6EC]">
                    <DawJangDragonIcon className="h-7 w-7 shrink-0 text-[#D9FB52]" />
                    <DawJangWordmark
                      size="sm"
                      className="text-[#FAF6EC] [&_span]:text-[#FAF6EC]"
                    />
                  </div>

                  <DialogPrimitive.Title
                    className="text-[22px] sm:text-[25px] font-black leading-[1.08] tracking-[-0.03em] text-[#FAF6EC]"
                    style={{
                      fontFamily: "'Archivo', 'Plus Jakarta Sans', sans-serif",
                    }}
                  >
                    Support étudiant DawJang
                  </DialogPrimitive.Title>

                  <DialogPrimitive.Description className="text-[13.5px] leading-[1.55] text-[#BEB4D2]">
                    Une question sur vos QCM, l&apos;import de polycopiés ou votre
                    accès étudiant ? Contactez directement notre équipe.
                  </DialogPrimitive.Description>
                </div>

                <DialogPrimitive.Close
                  aria-label="Fermer la fenêtre de contact"
                  className="shrink-0 h-10 w-10 rounded-[10px] border-[1.5px] border-white/20 bg-[#231938] text-[#FAF6EC] hover:bg-[#D9FB52] hover:text-[#140E21] hover:border-[#D9FB52] inline-flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#D9FB52] focus-visible:outline-offset-2"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </DialogPrimitive.Close>
              </div>

              {/* Interactive Contact Channels */}
              <div className="p-5 sm:p-6 space-y-3">
                {/* Channel 1 — E-mail officiel (dawjang608@gmail.com) */}
                <div
                  className={`group rounded-[13px] border-[1.5px] transition-colors ${
                    focusChannel === "email"
                      ? "border-[#D9FB52] bg-[#211835]"
                      : "border-white/15 bg-[#1D152F] hover:border-[#D9FB52]/80"
                  }`}
                >
                  <div className="flex items-center gap-3 p-3.5">
                    <a
                      href={`mailto:${SUPPORT_EMAIL}`}
                      className="flex flex-1 items-center gap-3.5 min-w-0 focus-visible:outline-2 focus-visible:outline-[#D9FB52] focus-visible:outline-offset-2 rounded-[8px]"
                    >
                      <span className="h-11 w-11 rounded-[10px] border-[1.5px] border-[#140E21] bg-[#6D4AFF] text-[#FAF6EC] shadow-[3px_3px_0px_#140E21] inline-flex items-center justify-center shrink-0">
                        <Mail className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[11.5px] font-semibold text-[#BEB4D2]">
                          E-mail direct
                        </span>
                        <span className="block text-[14.5px] sm:text-[15px] font-extrabold text-[#FAF6EC] group-hover:text-[#D9FB52] transition-colors truncate">
                          {SUPPORT_EMAIL}
                        </span>
                      </span>
                      <ArrowUpRight
                        className="h-4 w-4 shrink-0 text-[#BEB4D2] group-hover:text-[#D9FB52] transition-colors"
                        aria-hidden="true"
                      />
                    </a>

                    <button
                      type="button"
                      onClick={() => copyValue("email", SUPPORT_EMAIL)}
                      aria-label="Copier l'adresse e-mail dawjang608@gmail.com"
                      className={`shrink-0 h-10 px-3 rounded-[9px] border-[1.5px] text-[12px] font-extrabold inline-flex items-center gap-1.5 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#D9FB52] focus-visible:outline-offset-2 ${
                        copiedField === "email"
                          ? "border-[#D9FB52] bg-[#D9FB52] text-[#140E21]"
                          : "border-white/20 bg-[#140E21] text-[#FAF6EC] hover:border-[#D9FB52] hover:text-[#D9FB52]"
                      }`}
                    >
                      {copiedField === "email" ? (
                        <>
                          <Check className="h-3.5 w-3.5 stroke-[2.8]" aria-hidden="true" />
                          <span>Copié</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Copier</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Channel 2 — Téléphone direct */}
                <div
                  className={`group rounded-[13px] border-[1.5px] transition-colors ${
                    focusChannel === "phone"
                      ? "border-[#D9FB52] bg-[#211835]"
                      : "border-white/15 bg-[#1D152F] hover:border-[#F2644E]/85"
                  }`}
                >
                  <div className="flex items-center gap-3 p-3.5">
                    <a
                      href={`tel:${SUPPORT_PHONE_TEL}`}
                      className="flex flex-1 items-center gap-3.5 min-w-0 focus-visible:outline-2 focus-visible:outline-[#D9FB52] focus-visible:outline-offset-2 rounded-[8px]"
                    >
                      <span className="h-11 w-11 rounded-[10px] border-[1.5px] border-[#140E21] bg-[#F2644E] text-[#140E21] shadow-[3px_3px_0px_#140E21] inline-flex items-center justify-center shrink-0">
                        <Phone className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[11.5px] font-semibold text-[#BEB4D2]">
                          Téléphone
                        </span>
                        <span
                          className="block text-[14.5px] sm:text-[15px] font-extrabold text-[#FAF6EC] group-hover:text-[#D9FB52] transition-colors tabular-nums truncate"
                          style={{
                            fontFamily:
                              "'JetBrains Mono', ui-monospace, SFMono-Regular, monospace",
                          }}
                        >
                          {SUPPORT_PHONE_DISPLAY}
                        </span>
                      </span>
                      <ArrowUpRight
                        className="h-4 w-4 shrink-0 text-[#BEB4D2] group-hover:text-[#D9FB52] transition-colors"
                        aria-hidden="true"
                      />
                    </a>

                    <button
                      type="button"
                      onClick={() => copyValue("phone", SUPPORT_PHONE_DISPLAY)}
                      aria-label="Copier le numéro de téléphone"
                      className={`shrink-0 h-10 px-3 rounded-[9px] border-[1.5px] text-[12px] font-extrabold inline-flex items-center gap-1.5 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#D9FB52] focus-visible:outline-offset-2 ${
                        copiedField === "phone"
                          ? "border-[#D9FB52] bg-[#D9FB52] text-[#140E21]"
                          : "border-white/20 bg-[#140E21] text-[#FAF6EC] hover:border-[#D9FB52] hover:text-[#D9FB52]"
                      }`}
                    >
                      {copiedField === "phone" ? (
                        <>
                          <Check className="h-3.5 w-3.5 stroke-[2.8]" aria-hidden="true" />
                          <span>Copié</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Copier</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Channel 3 — WhatsApp direct (Official WhatsApp Logo) */}
                <a
                  href={SUPPORT_WHATSAPP_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="group flex items-center gap-3.5 p-3.5 rounded-[13px] border-[1.5px] border-white/15 bg-[#1D152F] hover:bg-[#D9FB52] hover:border-[#D9FB52] hover:text-[#140E21] transition-colors focus-visible:outline-2 focus-visible:outline-[#D9FB52] focus-visible:outline-offset-2"
                >
                  <span className="h-11 w-11 rounded-[10px] border-[1.5px] border-[#140E21] bg-[#D9FB52] text-[#140E21] group-hover:bg-[#140E21] group-hover:text-[#D9FB52] shadow-[3px_3px_0px_#140E21] inline-flex items-center justify-center shrink-0 transition-colors">
                    <svg
                      className="h-5 w-5"
                      viewBox="0 0 24 24"
                      fill="currentColor"
                      aria-hidden="true"
                    >
                      <path d="M12.031 2C6.506 2 2.012 6.494 2.012 12.019c0 1.766.461 3.49 1.337 5.008L2 22l5.108-1.34a9.97 9.97 0 0 0 4.923 1.298h.004c5.523 0 10.017-4.494 10.017-10.02C22.052 6.494 17.556 2 12.031 2zm0 18.268h-.003a8.31 8.31 0 0 1-4.234-1.158l-.304-.18-3.031.795.809-2.956-.198-.315a8.273 8.273 0 0 1-1.272-4.435c0-4.581 3.729-8.31 8.315-8.31 2.22 0 4.307.865 5.875 2.435a8.26 8.26 0 0 1 2.434 5.877c-.002 4.581-3.731 8.31-8.386 8.247zm4.557-6.224c-.25-.125-1.477-.729-1.706-.812-.229-.083-.396-.125-.562.125-.167.25-.645.812-.791.979-.146.167-.291.188-.541.063-.25-.125-1.055-.389-2.01-1.24-.743-.662-1.245-1.48-1.391-1.73-.146-.25-.016-.385.11-.51.112-.111.25-.291.375-.437.125-.146.167-.25.25-.416.083-.167.042-.312-.021-.437-.062-.125-.562-1.354-.77-1.854-.203-.487-.41-.421-.562-.429l-.479-.008c-.167 0-.437.062-.666.312-.229.25-.874.854-.874 2.083 0 1.229.895 2.416 1.02 2.583.125.167 1.762 2.69 4.268 3.772.596.257 1.061.411 1.424.526.598.19 1.143.163 1.573.099.48-.072 1.477-.604 1.686-1.187.208-.583.208-1.083.146-1.187-.063-.104-.229-.167-.479-.292z" />
                    </svg>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[11.5px] font-semibold text-[#BEB4D2] group-hover:text-[#140E21]/75 transition-colors">
                      Discussion instantanée
                    </span>
                    <span className="block text-[14.5px] sm:text-[15px] font-extrabold text-[#FAF6EC] group-hover:text-[#140E21] transition-colors">
                      Ouvrir WhatsApp DawJang
                    </span>
                  </span>
                  <ArrowUpRight
                    className="h-4 w-4 shrink-0 text-[#D9FB52] group-hover:text-[#140E21] transition-colors"
                    aria-hidden="true"
                  />
                </a>
              </div>

              {/* Clean Footer Action Row */}
              <div className="px-5 sm:px-6 py-4 border-t border-white/12 bg-[#120D1E] flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-[12px] text-[#BEB4D2]">
                  Équipe DawJang · Assistance 7j/7 pour vos examens
                </p>
                <DialogPrimitive.Close className="min-h-[42px] px-5 rounded-[10px] border-[1.5px] border-[#140E21] bg-[#D9FB52] text-[#140E21] hover:bg-[#E5FF75] font-extrabold text-[13.5px] shadow-[3px_3px_0px_#F2644E] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none transition-transform cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#FAF6EC] focus-visible:outline-offset-2">
                  Fermer
                </DialogPrimitive.Close>
              </div>
            </div>
          </motion.div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
};
