import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import ContactModal, { openContact } from "@/components/site/ContactModal";
import { Tiles } from "@/components/ui/tiles";
import WayLogo from "@/components/site/WayLogo";
import IntroEncre, { ENCRE_MS } from "@/components/site/IntroEncre";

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

   Passation : le logo se dématérialise PENDANT que l'accueil se matérialise.
   Il n'y a jamais d'image morte entre les deux, et le fond ne bouge pas
   puisqu'il est commun aux deux phases — une seule instance dans le DOM,
   jamais conditionnée par la phase, jamais remontée. */

const LETTERS = ["w", "a", "y"] as const;

/* Le titre, mot par mot : chaque mot sort du flou à son tour. Deux lignes
   écrites en dur — la coupure ne dépend ni de la largeur d'écran ni d'une
   largeur maximale réglée au dixième d'em. */
const TITRE = [["votre", "entreprise"], ["mérite", "un", "cerveau"]] as const;

/* Rythme de l'intro (ms depuis le chargement). 4,9 s jusqu'à l'accueil posé.
      250  la tache naît — après le premier affichage, pour qu'elle
           n'apparaisse jamais sur une page encore blanche
     1500  départ « w » — la mascotte finit de se condenser pendant que les
           lettres arrivent : les deux temps se chevauchent, il n'y a pas
           d'attente entre eux
     1980  départ « a »
     2460  départ « y »
     2350  mascotte nette (ENCRE_MS = 2100)
     3260  « y » perçue posée
     4080  fin de la respiration, la passation démarre
     4900  intro démontée ; le titre finit de sortir du flou à 5,9 s
   La passation reste calée sur l'atterrissage PERÇU d'une lettre (800 ms) et
   non sur la fin nominale de sa transition (1700 ms) : sous --snow-land, la
   lettre a fait 95 % de sa course à mi-temps, le reste est un tassement
   sub-pixel qui se termine SOUS la sortie. */
const FIRST_MS = 250;      // avant la tache — couvre le premier paint
const LETTERS_AT = 1250;   // départ de « w », compté depuis la tache
const STEP_MS = 480;       // écart entre deux DÉPARTS de lettre
const LETTER_MS = 1700;    // = transition transform de .snow-letter-i
const PERCEIVED_MS = 800;  // atterrissage PERÇU (cf. ci-dessus)
const HOLD_MS = 820;       // le logo complet respire
const HANDOFF_MS = 820;    // = la plus longue transition de la sortie de l'intro
const TITLE_MS = 1850;     // = dernier mot du titre : délai + transition
const SETTLE_PAD_MS = 50;  // marge avant de retirer le calque d'une lettre posée

const NAV = [
  { label: "Accueil", href: "#top", current: true },
  { label: "Réalisations", href: "#realisations" },
  { label: "Services", href: "#services" },
  { label: "Kairos", href: "#kairos" },
];

export default function Accueil() {
  const reduced =
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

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
    if (reduced) { reveal(); return; }

    const timers: number[] = [];
    const lettersAt = FIRST_MS + LETTERS_AT;
    const handoffAt = lettersAt + (LETTERS.length - 1) * STEP_MS + PERCEIVED_MS + HOLD_MS;

    timers.push(window.setTimeout(() => setEncreGo(true), FIRST_MS));
    LETTERS.forEach((_, i) => {
      const at = lettersAt + i * STEP_MS;
      timers.push(window.setTimeout(() => setStep(i + 1), at));
      timers.push(window.setTimeout(() => setLanded(i + 1), at + LETTER_MS + SETTLE_PAD_MS));
    });
    timers.push(window.setTimeout(() => { setPhase("handoff"); reveal(); }, handoffAt));
    timers.push(window.setTimeout(() => setPhase("home"), handoffAt + HANDOFF_MS));
    timers.push(window.setTimeout(() => setSettled(true), handoffAt + TITLE_MS));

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
      setPhase("handoff");
      reveal();
      timers.push(window.setTimeout(() => setPhase("home"), HANDOFF_MS));
      timers.push(window.setTimeout(() => setSettled(true), TITLE_MS));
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

      {/* Le fond : la grille. UNE seule instance, partagée par l'intro et par
          l'accueil, donc rien ne saute au moment de la passation. Frère de
          .snow-intro et de .snow-home, jamais un enfant : c'est ce qui le
          laisse entrer dans le backdrop du bouton en verre.

          ATTENTION AUX NOMS DE PROPS : ils sont inversés par rapport à ce
          qu'on voit. `rows` compte les éléments du conteneur flex, qui se
          posent HORIZONTALEMENT — c'est donc le nombre de colonnes à l'écran.
          `cols` compte leurs enfants, empilés verticalement : c'est le nombre
          de lignes.

          TROIS RÉGLAGES PASSENT PAR tileClassName, ET AUCUN NE TOUCHE AU
          COMPOSANT. `cn` est bâti sur twMerge, donc la dernière classe gagne
          sur une même propriété — on peut écraser la taille et les bordures
          par l'extérieur :
            · w-14/md:w-20 remplace le module de 36/48 px par 56/80 px ;
            · border-0 efface TOUTES les bordures. La verticale n'est plus un
              filet plat : c'est un dégradé peint dans la case elle-même, par
              `.snow-tiles > div > div` dans la feuille de style. Une bordure ne
              peut pas être un dégradé, et c'est le dégradé qui fait la lame.
          Les cases restent des cases : invisibles, mais toujours survolables.
          C'est ce qui fait qu'un rectangle s'allume entre deux lames — et
          comme la lame est peinte DANS la case, elle dérive avec elle. Une
          grille de survol immobile sous des lignes qui bougent se verrait au
          premier passage de souris. */}
      <div className="snow-bg" aria-hidden>
        {/* LES MOTIFS — six champs de rubans en dégradé, portés par deux
            calques, qui traversent lentement la page et battent entre eux.
            Une période ne contient plus un ruban mais une phrase — un large
            puis un fin, une onde seule, un doublet serré suivi d'un halo
            lointain — et chaque calque respire sa propre opacité sur une
            période longue qui n'est celle d'aucune autre. Des champs
            s'éteignent, d'autres reviennent, jamais dans le même ordre.

            L'ORDRE DANS LE DOM EST LE PROPOS. Ce calque-ci est AVANT <Tiles>,
            donc SOUS les lames : une lumière qui vient du fond et que le verre
            filtre. L'autre est après, donc DESSUS : un reflet posé sur la
            surface. Les deux à la même place donneraient deux fois la même
            chose et la page resterait plate. */}
        <i className="snow-motif snow-motif-a" />

        <Tiles
          rows={30}
          cols={18}
          tileSize="md"
          className="snow-tiles"
          tileClassName="w-14 h-14 md:w-20 md:h-20 border-0"
        />

        {/* Le second calque, par-dessus les lames — il les teinte au passage.
            Un motif qui n'atteint pas ce qu'il traverse n'est pas une lumière :
            posé uniquement dessous, il n'aurait coloré que les intervalles
            blancs et les arêtes seraient restées grises au milieu du champ. */}
        <i className="snow-motif snow-motif-b" />
      </div>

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

        {/* Le héros : la promesse, seule. Le padding bas remonte le bloc
            d'environ 3 % de la hauteur d'écran : un bloc centré
            mathématiquement dans un plein écran se lit toujours trop bas.
            C'est la seule asymétrie volontaire de la page, et c'est elle qui
            la fait paraître symétrique.
            Pas de .snow-fade ici : chaque mot du titre porte sa propre
            opacité, avec son flou. */}
        <main
          id="top"
          className="snow-rise relative flex min-h-[100svh] flex-col items-center justify-center px-6 pb-[clamp(1rem,4svh,3rem)] text-center"
        >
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
        </main>
      </div>
    </div>
  );
}
