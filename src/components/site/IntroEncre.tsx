import { useCallback, useEffect, useRef } from "react";
import WayLogo, { WAY_LOGO_D, WAY_LOGO_H, WAY_LOGO_W } from "./WayLogo";

/* L'intro : une goutte d'encre noire qui se condense en logo de l'agence.

   LE PRINCIPE. Tout ce qui est dessiné ici passe dans un filtre d'ENCRE : un
   flou gaussien, puis un seuil sur l'alpha. Le flou fait « couler » les
   formes les unes vers les autres ; le seuil coupe net là où l'alpha flouté
   passe la moitié. Deux gouttes qui s'approchent se touchent donc par un pont
   avant de fusionner, et les bords restent francs — c'est ce qui se lit comme
   un liquide, et pas comme un flou.

   LA SÉQUENCE, en trois temps (ms depuis le départ) :
     0 → 900     une goutte naît au centre ; deux gouttelettes arrivent de
                 part et d'autre, se lient à elle par un pont, et fusionnent ;
     520 → 1500  le logo naît DANS la goutte, à 14 % de sa taille, et s'étale
                 jusqu'à sa taille réelle ; le flou monte, la goutte se résorbe
                 dans la masse : tout n'est plus qu'un liquide ;
     820 → 1950  le flou décroît, et le liquide se CONDENSE en logo : la
                 mascotte et « way », épais, sortent d'abord ; l'œil, les
                 contreformes et les fûts fins de « Agency » en dernier.
   Puis, de 1930 à 2090 ms, le logo vectoriel net monte par-dessus la version
   filtrée, qui est retirée ensuite. Au seuil de 0,5, un contour flouté puis
   seuillé tombe exactement sur le contour d'origine : les deux se superposent,
   la bascule ne se voit pas.

   UNE GOUTTE NE SE VOIT QUE SI ELLE PASSE LE SEUIL. Le centre d'un disque de
   rayon r, flouté d'un écart-type σ, vaut 1 − e^(−r²/2σ²) ; il dépasse 0,47
   seulement si r > 1,13 σ. Les gouttelettes font 4,6 et 3,8 pour σ = 2,4 —
   au-dessus. Un premier réglage (3,4 et 2,6 pour σ = 3) les laissait sous le
   seuil : elles étaient invisibles, il ne restait qu'un fantôme gris.

   LE FLOU DÉCROÎT GÉOMÉTRIQUEMENT et à vitesse régulière : chaque division
   par deux prend le même temps (≈ 245 ms, de 6 à 0,22). Chaque division
   révèle un niveau de détail plus fin, c'est donc là qu'il faut du temps. Un
   premier réglage en ease-in-out accélérait justement au milieu : les lettres
   sortaient du liquide en 250 ms, d'un coup.

   AUCUN RENDU REACT PAR IMAGE : la boucle écrit directement les attributs des
   nœuds SVG. React ne voit que deux états, « partir » et « finir ».

   LA ZONE FLOUTÉE SUIT L'ENCRE. Le coût d'un flou est proportionnel à sa
   surface, et il est payé à chaque image. Une zone de filtre fixe flouterait
   tout le cadre du logo, marges comprises, même quand il n'y a qu'une goutte
   au centre. Elle est donc recalculée à chaque image : la boîte de ce qui est
   réellement dessiné, élargie de 3σ (au-delà, le flou ne pèse plus rien sous
   le seuil). C'est surtout Safari qui en profite, qui calcule les filtres SVG
   sur le processeur.

   `skip` saute à l'état final immédiatement (un clic pendant l'intro). */

export const ENCRE_MS = 2100;

/* la marge autour du logo dans la zone filtrée : le flou déborde de ~3σ, et un
   filtre rogné dessine des bords droits — exactement ce qu'il faut éviter */
const M = 30;
const VB_W = WAY_LOGO_W + 2 * M;
const VB_H = WAY_LOGO_H + 2 * M;
const CX = WAY_LOGO_W / 2;
const CY = WAY_LOGO_H / 2;

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const span = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
const outCubic = (u: number) => 1 - (1 - u) ** 3;
const inOutCubic = (u: number) => (u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2);
/* sinus : un départ et un arrêt doux, une vitesse presque constante entre les
   deux — pour la condensation, où la régularité compte plus que l'élan */
const inOutSine = (u: number) => -(Math.cos(Math.PI * u) - 1) / 2;
/* un léger dépassement : la goutte gonfle un peu plus qu'il ne faut puis se
   tasse — la tension de surface d'un liquide, pas un rebond de dessin animé */
const outBack = (u: number) => { const c = 1.2; return 1 + (c + 1) * (u - 1) ** 3 + c * (u - 1) ** 2; };
const lerp = (a: number, b: number, u: number) => a + (b - a) * u;

type Etat = {
  s: number;                                     // écart-type du flou (unités de viewBox)
  gouttes: [number, number, number][];           // cx, cy, r
  logoOpacite: number; logoEchelle: number;
  encre: number; net: number;                    // opacités des deux couches
};

function etat(t: number): Etat {
  /* la goutte mère, au centre : elle gonfle, puis se résorbe dans le logo */
  const r0 = t < 760 ? 7 * outBack(span(t, 0, 380)) : 7 * (1 - inOutCubic(span(t, 760, 1150)));
  /* deux gouttelettes qui arrivent de part et d'autre et s'y fondent */
  const uA = inOutCubic(span(t, 160, 620));
  const rA = 4.6 * outCubic(span(t, 60, 260)) * (1 - span(t, 620, 820));
  const uB = inOutCubic(span(t, 240, 700));
  const rB = 3.8 * outCubic(span(t, 150, 330)) * (1 - span(t, 700, 900));

  /* le flou : gouttes (2,4) → liquide (6) → condensation géométrique (0,22) */
  let s: number;
  if (t < 520) s = 2.4;
  else if (t < 820) s = lerp(2.4, 6, inOutCubic(span(t, 520, 820)));
  else s = 6 * (0.22 / 6) ** inOutSine(span(t, 820, 1950));

  return {
    s,
    gouttes: [
      [CX, CY, Math.max(0, r0)],
      [lerp(CX - 44, CX, uA), lerp(CY - 17, CY, uA), rA],
      [lerp(CX + 42, CX, uB), lerp(CY + 15, CY, uB), rB],
    ],
    logoOpacite: span(t, 520, 620),
    logoEchelle: lerp(0.14, 1, outCubic(span(t, 520, 1500))),
    /* PAS un fondu enchaîné : deux formes identiques à 50 % d'opacité chacune
       ne couvrent pas 100 % mais 1 − 0,5 × 0,5 = 75 %, et le logo passerait
       au gris au milieu de la bascule — c'est ce que montrait le premier
       réglage. La couche liquide reste pleine ; le logo net monte PAR-DESSUS,
       et le liquide n'est retiré qu'une fois le net à 100 %. */
    encre: 1,
    net: span(t, 1930, 2090),
  };
}

export default function IntroEncre({ start, skip }: { start: boolean; skip: boolean }) {
  const flou = useRef<SVGFEGaussianBlurElement | null>(null);
  const filtre = useRef<SVGFilterElement | null>(null);
  const gouttes = useRef<(SVGCircleElement | null)[]>([]);
  const logo = useRef<SVGGElement | null>(null);
  const encre = useRef<SVGSVGElement | null>(null);
  const net = useRef<HTMLDivElement | null>(null);
  const fini = useRef(false);

  /* stables d'un rendu à l'autre : elles ne lisent que des refs */
  const appliquer = useCallback((e: Etat) => {
    flou.current?.setAttribute("stdDeviation", e.s.toFixed(3));
    /* la zone du filtre : la boîte de l'encre réellement dessinée, + 3σ */
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    if (e.logoOpacite > 0) {
      const hx = (WAY_LOGO_W / 2) * e.logoEchelle, hy = (WAY_LOGO_H / 2) * e.logoEchelle;
      x0 = CX - hx; x1 = CX + hx; y0 = CY - hy; y1 = CY + hy;
    }
    for (const [x, y, r] of e.gouttes) {
      if (r <= 0) continue;
      x0 = Math.min(x0, x - r); x1 = Math.max(x1, x + r);
      y0 = Math.min(y0, y - r); y1 = Math.max(y1, y + r);
    }
    if (filtre.current && x1 > x0) {
      const m = 3 * e.s + 1;
      const fx = Math.max(-M, x0 - m), fy = Math.max(-M, y0 - m);
      const fw = Math.min(WAY_LOGO_W + M, x1 + m) - fx, fh = Math.min(WAY_LOGO_H + M, y1 + m) - fy;
      filtre.current.setAttribute("x", fx.toFixed(2));
      filtre.current.setAttribute("y", fy.toFixed(2));
      filtre.current.setAttribute("width", fw.toFixed(2));
      filtre.current.setAttribute("height", fh.toFixed(2));
    }
    e.gouttes.forEach(([x, y, r], i) => {
      const c = gouttes.current[i];
      if (!c) return;
      c.setAttribute("cx", x.toFixed(3));
      c.setAttribute("cy", y.toFixed(3));
      c.setAttribute("r", r.toFixed(3));
    });
    if (logo.current) {
      logo.current.setAttribute("opacity", e.logoOpacite.toFixed(3));
      logo.current.setAttribute(
        "transform",
        `translate(${CX} ${CY}) scale(${e.logoEchelle.toFixed(4)}) translate(${-CX} ${-CY})`,
      );
    }
    if (encre.current) encre.current.style.opacity = String(e.encre);
    if (net.current) net.current.style.opacity = String(e.net);
  }, []);

  /* l'état final : le logo net seul. La couche filtrée sort du rendu — un
     filtre laissé à opacité nulle serait encore recalculé à chaque peinture. */
  const terminer = useCallback(() => {
    if (fini.current) return;
    fini.current = true;
    appliquer(etat(ENCRE_MS));
    if (encre.current) encre.current.style.display = "none";
  }, [appliquer]);

  useEffect(() => {
    if (!start || fini.current) return;
    let raf = 0;
    let t0 = -1;
    const image = (now: number) => {
      /* sauté par un clic entre deux images : la boucle s'arrête là. Sans
         cette garde, l'image suivante réécrivait un état intermédiaire par-
         dessus l'état final — le logo net retombait à 0 et la passation
         partait sur un écran vide. */
      if (fini.current) return;
      if (t0 < 0) t0 = now;
      const t = now - t0;
      if (t >= ENCRE_MS) { terminer(); return; }
      appliquer(etat(t));
      raf = requestAnimationFrame(image);
    };
    raf = requestAnimationFrame(image);
    return () => cancelAnimationFrame(raf);
  }, [start, appliquer, terminer]);

  useEffect(() => { if (skip) terminer(); }, [skip, terminer]);

  return (
    <div className="snow-encre" aria-hidden>
      <svg
        ref={encre}
        className="snow-encre-liquide"
        viewBox={`${-M} ${-M} ${VB_W} ${VB_H}`}
        focusable="false"
      >
        <defs>
          {/* sRGB et pas linearRGB (le défaut) : en lumière linéaire, le seuil
              ne tomberait plus à mi-chemin du flou, et le contour final ne
              coïnciderait pas avec celui du logo net. */}
          <filter
            ref={filtre}
            id="snow-encre-filtre"
            filterUnits="userSpaceOnUse"
            x={CX - 10} y={CY - 10} width={20} height={20}
            colorInterpolationFilters="sRGB"
          >
            <feGaussianBlur ref={flou} in="SourceGraphic" stdDeviation="2.4" />
            {/* alpha' = 19·alpha − 9 : le seuil tombe à 0,47, sur une rampe
                de 0,05 — assez raide pour un bord franc, assez douce pour
                garder un antialiasing */}
            <feColorMatrix values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 19 -9" />
          </filter>
        </defs>
        <g filter="url(#snow-encre-filtre)" fill="#0F0F0F">
          <g ref={logo} opacity="0">
            <path fillRule="evenodd" d={WAY_LOGO_D} />
          </g>
          {[0, 1, 2].map((i) => (
            <circle key={i} ref={(el) => { gouttes.current[i] = el; }} cx={CX} cy={CY} r="0" />
          ))}
        </g>
      </svg>
      <div ref={net} className="snow-encre-net" style={{ opacity: 0 }}>
        <WayLogo />
      </div>
    </div>
  );
}
