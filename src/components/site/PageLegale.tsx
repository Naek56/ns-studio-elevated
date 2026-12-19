import { useEffect, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import WayLogo from "@/components/site/WayLogo";
import SnowFond from "@/components/site/SnowFond";
import { openCookieBanner } from "@/lib/consent";

/* Les pages légales (mentions, confidentialité, 404) dans la DA de l'accueil :
   fond « neige » avec sa grille et ses motifs (le même composant), encre
   #0F0F0F, Instrument Sans, le logo de l'agence.

   LA BARRE est celle de l'accueil, à la même place et à la même largeur
   (880 px centrés) : le logo à gauche, le bouton en verre noir à droite, deux
   bouts de même hauteur. Passer de l'accueil à une page légale ne déplace
   rien. « Retour au site » ramène sur l'accueil sans rejouer l'intro (voir
   Accueil). */

export function Bloc({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <section className="way-legal-bloc">
      <h2 className="way-legal-bloc-titre">{titre}</h2>
      <div className="way-legal-bloc-texte">{children}</div>
    </section>
  );
}

export default function PageLegale({
  surtitre,
  titre,
  children,
}: {
  surtitre: string;
  titre: string;
  children: ReactNode;
}) {
  useEffect(() => {
    document.documentElement.style.background = "#FFFAFA";
    return () => { document.documentElement.style.background = ""; };
  }, []);

  return (
    <div className="snow way-legal relative flex min-h-[100svh] flex-col">
      <SnowFond />

      <header className="fixed inset-x-0 top-5 z-40 flex justify-center px-5">
        <nav className="flex w-full max-w-[880px] items-center justify-between gap-4">
          <Link to="/" aria-label="WAY Agency — accueil" className="snow-mark">
            <WayLogo className="snow-logo" />
          </Link>
          <Link to="/" className="lg lg-press whitespace-nowrap rounded-full px-5 py-2.5 text-[14px]">
            <span className="lg-label inline-flex items-center gap-2">
              <ArrowLeft className="h-4 w-4" aria-hidden />
              Retour au site
            </span>
          </Link>
        </nav>
      </header>

      <main className="way-legal-main relative z-[1] mx-auto w-full max-w-[680px] flex-1 px-6">
        <p className="way-legal-surtitre">{surtitre}</p>
        <h1 className="way-legal-titre">{titre}</h1>
        <div className="mt-12">{children}</div>
      </main>

      <footer className="way-legal-pied relative z-[1] mx-auto w-full max-w-[880px] px-6">
        <WayLogo className="way-legal-pied-logo" />
        <nav className="way-legal-pied-liens">
          <Link to="/mentions-legales">Mentions légales</Link>
          <Link to="/confidentialite">Politique de confidentialité</Link>
          <button type="button" onClick={openCookieBanner}>Cookies</button>
        </nav>
        <p className="way-legal-pied-copy">© 2026 WAY Agency — Tous droits réservés</p>
      </footer>
    </div>
  );
}
