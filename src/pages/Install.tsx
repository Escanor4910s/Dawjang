import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import {
  Download,
  Smartphone,
  Check,
  Share,
  Plus,
  ArrowRight,
  Wifi,
  WifiOff,
  Bell,
  RefreshCw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Link } from "react-router-dom";
import LandingHeader from "@/components/landing/LandingHeader";
import LandingFooter from "@/components/landing/LandingFooter";
import { toast } from "@/components/ui/sonner";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const Install = () => {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [checkingUpdate, setCheckingUpdate] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (standalone) {
      setIsInstalled(true);
    }

    const isIOSDevice = /iPad|iPhone|iPod/.test(navigator.userAgent);
    setIsIOS(isIOSDevice);

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
      window.removeEventListener("appinstalled", handleAppInstalled);
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;

    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;

    if (outcome === "accepted") {
      setDeferredPrompt(null);
    }
  };

  const handleCheckUpdate = async () => {
    if (!("serviceWorker" in navigator)) {
      window.location.reload();
      return;
    }
    setCheckingUpdate(true);
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        await reg.update();
        if (reg.waiting) {
          reg.waiting.postMessage({ type: "SKIP_WAITING" });
          window.location.reload();
          return;
        }
      }
      toast.success("DawJang est à jour.");
    } catch {
      toast.error("Impossible de vérifier la mise à jour hors-ligne.");
    } finally {
      setCheckingUpdate(false);
    }
  };

  const features = [
    {
      icon: WifiOff,
      title: "Mode hors-ligne",
      description: "Révisez vos flashcards et synthèses sans connexion internet",
    },
    {
      icon: Bell,
      title: "Rappels FSRS-6",
      description: "Suivez vos échéances de révision au moment optimal",
    },
    {
      icon: Smartphone,
      title: "Expérience native",
      description: "Plein écran et raccourcis directs vers QCM, Flashcards et Examens",
    },
  ];

  return (
    <div className="min-h-screen bg-transparent">
      <LandingHeader forceSolid />

      <main className="container mx-auto px-4 py-12 max-w-4xl pt-28">
        {/* Hero Section */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="text-center mb-10"
        >
          <div className="mx-auto mb-5 h-20 w-20 overflow-hidden rounded-[22px] border border-border/80 shadow-lg">
            <img
              src="/pwa-192x192.png"
              alt="Icône de l'application DawJang"
              width={80}
              height={80}
              className="h-full w-full object-cover"
            />
          </div>

          <div className="flex items-center justify-center gap-2 mb-4">
            <Badge variant="outline" className="px-3.5 py-1 border-primary/30 bg-primary/5 gap-1.5">
              <Smartphone className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              <span>Application Mobile &amp; Bureau</span>
            </Badge>
            <Badge
              variant="outline"
              className="px-3 py-1 border-border bg-card text-muted-foreground gap-1.5"
            >
              {isOnline ? (
                <>
                  <Wifi className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                  <span>En ligne</span>
                </>
              ) : (
                <>
                  <WifiOff className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
                  <span>Hors-ligne</span>
                </>
              )}
            </Badge>
          </div>

          <h1 className="text-4xl md:text-5xl font-bold tracking-tight mb-4">
            Installez DawJang
          </h1>
          <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
            Accédez à votre studio académique directement depuis l&apos;écran d&apos;accueil,
            avec mises à jour automatiques et révision hors-ligne.
          </p>
        </motion.div>

        {/* Status Card */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.08 }}
          className="mb-10"
        >
          {isInstalled ? (
            <Card className="border-emerald-500/30 bg-emerald-500/5">
              <CardContent className="flex flex-col sm:flex-row items-center justify-between gap-4 py-6">
                <div className="flex items-center gap-4">
                  <div className="p-3 rounded-full bg-emerald-500/15">
                    <Check className="h-6 w-6 text-emerald-600 dark:text-emerald-400" />
                  </div>
                  <div className="text-left">
                    <h3 className="text-lg font-semibold text-foreground">
                      Application DawJang installée
                    </h3>
                    <p className="text-sm text-muted-foreground">
                      Les mises à jour du studio s&apos;appliquent automatiquement à l&apos;ouverture.
                    </p>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={checkingUpdate}
                  onClick={() => void handleCheckUpdate()}
                  className="shrink-0 gap-2"
                >
                  <RefreshCw
                    className={`h-4 w-4 ${checkingUpdate ? "animate-spin" : ""}`}
                    aria-hidden="true"
                  />
                  <span>Vérifier les mises à jour</span>
                </Button>
              </CardContent>
            </Card>
          ) : isIOS ? (
            <Card className="border-border bg-card">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Share className="h-5 w-5 text-primary" />
                  Installation sur iPhone / iPad
                </CardTitle>
                <CardDescription>
                  Ajoutez DawJang sur votre écran d&apos;accueil depuis Safari
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ol className="space-y-4">
                  <li className="flex items-start gap-4">
                    <div className="flex-shrink-0 w-8 h-8 rounded-full bg-primary/15 flex items-center justify-center text-primary font-semibold">
                      1
                    </div>
                    <div>
                      <p className="font-medium">Appuyez sur le bouton Partager</p>
                      <p className="text-sm text-muted-foreground">
                        Dans la barre inférieure de Safari (icône{" "}
                        <Share className="h-3.5 w-3.5 inline" aria-hidden="true" />)
                      </p>
                    </div>
                  </li>
                  <li className="flex items-start gap-4">
                    <div className="flex-shrink-0 w-8 h-8 rounded-full bg-primary/15 flex items-center justify-center text-primary font-semibold">
                      2
                    </div>
                    <div>
                      <p className="font-medium">
                        Sélectionnez « Sur l&apos;écran d&apos;accueil »
                      </p>
                      <p className="text-sm text-muted-foreground">
                        Avec le symbole <Plus className="h-3.5 w-3.5 inline" aria-hidden="true" />
                      </p>
                    </div>
                  </li>
                  <li className="flex items-start gap-4">
                    <div className="flex-shrink-0 w-8 h-8 rounded-full bg-primary/15 flex items-center justify-center text-primary font-semibold">
                      3
                    </div>
                    <div>
                      <p className="font-medium">Appuyez sur « Ajouter »</p>
                      <p className="text-sm text-muted-foreground">
                        L&apos;icône DawJang apparaît immédiatement sur votre écran d&apos;accueil
                      </p>
                    </div>
                  </li>
                </ol>
              </CardContent>
            </Card>
          ) : deferredPrompt ? (
            <Card className="border-primary/30 bg-card">
              <CardContent className="py-8 text-center">
                <h3 className="text-2xl font-bold mb-2">Prêt à installer</h3>
                <p className="text-muted-foreground mb-6 max-w-md mx-auto">
                  Installez DawJang sur votre appareil pour un lancement instantané, le mode plein écran et la révision hors-ligne.
                </p>
                <Button size="lg" onClick={() => void handleInstallClick()} className="gap-2">
                  <Download className="h-5 w-5" aria-hidden="true" />
                  <span>Installer DawJang</span>
                </Button>
              </CardContent>
            </Card>
          ) : (
            <Card className="border-border bg-card">
              <CardContent className="py-7 text-center space-y-2">
                <p className="text-sm font-medium text-foreground">
                  Installation disponible via le menu de votre navigateur
                </p>
                <p className="text-sm text-muted-foreground">
                  Utilisez Chrome, Edge ou Samsung Internet sur Android/Desktop (« Installer l&apos;application »), ou Safari sur iPhone/iPad.
                </p>
              </CardContent>
            </Card>
          )}
        </motion.div>

        {/* Features */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.14 }}
          className="grid md:grid-cols-3 gap-5 mb-12"
        >
          {features.map((feature) => (
            <Card key={feature.title} className="text-center">
              <CardContent className="pt-6">
                <div className="inline-flex p-3 rounded-xl bg-primary/10 text-primary mb-4">
                  <feature.icon className="h-6 w-6" aria-hidden="true" />
                </div>
                <h3 className="font-semibold mb-1.5">{feature.title}</h3>
                <p className="text-sm text-muted-foreground">{feature.description}</p>
              </CardContent>
            </Card>
          ))}
        </motion.div>

        {/* CTA to Dashboard */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.2 }}
          className="text-center"
        >
          <Link to="/dashboard">
            <Button variant="outline" size="lg" className="gap-2">
              <span>Ouvrir le studio</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </Link>
        </motion.div>
      </main>

      <LandingFooter />
    </div>
  );
};

export default Install;
