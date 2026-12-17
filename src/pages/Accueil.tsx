import { useEffect, useRef, useState } from "react";
import ContactModal, { openContact } from "@/components/site/ContactModal";
import { Tiles } from "@/components/ui/tiles";
import WayLogo from "@/components/site/WayLogo";
import IntroEncre, { ENCRE_MS } from "@/components/site/IntroEncre";

/* Accueil « neige » — fond #FFFAFA, encre #0F0F0F.

   Intro : une goutte d'encre noire se condense en logo de l'agence (voir
   IntroEncre). Elle remplace l'ancienne intro, où « way » arrivait lettre par
   lettre sous la mascotte : le logo complet contient déjà les deux, et les
   montrer à la suite aurait fait voir la marque deux fois.

   Passation : le logo se dématérialise PENDANT que l'accueil se matérialise.
   Il n'y a jamais d'image morte entre les deux, et le fond ne bouge pas
   puisqu'il est commun aux deux phases — une seule instance dans le DOM,
   jamais conditionnée par la phase, jamais remontée. */

/* Rythme de l'intro (ms). 3,80 s du chargement à l'accueil posé — la durée
   de l'intro précédente, que le rythme avait réglée.
      260  la première goutte naît — après le premier affichage, pour qu'elle
           n'apparaisse jamais sur une page encore blanche
     2360  le logo est net (ENCRE_MS = 2100 : gouttes, liquide, condensation)
     2980  fin de la respiration, la passation démarre
     3800  accueil posé, intro démontée
   620 ms de respiration suffisent à LIRE le logo : c'est une forme qu'on
   connaît déjà par la barre de navigation. */
const FIRST_MS = 260;      // avant la première goutte — couvre le premier paint
const HOLD_MS = 620;       // le logo net respire avant la passation
const HANDOFF_MS = 820;    // = la plus longue transition de la passation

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
  /* "intro" → "handoff" (les deux se croisent) → "home" (l'intro sort du DOM) */
  const [phase, setPhase] = useState<"intro" | "handoff" | "home">(reduced ? "home" : "intro");
  const phaseRef = useRef(phase);
  useEffect(() => { phaseRef.current = phase; }, [phase]);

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
    const handoffAt = FIRST_MS + ENCRE_MS + HOLD_MS;

    timers.push(window.setTimeout(() => setEncreGo(true), FIRST_MS));
    timers.push(window.setTimeout(() => { setPhase("handoff"); reveal(); }, handoffAt));
    timers.push(window.setTimeout(() => setPhase("home"), handoffAt + HANDOFF_MS));

    /* On ne verrouille jamais l'entrée : un clic ou une touche pendant l'intro
       saute directement à la passation : l'encre se pose net à sa forme
       finale, et la sortie part de là. La sortie est en transitions et pas en
       keyframes — une transition se recible depuis la valeur courante, une
       keyframe repartirait de zéro. */
    const skip = () => {
      /* uniquement pendant l'intro : sans cette garde, le premier clic sur
         l'accueil rejouerait la passation. */
      if (phaseRef.current !== "intro") return;
      window.removeEventListener("pointerdown", skip);
      window.removeEventListener("keydown", skip);
      timers.forEach(window.clearTimeout);
      setEncreGo(true);
      setEncreSaut(true);
      setPhase("handoff");
      reveal();
      timers.push(window.setTimeout(() => setPhase("home"), HANDOFF_MS));
    };
    window.addEventListener("pointerdown", skip);
    window.addEventListener("keydown", skip);

    return () => {
      timers.forEach(window.clearTimeout);
      window.removeEventListener("pointerdown", skip);
      window.removeEventListener("keydown", skip);
    };
  }, [reduced]);
  const homeIn = phase !== "intro";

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

      {/* ── intro : l'encre qui devient le logo ── */}
      {phase !== "home" && (
        <div className="snow-intro" aria-hidden>
          <div className={`snow-intro-stage${phase === "handoff" ? " snow-intro--out" : ""}`}>
            <IntroEncre start={encreGo} skip={encreSaut} />
          </div>
        </div>
      )}

      {/* ── accueil ── */}
      <div
        className={`snow-home${homeIn ? " snow-home--in" : ""}${phase === "home" ? " snow-home--settled" : ""}`}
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

        {/* Le héros : la promesse, puis ce qu'elle veut dire concrètement. Le
            padding bas remonte le bloc d'environ 3 % de la hauteur d'écran :
            un bloc centré mathématiquement dans un plein écran se lit
            toujours trop bas. C'est la seule asymétrie volontaire de la page,
            et c'est elle qui la fait paraître symétrique. */}
        <main
          id="top"
          className="snow-rise snow-fade relative flex min-h-[100svh] flex-col items-center justify-center px-6 pb-[clamp(1rem,4svh,3rem)] text-center"
        >
          <h1 className="snow-display">
            Votre entreprise mérite un <span className="snow-script">cerveau</span>
          </h1>
          <p className="snow-lede">
            Nous automatisons votre gestion administrative pour libérer votre
            temps et vous permettre de vous concentrer sur l’essentiel.
          </p>
        </main>
      </div>
    </div>
  );
}
