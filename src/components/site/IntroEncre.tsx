import { useCallback, useEffect, useRef } from "react";
import { MASCOTTE } from "./introGeometrie";

/* L'intro, premier temps : une tache d'encre noire qui devient la mascotte.
   Les lettres de « way » suivent, une par une, en vrai texte — elles vivent
   dans Accueil, pas ici.

   LE PRINCIPE. Tout ce qui est dessiné ici passe dans un filtre d'ENCRE : un
   flou gaussien, puis un seuil sur l'alpha. Le flou fait couler les formes les
   unes vers les autres ; le seuil coupe net là où l'alpha flouté passe la
   moitié. Deux gouttes qui s'approchent se touchent donc par un pont avant de
   fusionner — c'est ce qui se lit comme un liquide, et pas comme un flou.

   LA SÉQUENCE (ms de chronologie, 2100 au total, jouée en 2900 — voir
   RYTHME) :
     0 → 480      une tache naît là où sera le ventre de la mascotte, gonfle
                  un peu trop et se tasse, en ondulant ;
     150 → 1000   en gonflant, elle projette deux gouttelettes qui s'en
                  détachent par un filet, puis la tension de surface les
                  rappelle et elles refusionnent ;
     440 → 1600   la mascotte sort de la tache en grandissant depuis son
                  ventre, la tache se résorbe en elle ;
     460 → 1900   le flou monte puis décroît géométriquement : le liquide se
                  CONDENSE en forme nette ;
     1900 → 2060  le tracé net (même tracé, sans filtre) monte par-dessus.

   LA QUALITÉ DU BORD — LE SEUIL S'ADAPTE AU FLOU. Avec un seuil fixe
   (alpha' = 19·alpha − 9), la largeur du bord dépend du flou : large flou,
   bord doux ; flou faible, la rampe tombe sous le pixel et le contour
   crénelle — c'était l'escalier visible sur la mascotte pendant la fin de la
   condensation. Ici la pente est recalculée à chaque image pour que le bord
   fasse UN pixel d'écran, quelle que soit la taille d'affichage et la densité
   de l'écran : la pente d'un échelon flouté vaut 1/(σ·√2π) par pixel, donc
   une pente k = σ_px·√2π donne un bord d'un pixel. Quand le flou tend vers
   zéro, k tend vers 1 : le filtre devient l'identité, et la bascule vers le
   tracé net ne peut plus se voir.

   CE QUI A ÉTÉ APPRIS SUR LES VERSIONS PRÉCÉDENTES, ET GARDÉ :
     · une goutte ne se voit que si son rayon dépasse 1,18 σ (le centre d'un
       disque flouté vaut 1 − e^(−r²/2σ²), le seuil est à 0,5) — tous les
       rayons ci-dessous sont au-dessus ;
     · pas de fondu enchaîné entre liquide et net : deux formes à 50 % ne
       couvrent que 75 %, le bloc passait au gris. Le liquide reste plein, le
       net monte par-dessus ;
     · la boucle s'arrête dès que l'animation est finie ou sautée, sinon elle
       réécrit un état intermédiaire par-dessus l'état final ;
     · la zone floutée suit l'encre réellement dessinée, + 3σ : le coût d'un
       flou est proportionnel à sa surface, payé à chaque image.

   AUCUN RENDU REACT PAR IMAGE : la boucle écrit les attributs SVG directement.
   `skip` saute à l'état final (un clic pendant l'intro). */

/* La chronologie est écrite sur 2100 ms (les temps ci-dessus) et jouée
   1,38 fois plus lentement : 2900 ms. Un rythme se ralentit en entier — la
   tache, les gouttelettes, l'ondulation et la condensation gardent leurs
   rapports entre elles ; on ne fait qu'étirer le temps. Plus lente, la
   condensation laisse lire chaque niveau de détail : la silhouette, les
   oreilles, puis l'œil. */
const BASE_MS = 2100;
export const ENCRE_MS = 2900;
const RYTHME = ENCRE_MS / BASE_MS;

const { cx: MCX, w: MW, h: MH, ventreX: VX, ventreY: VY } = MASCOTTE;
const MX0 = MCX - MW / 2;                 // bord gauche de la mascotte
/* marge autour de la mascotte dans la zone filtrée : les gouttelettes partent
   de là, plus 3σ au plus fort */
const M = 46;
const VB_X = MX0 - M, VB_Y = -M, VB_W = MW + 2 * M, VB_H = MH + 2 * M;

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const span = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
const lerp = (a: number, b: number, u: number) => a + (b - a) * u;
const outCubic = (u: number) => 1 - (1 - u) ** 3;
const outQuart = (u: number) => 1 - (1 - u) ** 4;
const inOutCubic = (u: number) => (u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2);
const inOutSine = (u: number) => -(Math.cos(Math.PI * u) - 1) / 2;
/* un léger dépassement : la tache gonfle un peu trop puis se tasse — la tension
   de surface d'un liquide, pas un rebond de dessin animé */
const outBack = (u: number) => { const c = 1.2; return 1 + (c + 1) * (u - 1) ** 3 + c * (u - 1) ** 2; };

/* les deux gouttelettes : la tache les PROJETTE en gonflant, puis la tension
   de surface les rappelle et elles y refusionnent. Nées dans la tache, elles
   n'apparaissent jamais d'un coup — une goutte qui surgit du vide, à la
   taille où le seuil la rend visible, se lit comme un point qui clignote.
   Direction (unitaire), distance au plus loin, rayon. Chacune traîne deux
   gouttes plus petites, en retard : le filtre les fond en un filet qui
   s'étire et casse à l'aller, et se reforme au retour. */
const SATELLITES = [
  { dx: -0.86, dy: -0.51, d: 36, r: 8.6, depart: 150 },
  { dx: 0.9, dy: 0.44, d: 32, r: 7.8, depart: 210 },
];
const ALLER_MS = 380, RETOUR_AT = 430, RETOUR_MS = 360;
const TRAINE = [{ retard: 45, k: 0.74 }, { retard: 90, k: 0.52 }];

type Tache = { cx: number; cy: number; rx: number; ry: number };
type Etat = { flou: number; tache: Tache; gouttes: [number, number, number][]; o: number; s: number; net: number };

function satellite(t: number, sat: (typeof SATELLITES)[number], retard: number, k: number): [number, number, number] {
  const d0 = sat.depart + retard;
  const aller = outCubic(span(t, d0, d0 + ALLER_MS));
  const retour = inOutCubic(span(t, d0 + RETOUR_AT, d0 + RETOUR_AT + RETOUR_MS));
  const dist = sat.d * aller * (1 - retour);
  /* une trajectoire légèrement courbe : une goutte qui file en ligne droite
     se lit comme un objet téléguidé */
  const courbe = Math.sin(Math.PI * aller) * (1 - retour) * 5;
  const x = VX + sat.dx * dist - sat.dy * courbe;
  const y = VY + sat.dy * dist + sat.dx * courbe;
  const r = sat.r * k * (1 - 0.35 * span(t, d0 + RETOUR_AT + RETOUR_MS - 160, d0 + RETOUR_AT + RETOUR_MS));
  /* tant qu'elle est dans la tache, elle n'existe pas : r = 0 avant le départ
     et après la fusion */
  return [x, y, t < d0 || t > d0 + RETOUR_AT + RETOUR_MS ? 0 : r];
}

function etat(t: number): Etat {
  /* la tache, au ventre : elle gonfle, ondule (amortie), puis se résorbe dans
     la mascotte qui grandit autour d'elle */
  const r = t < 820 ? 18 * outBack(span(t, 0, 480)) : 18 * (1 - inOutCubic(span(t, 820, 1380)));
  const onde = 0.07 * Math.sin((2 * Math.PI * t) / 420) * Math.exp(-t / 650);
  const tache = { cx: VX, cy: VY, rx: Math.max(0, r * (1 + onde)), ry: Math.max(0, r * (1 - onde)) };

  const gouttes: [number, number, number][] = [];
  SATELLITES.forEach((sat) => {
    gouttes.push(satellite(t, sat, 0, 1));
    TRAINE.forEach(({ retard, k }) => gouttes.push(satellite(t, sat, retard, k)));
  });

  /* le flou : gouttes (4,5) → liquide (6,5) → condensation géométrique (0,2).
     Chaque division par deux du flou révèle un niveau de détail de plus —
     la silhouette, puis les oreilles, puis l'œil. */
  let flou: number;
  if (t < 460) flou = 4.5;
  else if (t < 760) flou = lerp(4.5, 6.5, inOutSine(span(t, 460, 760)));
  else flou = 6.5 * (0.2 / 6.5) ** inOutSine(span(t, 760, 1900));

  return {
    flou, tache, gouttes,
    o: span(t, 440, 520),
    s: lerp(0.18, 1, outQuart(span(t, 440, 1600))),
    net: span(t, 1900, 2060),
  };
}

export default function IntroEncre({ start, skip }: { start: boolean; skip: boolean }) {
  const flouRef = useRef<SVGFEGaussianBlurElement | null>(null);
  const seuilRef = useRef<SVGFEColorMatrixElement | null>(null);
  const filtre = useRef<SVGFilterElement | null>(null);
  const gouttes = useRef<(SVGCircleElement | null)[]>([]);
  const tacheRef = useRef<SVGEllipseElement | null>(null);
  const forme = useRef<SVGPathElement | null>(null);
  const encre = useRef<SVGSVGElement | null>(null);
  const net = useRef<SVGSVGElement | null>(null);
  const fini = useRef(false);
  /* pixels d'écran (physiques) par unité du dessin — c'est ce qui règle la
     pente du seuil */
  const pxParUnite = useRef(1);

  const mesurer = useCallback(() => {
    const el = encre.current;
    if (!el) return;
    const w = el.getBoundingClientRect().width;
    if (w > 0) pxParUnite.current = (w / VB_W) * (window.devicePixelRatio || 1);
  }, []);

  /* stables d'un rendu à l'autre : elles ne lisent que des refs */
  const appliquer = useCallback((e: Etat) => {
    flouRef.current?.setAttribute("stdDeviation", e.flou.toFixed(3));
    /* le seuil : un bord d'un pixel d'écran, centré sur alpha = 0,5 */
    const k = Math.max(1, e.flou * pxParUnite.current * 2.5066);
    seuilRef.current?.setAttribute(
      "values",
      `1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 ${k.toFixed(3)} ${(0.5 - 0.5 * k).toFixed(3)}`,
    );

    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const T = e.tache, el = tacheRef.current;
    if (el) {
      el.setAttribute("cx", T.cx.toFixed(2)); el.setAttribute("cy", T.cy.toFixed(2));
      el.setAttribute("rx", T.rx.toFixed(2)); el.setAttribute("ry", T.ry.toFixed(2));
    }
    if (T.rx > 0) { x0 = T.cx - T.rx; x1 = T.cx + T.rx; y0 = T.cy - T.ry; y1 = T.cy + T.ry; }
    e.gouttes.forEach(([x, y, r], i) => {
      const c = gouttes.current[i];
      if (c) { c.setAttribute("cx", x.toFixed(2)); c.setAttribute("cy", y.toFixed(2)); c.setAttribute("r", Math.max(0, r).toFixed(2)); }
      if (r > 0) { x0 = Math.min(x0, x - r); x1 = Math.max(x1, x + r); y0 = Math.min(y0, y - r); y1 = Math.max(y1, y + r); }
    });
    const p = forme.current;
    if (p) {
      p.setAttribute("opacity", e.o.toFixed(3));
      p.setAttribute("transform", `translate(${VX} ${VY}) scale(${e.s.toFixed(4)}) translate(${-VX} ${-VY})`);
    }
    if (e.o > 0) {
      /* la boîte de la mascotte, mise à l'échelle autour du ventre */
      x0 = Math.min(x0, VX + (MX0 - VX) * e.s); x1 = Math.max(x1, VX + (MX0 + MW - VX) * e.s);
      y0 = Math.min(y0, VY + (0 - VY) * e.s); y1 = Math.max(y1, VY + (MH - VY) * e.s);
    }
    /* la zone du filtre : la boîte de l'encre réellement dessinée, + 3σ */
    if (filtre.current && x1 > x0) {
      const m = 3 * e.flou + 1;
      const fx = Math.max(VB_X, x0 - m), fy = Math.max(VB_Y, y0 - m);
      filtre.current.setAttribute("x", fx.toFixed(2));
      filtre.current.setAttribute("y", fy.toFixed(2));
      filtre.current.setAttribute("width", (Math.min(VB_X + VB_W, x1 + m) - fx).toFixed(2));
      filtre.current.setAttribute("height", (Math.min(VB_Y + VB_H, y1 + m) - fy).toFixed(2));
    }
    /* PAS de fondu enchaîné : la couche liquide reste pleine, le net monte
       par-dessus (deux formes à 50 % ne couvriraient que 75 %) */
    if (net.current) net.current.style.opacity = String(e.net);
  }, []);

  /* l'état final : le tracé net seul. La couche filtrée sort du rendu — un
     filtre laissé à opacité nulle serait encore recalculé à chaque peinture. */
  const terminer = useCallback(() => {
    if (fini.current) return;
    fini.current = true;
    appliquer(etat(BASE_MS));
    if (encre.current) encre.current.style.display = "none";
  }, [appliquer]);

  useEffect(() => {
    mesurer();
    window.addEventListener("resize", mesurer);
    return () => window.removeEventListener("resize", mesurer);
  }, [mesurer]);

  useEffect(() => {
    if (!start || fini.current) return;
    let raf = 0;
    let t0 = -1;
    const image = (now: number) => {
      /* sautée par un clic entre deux images : la boucle s'arrête là */
      if (fini.current) return;
      if (t0 < 0) t0 = now;
      const t = now - t0;
      if (t >= ENCRE_MS) { terminer(); return; }
      appliquer(etat(t / RYTHME));
      raf = requestAnimationFrame(image);
    };
    raf = requestAnimationFrame(image);
    return () => cancelAnimationFrame(raf);
  }, [start, appliquer, terminer]);

  useEffect(() => { if (skip) terminer(); }, [skip, terminer]);

  const viewBox = `${VB_X} ${VB_Y} ${VB_W} ${VB_H}`;
  /* la boîte EST l'encre de la mascotte : 0,9 em de haut (90 unités, le corps
     du mot en vaut 100), sa largeur suit ses proportions. Les couches
     débordent de la marge de flou, convertie en pourcentage de la boîte. */
  const boite = { width: `${MW / 100}em`, aspectRatio: `${MW} / ${MH}` };
  const couche = {
    left: `${(-M / MW) * 100}%`, top: `${(-M / MH) * 100}%`,
    width: `${(VB_W / MW) * 100}%`, height: `${(VB_H / MH) * 100}%`,
  };
  return (
    <div className="snow-encre" style={boite} aria-hidden>
      <svg ref={encre} className="snow-encre-couche" style={couche} viewBox={viewBox} focusable="false">
        <defs>
          {/* sRGB et pas linearRGB (le défaut) : en lumière linéaire, le seuil
              ne tomberait plus à mi-chemin du flou, et le contour final ne
              coïnciderait pas avec celui du tracé net. */}
          <filter
            ref={filtre}
            id="snow-encre-filtre"
            filterUnits="userSpaceOnUse"
            x={VX - 10} y={VY - 10} width={20} height={20}
            colorInterpolationFilters="sRGB"
          >
            <feGaussianBlur ref={flouRef} in="SourceGraphic" stdDeviation="4.5" />
            <feColorMatrix ref={seuilRef} values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 19 -9" />
          </filter>
        </defs>
        <g filter="url(#snow-encre-filtre)" fill="#0F0F0F">
          <path ref={forme} fillRule="evenodd" d={MASCOTTE.d} opacity="0" />
          <ellipse ref={tacheRef} cx={VX} cy={VY} rx="0" ry="0" />
          {/* deux gouttelettes, chacune suivie de sa traîne (2) */}
          {Array.from({ length: SATELLITES.length * (1 + TRAINE.length) }, (_, i) => (
            <circle key={i} ref={(el) => { gouttes.current[i] = el; }} cx={VX} cy={VY} r="0" />
          ))}
        </g>
      </svg>
      {/* le tracé net : MÊME tracé, même viewBox, sans filtre */}
      <svg ref={net} className="snow-encre-couche" style={{ ...couche, opacity: 0 }} viewBox={viewBox} focusable="false">
        <path fill="#0F0F0F" fillRule="evenodd" d={MASCOTTE.d} />
      </svg>
    </div>
  );
}
