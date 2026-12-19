import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { getConsent, setConsent, startKairosTracking, type ConsentValue } from "@/lib/consent";

/* Bannière de consentement — noir et blanc, une phrase, deux boutons.

   QUAND ELLE S'AFFICHE. Une seule fois, à l'ARRIVÉE sur le site : le
   composant est monté une fois pour toute l'application (hors des routes),
   donc changer de page ne la rappelle jamais. Et seulement si aucun choix
   n'a encore été fait — un choix vaut 12 mois (voir consent.ts) ; il se
   modifie à tout moment depuis la politique de confidentialité.
     · sur l'accueil, elle attend que l'intro ET le titre soient posés
       (drapeau __wayPose / événement way:pose) : elle n'arrive jamais
       par-dessus l'animation ;
     · sur le site agence, elle attend la fin de son animation pixel ;
     · ailleurs, un court délai après l'arrivée.
   Jamais sur /experience.

   OÙ. Centrée en bas, sur l'axe de la page — la page est symétrique, la
   bannière aussi. Petite : une ligne de texte et deux boutons sur ordinateur,
   deux rangées sur téléphone. */
export default function CookieBanner() {
  const [open, setOpen] = useState(false);
  const [masked, setMasked] = useState(false); // fiche de RDV ouverte par-dessus
  const { pathname } = useLocation();

  useEffect(() => {
    const onModal = (e: Event) => setMasked(!!(e as CustomEvent<boolean>).detail);
    window.addEventListener("way:modal", onModal as EventListener);
    return () => window.removeEventListener("way:modal", onModal as EventListener);
  }, []);

  /* L'arrivée : ce montage n'a lieu qu'une fois par chargement de page, et
     le composant n'est jamais démonté — les écouteurs « once » n'ont pas à
     être retirés. */
  useEffect(() => {
    if (getConsent() === "accepted") startKairosTracking();

    const reopen = () => setOpen(true);
    window.addEventListener("way:openCookies", reopen);

    const arrivee = window.location.pathname;
    const timers: number[] = [];
    const show = (delai: number) => () => { timers.push(window.setTimeout(() => setOpen(true), delai)); };
    const w = window as unknown as { __wayPose?: boolean };

    if (getConsent() === null && arrivee !== "/experience") {
      let agencyIntroDone = true;
      try { agencyIntroDone = sessionStorage.getItem("way-revealed") === "1"; } catch { /* noop */ }
      if (arrivee === "/") {
        if (w.__wayPose) show(500)();
        else window.addEventListener("way:pose", show(500), { once: true });
      } else if (arrivee === "/agence" && !agencyIntroDone) {
        window.addEventListener("way:revealed", show(400), { once: true });
      } else {
        show(400)();
      }
    }

    return () => {
      window.removeEventListener("way:openCookies", reopen);
      timers.forEach(window.clearTimeout);
    };
  }, []);

  const choose = (value: ConsentValue) => {
    setConsent(value);
    setOpen(false);
  };

  return (
    <AnimatePresence>
      {open && !masked && pathname !== "/experience" && (
        <motion.div
          initial={{ y: 14, opacity: 0, filter: "blur(6px)" }}
          animate={{ y: 0, opacity: 1, filter: "blur(0px)" }}
          exit={{ y: 14, opacity: 0, filter: "blur(6px)" }}
          transition={{ duration: 0.55, ease: [0.22, 0.7, 0.2, 1] }}
          className="fixed inset-x-0 bottom-0 z-[120] flex justify-center px-3 pb-3 sm:px-5 sm:pb-5"
          role="dialog"
          aria-label="Consentement aux cookies"
        >
          <div className="way-cookies flex w-full max-w-[560px] flex-col gap-3 rounded-2xl px-4 py-3 sm:flex-row sm:items-center sm:gap-4 sm:py-2.5 sm:pl-5 sm:pr-2.5">
            <p className="flex-1 text-[13px] leading-snug">
              Ce site utilise des cookies de mesure d’audience.{" "}
              <Link to="/confidentialite" className="whitespace-nowrap underline underline-offset-2">
                En savoir plus
              </Link>
            </p>
            <div className="flex shrink-0 items-center gap-2">
              <button onClick={() => choose("refused")} className="way-cookies-btn way-cookies-btn--ligne flex-1 sm:flex-none">
                Refuser
              </button>
              <button onClick={() => choose("accepted")} className="way-cookies-btn way-cookies-btn--plein flex-1 sm:flex-none">
                Accepter
              </button>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
