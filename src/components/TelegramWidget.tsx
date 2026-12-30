// src/components/TelegramWidget.tsx
import React from "react";
import { ArrowUpRight, CheckCircle2 } from "lucide-react";
import { cn } from "@/lib/utils";

export const WHATSAPP_CHANNEL_URL =
  "https://whatsapp.com/channel/0029Vb9DSDxAYlUE4HhmiN3b";

export function OfficialWhatsAppLogo({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      <path d="M12.031 2C6.508 2 2.023 6.485 2.023 12.007c0 1.766.461 3.49 1.337 5.01L2 22l5.122-1.343a9.972 9.972 0 0 0 4.906 1.288h.004c5.522 0 10.007-4.485 10.007-10.007C22.039 6.485 17.554 2 12.031 2Zm5.823 14.128c-.246.694-1.432 1.327-1.996 1.411-.513.077-1.163.109-1.878-.118-.434-.138-.99-.322-1.703-.63-2.997-1.294-4.954-4.312-5.104-4.512-.149-.2-1.218-1.621-1.218-3.092 0-1.471.771-2.194 1.045-2.494.274-.3.597-.375.796-.375.199 0 .398.002.572.01.184.009.43-.07.672.513.249.599.846 2.069.92 2.219.075.15.125.324.025.524-.1.2-.15.324-.299.499-.149.175-.314.391-.448.524-.149.149-.304.311-.131.61.174.3.773 1.275 1.66 2.066 1.141 1.017 2.103 1.332 2.402 1.482.299.15.473.125.647-.075.175-.2.747-.872.946-1.172.199-.3.398-.249.672-.149.274.1 1.742.822 2.041.972.299.15.498.224.572.349.075.125.075.723-.171 1.417Z" />
    </svg>
  );
}

export interface WhatsAppWidgetProps {
  url?: string;
  variant?: "banner" | "card" | "compact";
  className?: string;
}

export function WhatsAppWidget({
  url = WHATSAPP_CHANNEL_URL,
  variant = "card",
  className,
}: WhatsAppWidgetProps) {
  if (variant === "compact") {
    return (
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className={cn(
          "group inline-flex items-center gap-2 rounded-full border border-emerald-600/30 bg-emerald-500/10 hover:bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:text-white transition-colors duration-200",
          className
        )}
      >
        <OfficialWhatsAppLogo className="h-3.5 w-3.5 shrink-0" />
        <span>Chaîne WhatsApp</span>
        <ArrowUpRight className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
      </a>
    );
  }

  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(
        "group block rounded-2xl border border-border bg-card hover:border-emerald-600/50 p-5 space-y-4 shadow-sm transition-colors duration-200",
        className
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 border border-emerald-600/25 text-emerald-700 dark:text-emerald-400 group-hover:bg-emerald-600 group-hover:text-white transition-colors duration-200">
            <OfficialWhatsAppLogo className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <h3 className="text-sm font-semibold text-foreground">
                Canal WhatsApp officiel
              </h3>
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            </div>
            <span className="text-xs text-muted-foreground block">
              Alertes mobile & nouveautés
            </span>
          </div>
        </div>
      </div>

      <p className="text-xs text-muted-foreground leading-relaxed">
        Recevez sur votre téléphone les alertes de maintenance, les nouvelles versions du studio et la mise en ligne des nouveaux dossiers QCM.
      </p>

      <div className="pt-1">
        <div className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-600/30 bg-emerald-500/10 group-hover:bg-emerald-600 group-hover:border-emerald-600 py-2.5 px-4 text-xs font-semibold text-emerald-700 dark:text-emerald-400 group-hover:text-white transition-colors duration-200">
          <OfficialWhatsAppLogo className="h-4 w-4" />
          <span>Rejoindre la chaîne WhatsApp</span>
          <ArrowUpRight className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
        </div>
      </div>
    </a>
  );
}

export const TelegramWidget = WhatsAppWidget;
export default WhatsAppWidget;
