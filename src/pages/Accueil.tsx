import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import ContactModal, { openContact } from "@/components/site/ContactModal";
import SnowFond from "@/components/site/SnowFond";
import WayLogo from "@/components/site/WayLogo";
import IntroEncre, { ENCRE_MS } from "@/components/site/IntroEncre";
import SceneSerenite from "@/components/site/SceneSerenite";

/* Accueil « neige » — fond #FFFAFA, encre #0F0F0F.

   Intro, en deux temps :
     1. une tache d'encre noire devient la mascotte (voir IntroEncre) ;
     2. « way » se pose sous elle lettre par lettre, chaque lettre arrivant du
        fond de la scène (perspective + translateZ négatif, floue parce que
        hors du plan de netteté) — le mouvement de l'intro d'origine, dans sa
        police, Instrument Sans. Le mot reste optiquement centré pendant qu'il
        s'allonge : on mesure le bord droit de chaque lettre une fois la police
        chargée, puis on décale la rangée de la moitié de ce qui reste caché à
        droite.

   L'intro ne se joue qu'UNE fois par chargement de page : revenir sur
   l'accueil depuis une autre page (« Retour au site », le bouton précédent
   du navigateur) affiche l'accueil directement, sans la rejouer.

   Passation : le logo se dématérialise PENDANT que l'accueil se matérialise.
   Il n'y a jamais d'image morte entre les deux, et le fond ne bouge pas
   puisqu'il est commun aux deux phases — une seule instance dans le DOM,
   jamais conditionnée par la phase, jamais remontée. */

const LETTERS = ["w", "a", "y"] as const;

/* Le titre, mot par mot : chaque mot sort du flou à son tour. Deux lignes
   écrites en dur — la coupure ne dépend ni de la largeur d'écran ni d'une
   largeur maximale réglée au dixième d'em. */
const TITRE = [["votre", "entreprise"], ["mérite", "un", "cerveau"]] as const;
const NB_MOTS = TITRE.reduce((n, l) => n + l.length, 0);

/* L'intro a-t-elle déjà été jouée depuis le chargement de la page ? Une
   variable de module, et pas sessionStorage : elle vit tant que la page vit,
   donc un retour sur l'accueil ne rejoue pas l'intro, mais un rechargement,
   si. Levée au départ de la passation (ou au saut par un clic) : un accueil
   quitté avant, l'intro à peine commencée, la rejouera. */
let introJouee = false;

/* Le drapeau que la bannière cookies attend pour se montrer : l'accueil est
   posé, titre compris. Un drapeau ET un événement — la bannière peut
   s'abonner après que l'accueil s'est posé (accueil sans intro). */
function annoncerPose() {
  (window as unknown as { __wayPose?: boolean }).__wayPose = true;
  window.dispatchEvent(new Event("way:pose"));
}

/* Rythme de l'intro (ms depuis le chargement). 5,9 s jusqu'à l'accueil posé.
      250  la tache naît — après le premier affichage, pour qu'elle
           n'apparaisse jamais sur une page encore blanche
     2150  départ « w » — la mascotte finit de se condenser pendant que les
           lettres arrivent : les deux temps se chevauchent, il n'y a pas
           d'attente entre eux
     2670  départ « a »
     3150  mascotte nette (ENCRE_MS = 2900)
     3190  départ « y »
     4040  « y » perçue posée
     5040  fin de la respiration, la passation démarre
     5860  intro démontée ; le titre et le descriptif finissent de sortir du
           flou à 7,2 s
   La passation reste calée sur l'atterrissage PERÇU d'une lettre (850 ms) et
   non sur la fin nominale de sa transition (1900 ms) : sous --snow-land, la
   lettre a fait 95 % de sa course à mi-temps, le reste est un tassement
   sub-pixel qui se termine SOUS la sortie. */
const FIRST_MS = 250;      // avant la tache — couvre le premier paint
const LETTERS_AT = 1900;   // départ de « w », compté depuis la tache
const STEP_MS = 520;       // écart entre deux DÉPARTS de lettre
const LETTER_MS = 1900;    // = transition transform de .snow-letter-i
const PERCEIVED_MS = 850;  // atterrissage PERÇU (cf. ci-dessus)
const HOLD_MS = 1000;      // le logo complet respire
const HANDOFF_MS = 820;    // = la plus longue transition de la sortie de l'intro
const TITLE_MS = 2750;     // = les fils de la scène, derniers à sortir du flou : délai + transition
const SETTLE_PAD_MS = 50;  // marge avant de retirer le calque d'une lettre posée

const NAV = [
  { label: "Accueil", href: "#top", current: true },
  { label: "Méthode", href: "#methode" },
  { label: "Services", href: "#services" },
  { label: "Produits", href: "#produits" },
];

export default function Accueil() {
  /* Pas d'intro : mouvement réduit, ou intro déjà jouée depuis le chargement.
     Lu une seule fois, au montage — le drapeau change pendant la vie de la
     page, la décision ne doit pas changer avec lui. */
  const [reduced] = useState(
    () =>
      introJouee ||
      (typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches),
  );

  /* l'encre : partie, puis éventuellement sautée à sa fin par un clic */
  const [encreGo, setEncreGo] = useState(false);
  const [encreSaut, setEncreSaut] = useState(false);
  const [step, setStep] = useState(reduced ? LETTERS.length : 0);
  const [landed, setLanded] = useState(reduced ? LETTERS.length : 0);
  /* "intro" → "handoff" (les deux se croisent) → "home" (l'intro sort du DOM) */
  const [phase, setPhase] = useState<"intro" | "handoff" | "home">(reduced ? "home" : "intro");
  /* le titre a fini de sortir du flou : on retire ses calques */
  const [settled, setSettled] = useState(reduced);
  /* bord droit de chaque lettre, relatif au bord gauche du mot */
  const [edges, setEdges] = useState<number[] | null>(null);

  const wordRef = useRef<HTMLDivElement | null>(null);
  const letterRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const phaseRef = useRef(phase);
  useEffect(() => { phaseRef.current = phase; }, [phase]);

  /* Mesure. Deux protections contre le piège du rect transformé :
     — structurelle : le span externe .snow-letter ne porte aucun transform,
       c'est son enfant qui est scalé en Z. Le rect d'un élément est sa propre
       boîte, pas l'union de ses descendants, et un transform n'affecte pas la
       mise en page : on peut donc mesurer en plein vol ;
     — de garde : on ne mesure que pendant la phase "intro", parce que
       .snow-intro-stage porte un scale(1.12) pendant la passation.
     Les bords sont relatifs au mot, donc invariants au recentrage en cours.
     Jamais d'arrondi : un demi-pixel se voit sur un glyphe de 120 px. */
  useLayoutEffect(() => {
    if (reduced) return;
    let alive = true;
    const measure = () => {
      if (!alive || phaseRef.current !== "intro" || !wordRef.current) return;
      const left = wordRef.current.getBoundingClientRect().left;
      const next = letterRefs.current.map((el) =>
        el ? el.getBoundingClientRect().right - left : 0,
      );
      if (next.every((n) => n > 0)) setEdges(next);
    };
    /* on force la graisse exacte du mot : sans ça, la première mesure peut
       tomber sur la police de secours. */
    const fonts = document.fonts;
    Promise.resolve(fonts?.load('580 1em "Instrument Sans"'))
      .then(() => fonts?.ready)
      .then(measure)
      .catch(measure);
    measure();
    window.addEventListener("resize", measure);
    return () => { alive = false; window.removeEventListener("resize", measure); };
  }, [reduced]);

  useEffect(() => {
    document.documentElement.style.background = "#FFFAFA";
    return () => { document.documentElement.style.background = ""; };
  }, []);

  useEffect(() => {
    const reveal = () => {
      (window as unknown as { __wayRevealed?: boolean }).__wayRevealed = true;
      window.dispatchEvent(new Event("way:revealed"));
    };
    if (reduced) { reveal(); annoncerPose(); return; }

    const timers: number[] = [];
    const lettersAt = FIRST_MS + LETTERS_AT;
    const handoffAt = lettersAt + (LETTERS.length - 1) * STEP_MS + PERCEIVED_MS + HOLD_MS;

    timers.push(window.setTimeout(() => setEncreGo(true), FIRST_MS));
    LETTERS.forEach((_, i) => {
      const at = lettersAt + i * STEP_MS;
      timers.push(window.setTimeout(() => setStep(i + 1), at));
      timers.push(window.setTimeout(() => setLanded(i + 1), at + LETTER_MS + SETTLE_PAD_MS));
    });
    timers.push(window.setTimeout(() => { introJouee = true; setPhase("handoff"); reveal(); }, handoffAt));
    timers.push(window.setTimeout(() => setPhase("home"), handoffAt + HANDOFF_MS));
    timers.push(window.setTimeout(() => { setSettled(true); annoncerPose(); }, handoffAt + TITLE_MS));

    /* On ne verrouille jamais l'entrée : un clic ou une touche pendant l'intro
       saute directement à la passation : la mascotte se pose nette, les
       lettres finissent leur course depuis leur position courante, et la
       sortie part de là. Tout est en transitions et pas en keyframes — une
       transition se recible depuis la valeur courante, une keyframe
       repartirait de zéro. */
    const skip = () => {
      /* uniquement pendant l'intro : sans cette garde, le premier clic sur
         l'accueil rejouerait la passation. */
      if (phaseRef.current !== "intro") return;
      window.removeEventListener("pointerdown", skip);
      window.removeEventListener("keydown", skip);
      timers.forEach(window.clearTimeout);
      setEncreGo(true);
      setEncreSaut(true);
      setStep(LETTERS.length);
      setLanded(LETTERS.length);
      introJouee = true;
      setPhase("handoff");
      reveal();
      timers.push(window.setTimeout(() => setPhase("home"), HANDOFF_MS));
      timers.push(window.setTimeout(() => { setSettled(true); annoncerPose(); }, TITLE_MS));
    };
    window.addEventListener("pointerdown", skip);
    window.addEventListener("keydown", skip);

    return () => {
      timers.forEach(window.clearTimeout);
      window.removeEventListener("pointerdown", skip);
      window.removeEventListener("keydown", skip);
    };
  }, [reduced]);

  /* Le décalage qui garde le mot centré pendant qu'il se construit : la moitié
     de ce qui reste caché à droite. Exact quelles que soient l'approche et les
     marges, parce qu'il ne compare que des bords réellement rendus — et
     rigoureusement 0 à la dernière étape, par construction et non par arrondi. */
  const shift = (() => {
    if (!edges) return 0;
    const k = Math.max(step, 1);
    if (k >= LETTERS.length) return 0;
    return (edges[LETTERS.length - 1] - edges[k - 1]) / 2;
  })();

  const homeIn = phase !== "intro";
  let motIndex = 0;

  return (
    <div className="snow relative min-h-[100svh] overflow-hidden">
      <ContactModal />

      {/* Le fond : la grille et ses motifs (voir SnowFond). UNE seule
          instance, partagée par l'intro et par l'accueil, donc rien ne saute
          au moment de la passation. Frère de .snow-intro et de .snow-home,
          jamais un enfant : c'est ce qui le laisse entrer dans le backdrop du
          bouton en verre. */}
      <SnowFond />

      {/* ── intro : la mascotte à l'encre, puis « way » lettre par lettre ── */}
      {phase !== "home" && (
        <div className="snow-intro" aria-hidden>
          <div className={`snow-intro-stage${phase === "handoff" ? " snow-intro--out" : ""}`}>
            {/* Mascotte au-dessus, mot en dessous : un logo empilé. Le bloc est
                centré d'un tenant par .snow-intro-lockup ; la mascotte reste
                sur l'axe pendant que le mot se recentre sous elle à chaque
                lettre. */}
            <div className="snow-intro-lockup">
              <div className="snow-intro-signe">
                <IntroEncre start={encreGo} skip={encreSaut} />
              </div>
              <div
                ref={wordRef}
                className="snow-intro-word"
                style={{ transform: `translate3d(${shift}px, 0, 0)` }}
              >
                {LETTERS.map((ch, i) => (
                  <span
                    key={ch}
                    ref={(el) => { letterRefs.current[i] = el; }}
                    className={
                      "snow-letter" +
                      (i < step ? " snow-letter--in" : "") +
                      (i < landed ? " snow-letter--landed" : "")
                    }
                  >
                    <span className="snow-letter-i">{ch}</span>
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── accueil ── */}
      <div
        className={`snow-home${homeIn ? " snow-home--in" : ""}${phase === "home" ? " snow-home--home" : ""}${settled ? " snow-home--settled" : ""}`}
        /* invisible ne veut pas dire inatteignable : sans `inert`, la
           tabulation entre dans un accueil qu'on ne voit pas encore. */
        {...(phase === "intro" ? ({ inert: "" } as Record<string, string>) : {})}
      >
        {/* Le fondu de la passation est porté par les enfants (.snow-fade) et
            jamais par ce conteneur : une opacité < 1 sur un ancêtre du bouton
            en verre le priverait de son backdrop-filter le temps de la
            passation. Nav sans fond : le verre est réservé au bouton, là où il
            attire l'œil — deux surfaces translucides superposées tueraient la
            lisibilité. Le header reste HORS de .snow-rise, pour que son
            position: fixed ne soit pas contenu par un ancêtre transformé.

            CE QUI EST ALIGNÉ, ET AVEC QUOI. La barre est une boîte de 880 px
            centrée sur l'axe de la page, donc sur celui du titre, et elle est
            désormais TENUE À SES DEUX BOUTS : la marque et les onglets à
            gauche, le CTA à droite. C'est ce qui règle d'un coup les deux
            défauts d'avant — le bouton collé aux onglets (8 px les séparaient),
            et une barre dont l'encre s'arrêtait au milieu parce que le côté
            gauche était vide. Ici l'encre commence au premier pixel de la
            mascotte et finit au bord de la pilule : les deux sont des bords
            pleins, donc centrer la boîte revient à centrer l'encre, sans la
            compensation optique que réclamait la version précédente.

            Le logo est celui de l'agence, tracé depuis le fichier fourni, et il
            fait EXACTEMENT la hauteur de la pilule : les deux bouts de la barre
            ont le même haut et le même bas, ce qui se lit comme deux serre-livres
            plutôt que comme deux objets posés au hasard. */}
        <header className="fixed inset-x-0 top-5 z-40 flex justify-center px-5">
          <nav className="snow-nav flex w-full max-w-[880px] items-center justify-between gap-4">
            <div className="flex items-center gap-4 md:gap-5">
              <a href="#top" aria-label="WAY Agency — retour en haut" className="snow-mark snow-fade">
                <WayLogo className="snow-logo" />
              </a>

              <div data-nav-links className="snow-fade hidden items-center md:flex">
                {NAV.map((n) => (
                  <a
                    key={n.label}
                    href={n.href}
                    aria-current={n.current ? "page" : undefined}
                    className="snow-tab snow-ui rounded-full px-3.5 py-2 text-[14px] transition-colors"
                    style={{ color: n.current ? "#0F0F0F" : "rgba(15,15,15,0.68)" }}
                    onMouseEnter={(e) => (e.currentTarget.style.color = "#0F0F0F")}
                    onMouseLeave={(e) => (e.currentTarget.style.color = n.current ? "#0F0F0F" : "rgba(15,15,15,0.68)")}
                  >
                    {n.label}
                  </a>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => openContact()}
              className="lg lg-press snow-fade whitespace-nowrap rounded-full px-5 py-2.5 text-[14px]"
            >
              <span className="lg-label sm:hidden">Rendez-vous</span>
              <span className="lg-label hidden sm:inline">Prendre rendez-vous</span>
            </button>
          </nav>
        </header>

        {/* Le héros : la promesse, ce qu'elle veut dire, puis la scène.
            Deux ressorts centrent le bloc dans l'écran ; quand la place
            manque, c'est la scène qui cède, par le bas (voir .snow-hero).
            Pas de .snow-fade ici : chaque mot du titre porte sa propre
            opacité, avec son flou. */}
        <main
          id="top"
          className="snow-rise snow-hero relative flex flex-col items-center px-6 text-center"
        >
          <div className="snow-hero-ressort snow-hero-ressort--haut" aria-hidden />
          <h1 className="snow-display" aria-label="votre entreprise mérite un cerveau">
            {TITRE.map((ligne, l) => (
              <span key={l} className="snow-ligne" aria-hidden>
                {ligne.map((mot, i) => {
                  const n = motIndex++;
                  return (
                    <span key={mot}>
                      {i > 0 && " "}
                      <span className="snow-mot" style={{ "--i": n } as CSSProperties}>{mot}</span>
                    </span>
                  );
                })}
              </span>
            ))}
          </h1>
          {/* Ce que la promesse veut dire, en une phrase. Il sort du flou
              après le dernier mot du titre, dans le même geste. */}
          <p className="snow-mot snow-lede" style={{ "--i": NB_MOTS } as CSSProperties}>
            Nous automatisons votre gestion administrative pour libérer votre
            temps et vous permettre de vous concentrer sur l’essentiel.
          </p>
          <SceneSerenite debut={NB_MOTS + 1} />
          <div className="snow-hero-ressort" aria-hidden />
        </main>
      </div>
    </div>
  );
}
