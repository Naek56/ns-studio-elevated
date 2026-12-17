import { useCallback, useEffect, useRef } from "react";
import { INTRO_H, INTRO_W, LETTRES, LIGNE_MOT, MASCOTTE } from "./introGeometrie";

/* L'intro : une tache d'encre noire qui devient la mascotte et « way ».

   LE PRINCIPE. Tout ce qui est dessiné ici passe dans un filtre d'ENCRE : un
   flou gaussien, puis un seuil sur l'alpha. Le flou fait couler les formes les
   unes vers les autres ; le seuil coupe net là où l'alpha flouté passe la
   moitié. Deux gouttes qui s'approchent se touchent donc par un pont avant de
   fusionner, et une goutte qui se détache s'étire en filet avant de casser —
   c'est ce qui se lit comme un liquide, et pas comme un flou.

   LA SÉQUENCE (ms depuis le départ, 1900 au total) :
     0 → 400      une tache naît là où sera le ventre de la mascotte ;
     220 → 640    une coulure s'en détache et descend jusqu'à la ligne du mot ;
                  la tache s'étire vers le bas en la lâchant, puis se détend, et
                  un FILET relie les deux avant de s'amincir et de casser ;
     600 → 1060   arrivée, elle se divise en trois gouttelettes qui glissent
                  vers la place de « w », « a », « y » — une à une, 60 ms
                  d'écart, la cadence des lettres de l'intro d'origine ;
     420 → 1300   la mascotte sort de la tache, en grandissant depuis son
                  ventre ;
     840 → 1580   chaque lettre sort de sa gouttelette, à son tour ;
     650 → 1700   pendant tout ce temps, le flou décroît : le liquide se
                  CONDENSE en formes nettes.
   Puis le bloc net (mêmes tracés, sans filtre) monte par-dessus, et la
   version liquide est retirée. Au seuil de 0,5, un contour flouté puis seuillé
   tombe exactement sur le contour d'origine : la bascule ne se voit pas.

   LE FILET. Une goutte isolée qui descend se lit comme un point qui glisse,
   pas comme du liquide qui coule : au premier réglage, la coulure se
   détachait de la tache dès qu'elle s'en éloignait de plus d'un σ. Ce qui
   fait un filet, c'est une TRAÎNE : trois gouttelettes suivent la coulure
   avec 50, 100 et 150 ms de retard, chacune plus petite que la précédente.
   Le filtre les fond en un filet qui s'étire, s'amincit vers le haut, et
   casse quand la traîne se résorbe.

   UN SEUL LIQUIDE. Tache, coulure, gouttelettes, mascotte et lettres sont
   dans le MÊME filtre : c'est ce qui permet au filet de relier la tache et la
   coulure, et aux gouttelettes de sortir de la coulure. Le décalage entre les
   lettres vient de leur taille — une forme qui naît petite reste liquide
   tant qu'elle est plus fine que le flou, et ne se résout qu'en grandissant.

   CE QUI A ÉTÉ APPRIS SUR LA VERSION PRÉCÉDENTE, ET GARDÉ :
     · une goutte ne se voit que si son rayon dépasse 1,13 σ (le centre d'un
       disque flouté vaut 1 − e^(−r²/2σ²), et le seuil est à 0,47) — tous les
       rayons ci-dessous sont au-dessus, au pire 1,3 σ ;
     · pas de fondu enchaîné entre liquide et net : deux formes à 50 % ne
       couvrent que 75 %, le bloc passait au gris. Le liquide reste plein, le
       net monte par-dessus ;
     · la boucle s'arrête dès que l'animation est finie ou sautée, sinon elle
       réécrit un état intermédiaire par-dessus l'état final ;
     · la zone floutée suit l'encre réellement dessinée, + 3σ : le coût d'un
       flou est proportionnel à sa surface, payé à chaque image ;
     · le flou décroît géométriquement (chaque division par deux révèle un
       niveau de détail), sur une courbe sinus, régulière.

   AUCUN RENDU REACT PAR IMAGE : la boucle écrit les attributs SVG directement.
   `skip` saute à l'état final (un clic pendant l'intro). */

export const ENCRE_MS = 1900;

/* marge autour du bloc dans la zone filtrée : 3σ au plus fort, plus la tache */
const M = 34;
const VB_W = INTRO_W + 2 * M;
const VB_H = INTRO_H + 2 * M;

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const span = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
const lerp = (a: number, b: number, u: number) => a + (b - a) * u;
const outCubic = (u: number) => 1 - (1 - u) ** 3;
const inOutCubic = (u: number) => (u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2);
const inOutSine = (u: number) => -(Math.cos(Math.PI * u) - 1) / 2;
/* un léger dépassement : la tache gonfle un peu trop puis se tasse — la tension
   de surface d'un liquide, pas un rebond de dessin animé */
const outBack = (u: number) => { const c = 1.25; return 1 + (c + 1) * (u - 1) ** 3 + c * (u - 1) ** 2; };

const VX = MASCOTTE.ventreX, VY = MASCOTTE.ventreY;     // le ventre : là où naît la tache
const MOT_X = INTRO_W / 2;                                // le centre de la ligne du mot
const DEPART_GOUTTES = [600, 660, 720];                   // une gouttelette par lettre

type Forme = { o: number; s: number; ox: number; oy: number; w: number; h: number; cx: number; cy: number };
type Tache = { cx: number; cy: number; rx: number; ry: number };
type Etat = { flou: number; tache: Tache; gouttes: [number, number, number][]; formes: Forme[]; net: number };

/* la coulure (et sa traîne) : une position sur le trajet ventre → mot */
const coulure = (t: number, retard: number) => {
  const u = inOutCubic(span(t, 240 + retard, 620 + retard));
  return [lerp(VX, MOT_X, u), lerp(VY, LIGNE_MOT, u)] as const;
};

function etat(t: number): Etat {
  /* la tache, au ventre : elle gonfle, s'étire vers le bas en lâchant la
     coulure, se détend, puis se résorbe dans la mascotte */
  const r = t < 700 ? 16 * outBack(span(t, 0, 400)) : 16 * (1 - inOutCubic(span(t, 700, 1150)));
  const etire = Math.sin(Math.PI * span(t, 280, 820));
  const tache = { cx: VX, cy: VY + 0.18 * 16 * etire, rx: Math.max(0, r * (1 - 0.06 * etire)), ry: Math.max(0, r * (1 + 0.24 * etire)) };

  /* la coulure, puis sa traîne : trois gouttelettes en retard, de plus en plus
     petites, qui se résorbent quand la coulure arrive — le filet casse */
  const rCoulure = 12 * outCubic(span(t, 220, 360)) * (1 - span(t, 640, 900));
  const [kx, ky] = coulure(t, 0);
  const gouttes: [number, number, number][] = [[kx, ky, rCoulure]];
  [1, 2, 3].forEach((k) => {
    const [x, y] = coulure(t, 50 * k);
    const rk = 12 * (1 - 0.2 * k) * outCubic(span(t, 220 + 50 * k, 360 + 50 * k)) * (1 - span(t, 560 + 40 * k, 760 + 40 * k));
    gouttes.push([x, y, rk]);
  });
  LETTRES.forEach((l, i) => {
    const d = DEPART_GOUTTES[i];
    const u = inOutCubic(span(t, d, d + 340));
    const r = 10 * outCubic(span(t, d - 40, d + 120)) * (1 - span(t, d + 340, d + 640));
    gouttes.push([lerp(MOT_X, l.cx, u), LIGNE_MOT, r]);
  });

  /* le flou : gouttes (5) → liquide (8) → condensation géométrique (0,3) */
  let flou: number;
  if (t < 420) flou = 5;
  else if (t < 650) flou = lerp(5, 8, inOutCubic(span(t, 420, 650)));
  else flou = 8 * (0.3 / 8) ** inOutSine(span(t, 650, 1700));

  /* la mascotte grandit depuis le ventre ; chaque lettre depuis son centre,
     un peu avant l'arrivée de sa gouttelette */
  const formes: Forme[] = [{
    o: span(t, 420, 500), s: lerp(0.22, 1, outCubic(span(t, 420, 1300))),
    ox: VX, oy: VY, w: MASCOTTE.w, h: MASCOTTE.h, cx: MASCOTTE.cx, cy: MASCOTTE.cy,
  }];
  LETTRES.forEach((l, i) => {
    const a = DEPART_GOUTTES[i] + 240;
    formes.push({ o: span(t, a, a + 80), s: lerp(0.2, 1, outCubic(span(t, a, a + 620))),
      ox: l.cx, oy: l.cy, w: l.w, h: l.h, cx: l.cx, cy: l.cy });
  });

  return { flou, tache, gouttes, formes, net: span(t, 1720, 1880) };
}

export default function IntroEncre({ start, skip }: { start: boolean; skip: boolean }) {
  const flouRef = useRef<SVGFEGaussianBlurElement | null>(null);
  const filtre = useRef<SVGFilterElement | null>(null);
  const gouttes = useRef<(SVGCircleElement | null)[]>([]);
  const tacheRef = useRef<SVGEllipseElement | null>(null);
  const formes = useRef<(SVGPathElement | null)[]>([]);
  const encre = useRef<SVGSVGElement | null>(null);
  const net = useRef<SVGSVGElement | null>(null);
  const fini = useRef(false);

  /* stables d'un rendu à l'autre : elles ne lisent que des refs */
  const appliquer = useCallback((e: Etat) => {
    flouRef.current?.setAttribute("stdDeviation", e.flou.toFixed(3));
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const T = e.tache, el = tacheRef.current;
    if (el) {
      el.setAttribute("cx", T.cx.toFixed(2)); el.setAttribute("cy", T.cy.toFixed(2));
      el.setAttribute("rx", T.rx.toFixed(2)); el.setAttribute("ry", T.ry.toFixed(2));
    }
    if (T.rx > 0) { x0 = T.cx - T.rx; x1 = T.cx + T.rx; y0 = T.cy - T.ry; y1 = T.cy + T.ry; }
    e.gouttes.forEach(([x, y, r], i) => {
      const c = gouttes.current[i];
      if (c) { c.setAttribute("cx", x.toFixed(2)); c.setAttribute("cy", y.toFixed(2)); c.setAttribute("r", r.toFixed(2)); }
      if (r > 0) { x0 = Math.min(x0, x - r); x1 = Math.max(x1, x + r); y0 = Math.min(y0, y - r); y1 = Math.max(y1, y + r); }
    });
    e.formes.forEach((f, i) => {
      const p = formes.current[i];
      if (p) {
        p.setAttribute("opacity", f.o.toFixed(3));
        p.setAttribute("transform", `translate(${f.ox} ${f.oy}) scale(${f.s.toFixed(4)}) translate(${-f.ox} ${-f.oy})`);
      }
      if (f.o > 0) {
        /* la boîte de la forme, mise à l'échelle autour de son origine */
        const bx0 = f.ox + (f.cx - f.w / 2 - f.ox) * f.s, bx1 = f.ox + (f.cx + f.w / 2 - f.ox) * f.s;
        const by0 = f.oy + (f.cy - f.h / 2 - f.oy) * f.s, by1 = f.oy + (f.cy + f.h / 2 - f.oy) * f.s;
        x0 = Math.min(x0, bx0); x1 = Math.max(x1, bx1); y0 = Math.min(y0, by0); y1 = Math.max(y1, by1);
      }
    });
    /* la zone du filtre : la boîte de l'encre réellement dessinée, + 3σ */
    if (filtre.current && x1 > x0) {
      const m = 3 * e.flou + 1;
      const fx = Math.max(-M, x0 - m), fy = Math.max(-M, y0 - m);
      filtre.current.setAttribute("x", fx.toFixed(2));
      filtre.current.setAttribute("y", fy.toFixed(2));
      filtre.current.setAttribute("width", (Math.min(INTRO_W + M, x1 + m) - fx).toFixed(2));
      filtre.current.setAttribute("height", (Math.min(INTRO_H + M, y1 + m) - fy).toFixed(2));
    }
    /* PAS de fondu enchaîné : la couche liquide reste pleine, le net monte
       par-dessus (deux formes à 50 % ne couvriraient que 75 %) */
    if (net.current) net.current.style.opacity = String(e.net);
  }, []);

  /* l'état final : le bloc net seul. La couche filtrée sort du rendu — un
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
      /* sautée par un clic entre deux images : la boucle s'arrête là */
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

  const viewBox = `${-M} ${-M} ${VB_W} ${VB_H}`;
  /* les dimensions viennent de la géométrie générée, pas du CSS : une seule
     source. La boîte fait la largeur du bloc en em (le corps du mot vaut
     100 unités) ; les couches débordent de la marge de flou, convertie en
     pourcentage de la boîte. */
  const boite = { width: `${INTRO_W / 100}em`, aspectRatio: `${INTRO_W} / ${INTRO_H}` };
  const couche = {
    left: `${(-M / INTRO_W) * 100}%`, top: `${(-M / INTRO_H) * 100}%`,
    width: `${(VB_W / INTRO_W) * 100}%`, height: `${(VB_H / INTRO_H) * 100}%`,
  };
  return (
    <div className="snow-encre" style={boite} aria-hidden>
      <svg ref={encre} className="snow-encre-couche" style={couche} viewBox={viewBox} focusable="false">
        <defs>
          {/* sRGB et pas linearRGB (le défaut) : en lumière linéaire, le seuil
              ne tomberait plus à mi-chemin du flou, et le contour final ne
              coïnciderait pas avec celui du bloc net. */}
          <filter
            ref={filtre}
            id="snow-encre-filtre"
            filterUnits="userSpaceOnUse"
            x={VX - 10} y={VY - 10} width={20} height={20}
            colorInterpolationFilters="sRGB"
          >
            <feGaussianBlur ref={flouRef} in="SourceGraphic" stdDeviation="5" />
            {/* alpha' = 19·alpha − 9 : le seuil tombe à 0,47, sur une rampe de
                0,05 — assez raide pour un bord franc, assez douce pour garder
                un antialiasing */}
            <feColorMatrix values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 19 -9" />
          </filter>
        </defs>
        <g filter="url(#snow-encre-filtre)" fill="#0F0F0F">
          <path ref={(el) => { formes.current[0] = el; }} fillRule="evenodd" d={MASCOTTE.d} opacity="0" />
          {LETTRES.map((l, i) => (
            <path key={i} ref={(el) => { formes.current[i + 1] = el; }} d={l.d} opacity="0" />
          ))}
          <ellipse ref={tacheRef} cx={VX} cy={VY} rx="0" ry="0" />
          {/* coulure, sa traîne (3), puis une gouttelette par lettre (3) */}
          {[0, 1, 2, 3, 4, 5, 6].map((i) => (
            <circle key={i} ref={(el) => { gouttes.current[i] = el; }} cx={VX} cy={VY} r="0" />
          ))}
        </g>
      </svg>
      {/* le bloc net : MÊMES tracés, même viewBox, sans filtre */}
      <svg ref={net} className="snow-encre-couche" style={{ ...couche, opacity: 0 }} viewBox={viewBox} focusable="false">
        <g fill="#0F0F0F">
          <path fillRule="evenodd" d={MASCOTTE.d} />
          {LETTRES.map((l, i) => <path key={i} d={l.d} />)}
        </g>
      </svg>
    </div>
  );
}
