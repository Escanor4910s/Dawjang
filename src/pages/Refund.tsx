// src/pages/Refund.tsx
import { Link } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ShieldCheck, Mail, Clock, AlertTriangle } from "lucide-react";
import LandingHeader from "@/components/landing/LandingHeader";
import LandingFooter from "@/components/landing/LandingFooter";

const Refund = () => {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <LandingHeader forceSolid />
      <main className="pt-28 pb-16 px-4">
        <div className="max-w-3xl mx-auto">
          <header className="text-center mb-10 space-y-3">
            <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary mb-1">
              <ShieldCheck aria-hidden="true" className="h-6 w-6" />
            </div>
            <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight">
              Politique de remboursement
            </h1>
            <p className="text-[14.5px] text-muted-foreground">
              Des règles claires et transparentes pour toutes les formules
              prépayées DawJang.
            </p>
          </header>

          <div className="space-y-4">
            <Card className="rounded-2xl border-border">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-lg font-semibold">
                  <Clock aria-hidden="true" className="h-4 w-4 text-primary" />{" "}
                  Délai de rétractation (14 jours)
                </CardTitle>
              </CardHeader>
              <CardContent className="text-[13.5px] text-foreground/80 leading-relaxed space-y-2">
                <p>
                  Tout premier achat d'un forfait <strong>Plan Taoïste</strong>{" "}
                  ou <strong>Plan Napoléon</strong> (mensuel ou semestriel) peut
                  faire l'objet d'une demande de remboursement dans les{" "}
                  <strong>14 jours suivant le règlement</strong>, sous réserve
                  que moins de 15 % des crédits IA attribués aient été
                  consommés.
                </p>
                <p>
                  Toutes les formules DawJang étant{" "}
                  <strong>prépayées sans renouvellement automatique</strong>,
                  aucun prélèvement imprévu n'a lieu à la fin de votre période.
                </p>
              </CardContent>
            </Card>

            <Card className="rounded-2xl border-border">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-lg font-semibold">
                  <AlertTriangle
                    aria-hidden="true"
                    className="h-4 w-4 text-primary"
                  />{" "}
                  Cas non éligibles
                </CardTitle>
              </CardHeader>
              <CardContent className="text-[13.5px] text-foreground/80 leading-relaxed">
                <ul className="list-disc pl-5 space-y-1.5">
                  <li>
                    Crédits IA déjà consommés (y compris sur le Pack +500
                    crédits).
                  </li>
                  <li>
                    Prolongations successives au-delà du premier achat initial.
                  </li>
                  <li>
                    Comptes suspendus pour violation des conditions générales
                    d'utilisation.
                  </li>
                </ul>
              </CardContent>
            </Card>

            <Card className="rounded-2xl border-border">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-lg font-semibold">
                  <Mail aria-hidden="true" className="h-4 w-4 text-primary" />{" "}
                  Comment faire une demande ?
                </CardTitle>
              </CardHeader>
              <CardContent className="text-[13.5px] text-foreground/80 leading-relaxed space-y-2">
                <p>
                  Contactez le support DawJang avec la référence affichée sur
                  votre{" "}
                  <Link
                    to="/subscription"
                    className="underline font-medium text-foreground"
                  >
                    reçu officiel
                  </Link>{" "}
                  à l'adresse{" "}
                  <a
                    href="mailto:support@dawjang.com"
                    className="underline font-medium text-foreground"
                  >
                    support@dawjang.com
                  </a>{" "}
                  en précisant :
                </p>
                <ul className="list-disc pl-5 space-y-1">
                  <li>Votre adresse e-mail de compte DawJang</li>
                  <li>La référence de transaction Chariow</li>
                  <li>Le motif de votre demande</li>
                </ul>
                <p>
                  Chaque demande est traitée sous{" "}
                  <strong>5 jours ouvrés</strong>. Lorsqu'il est validé, le
                  remboursement est effectué sur le moyen de paiement d'origine.
                </p>
              </CardContent>
            </Card>

            <p className="text-xs text-muted-foreground text-center pt-2">
              Consultez également nos{" "}
              <Link to="/terms" className="underline">
                conditions générales
              </Link>{" "}
              ou revenez à{" "}
              <Link to="/subscription" className="underline">
                votre abonnement
              </Link>
              .
            </p>
          </div>
        </div>
      </main>
      <LandingFooter />
    </div>
  );
};

export default Refund;
