import { useLayoutEffect, useRef, type CSSProperties } from "react";
import { Brain, CircleCheck, Moon } from "lucide-react";

/* La scène sous le titre : un portrait détouré, en noir et blanc, et quatre
   cartes posées autour, reliées par des pointillés — ce que l'agence rend au
   client.

   PLACEMENT — tout est en em, un seul em : celui de la scène (--u, voir le
   CSS). Les cartes extérieures sont tenues par leur bord extérieur, à
   ±22,5 em de l'axe (±14 em sur mobile) : la scène est symétrique au pixel,
   quelle que soit la longueur de leur texte.

   FLOTTEMENT — la photo et les cartes dérivent doucement, chacune sur deux
   sinus lents (un par axe) de périodes premières entre elles : le mouvement
   ne se répète jamais à l'identique, et deux cartes ne bougent jamais
   ensemble. Amplitude de 0,3 em au plus — on le sent plus qu'on ne le voit.
   Le mouvement passe par la propriété `translate`, distincte du `transform`
   de l'apparition : les deux se composent sans se marcher dessus.

   LES FILS — des points ronds, à pas régulier, qui suivent leurs deux bouts.
   Chaque fil est recalculé à chaque image depuis les mêmes sinus que les
   cartes : il reste accroché, il ne se détache jamais d'un pixel. Ses bouts
   sont lus sur la mise en page (offsetLeft…, qui ignore les transforms),
   donc la longueur du texte d'une carte ne peut pas les décrocher. Le
   nombre de points est fixé au repos (pathLength) : quand un fil s'étire de
   quelques %, ses points s'écartent d'autant, sans jamais ramper le long du
   tracé.

   Mouvement réduit : rien ne flotte, les fils sont tracés une fois. */

type Props = { debut: number };

const i = (n: number) => ({ "--i": n }) as CSSProperties;

type Cle = "photo" | "sommeil" | "heures" | "oubli" | "charge";
const CLES: Cle[] = ["photo", "sommeil", "heures", "oubli", "charge"];

/* amplitude (em) et période (ms) par axe, déphasage (rad). */
const FLOTTE: Record<Cle, { ax: number; ay: number; tx: number; ty: number; p: number }> = {
  photo:   { ax: 0.05, ay: 0.16, tx: 11300, ty: 7900, p: 0.0 },
  sommeil: { ax: 0.09, ay: 0.30, tx: 8300,  ty: 5300, p: 1.2 },
  heures:  { ax: 0.08, ay: 0.27, tx: 7900,  ty: 5900, p: 2.7 },
  oubli:   { ax: 0.09, ay: 0.31, tx: 8900,  ty: 6100, p: 4.1 },
  charge:  { ax: 0.08, ay: 0.26, tx: 9700,  ty: 5700, p: 5.4 },
};

/* Un bout de fil : un point sur un bord de carte (at = fraction le long du
   bord, depuis la gauche ou le haut), décollé de ECART em vers l'extérieur ;
   ou un point fixe de la photo, en em depuis son coin haut gauche. */
type Bout =
  | { el: Exclude<Cle, "photo">; bord: "haut" | "bas" | "gauche" | "droite"; at: number }
  | { el: "photo"; x: number; y: number };
/* c1, c2 : poignées de la courbe, en em, relatives à leur bout. */
type Fil = { a: Bout; b: Bout; c1: [number, number]; c2: [number, number] };

const ECART = 0.42;   // em entre le bout d'un fil et le bord de sa carte
const PAS = 0.34;     // em entre deux points

const FILS_LARGE: Fil[] = [
  { a: { el: "sommeil", bord: "bas", at: 0.26 }, b: { el: "oubli", bord: "gauche", at: 0.5 }, c1: [-1.1, 2.4], c2: [-2.7, 0] },
  { a: { el: "oubli", bord: "haut", at: 0.74 }, b: { el: "photo", x: 1.3, y: 6.8 }, c1: [0, -1.5], c2: [-1.9, 0.2] },
  { a: { el: "heures", bord: "gauche", at: 0.5 }, b: { el: "photo", x: 13.9, y: 4.8 }, c1: [-1.2, 0], c2: [0.75, -0.95] },
  { a: { el: "heures", bord: "droite", at: 0.5 }, b: { el: "charge", bord: "haut", at: 0.8 }, c1: [2.3, 0.1], c2: [0.15, -2.8] },
];
const FILS_SERREE: Fil[] = [
  { a: { el: "sommeil", bord: "bas", at: 0.22 }, b: { el: "oubli", bord: "haut", at: 0.22 }, c1: [-1.7, 2.6], c2: [-1.7, -2.6] },
  { a: { el: "heures", bord: "bas", at: 0.78 }, b: { el: "charge", bord: "haut", at: 0.86 }, c1: [1.7, 3.2], c2: [1.5, -3.2] },
];

export default function SceneSerenite({ debut }: Props) {
  const scene = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const els = useRef<Partial<Record<Cle, HTMLElement | null>>>({});

  useLayoutEffect(() => {
    const root = scene.current;
    const toile = svg.current;
    if (!root || !toile) return;
    const reduit = window.matchMedia("(prefers-reduced-motion: reduce)");
    const serree = window.matchMedia("(max-width: 767.98px)");

    type Boite = { x: number; y: number; w: number; h: number };
    let u = 16;
    let boites: Partial<Record<Cle, Boite>> = {};
    let fils: Fil[] = [];
    let paths: SVGPathElement[] = [];

    /* Le point de repos d'un bout, en px dans le repère de la scène. */
    const repos = (b: Bout): [number, number] => {
      const bx = boites[b.el]!;
      if (b.el === "photo") return [bx.x + b.x * u, bx.y + b.y * u];
      const g = ECART * u;
      switch (b.bord) {
        case "haut":   return [bx.x + bx.w * b.at, bx.y - g];
        case "bas":    return [bx.x + bx.w * b.at, bx.y + bx.h + g];
        case "gauche": return [bx.x - g, bx.y + bx.h * b.at];
        case "droite": return [bx.x + bx.w + g, bx.y + bx.h * b.at];
      }
    };

    const decalage = (k: Cle, t: number): [number, number] => {
      if (reduit.matches) return [0, 0];
      const f = FLOTTE[k];
      return [
        f.ax * u * Math.sin((2 * Math.PI * t) / f.tx + f.p),
        f.ay * u * Math.sin((2 * Math.PI * t) / f.ty + f.p * 1.37),
      ];
    };

    const trace = (fil: Fil, o: Record<Cle, [number, number]>) => {
      const [ax, ay] = repos(fil.a);
      const [bx, by] = repos(fil.b);
      const [oax, oay] = o[fil.a.el];
      const [obx, oby] = o[fil.b.el];
      const A = [ax + oax, ay + oay];
      const B = [bx + obx, by + oby];
      const f = (n: number) => n.toFixed(2);
      return `M ${f(A[0])} ${f(A[1])} C ${f(A[0] + fil.c1[0] * u)} ${f(A[1] + fil.c1[1] * u)}, ${f(B[0] + fil.c2[0] * u)} ${f(B[1] + fil.c2[1] * u)}, ${f(B[0])} ${f(B[1])}`;
    };

    const zero = () => Object.fromEntries(CLES.map((k) => [k, [0, 0]])) as Record<Cle, [number, number]>;

    /* Mesure au repos : boîtes des éléments, taille de la toile, nombre de
       points de chaque fil. */
    const mesurer = () => {
      u = parseFloat(getComputedStyle(root).fontSize) || 16;
      boites = {};
      for (const k of CLES) {
        const el = els.current[k];
        if (el) boites[k] = { x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight };
      }
      const W = root.clientWidth;
      const H = root.clientHeight;
      toile.setAttribute("viewBox", `0 0 ${W} ${H}`);
      toile.setAttribute("width", String(W));
      toile.setAttribute("height", String(H));

      fils = serree.matches ? FILS_SERREE : FILS_LARGE;
      toile.replaceChildren();
      const z = zero();
      paths = fils.map((fil) => {
        const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
        p.setAttribute("d", trace(fil, z));
        toile.appendChild(p);
        const n = Math.max(2, Math.round(p.getTotalLength() / (PAS * u)));
        p.setAttribute("pathLength", String(n));
        return p;
      });
    };

    const poser = (t: number) => {
      const o = zero();
      for (const k of CLES) {
        o[k] = decalage(k, t);
        const el = els.current[k];
        if (el) el.style.translate = `${o[k][0].toFixed(2)}px ${o[k][1].toFixed(2)}px`;
      }
      fils.forEach((fil, n) => paths[n]?.setAttribute("d", trace(fil, o)));
    };

    let raf = 0;
    const boucle = (t: number) => {
      poser(t);
      raf = requestAnimationFrame(boucle);
    };
    const lancer = () => {
      cancelAnimationFrame(raf);
      poser(performance.now());
      if (!reduit.matches) raf = requestAnimationFrame(boucle);
    };

    const remesurer = () => { mesurer(); lancer(); };
    remesurer();
    document.fonts?.ready.then(remesurer);
    const ro = new ResizeObserver(remesurer);
    ro.observe(root);
    serree.addEventListener("change", remesurer);
    reduit.addEventListener("change", lancer);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      serree.removeEventListener("change", remesurer);
      reduit.removeEventListener("change", lancer);
    };
  }, []);

  const ref = (k: Cle) => (el: HTMLElement | null) => { els.current[k] = el; };

  return (
    <div ref={scene} className="snow-scene">
      <svg ref={svg} className="snow-scene-el snow-fils" aria-hidden style={i(debut + 5)} />

      <img
        ref={ref("photo")}
        className="snow-scene-el snow-flotte snow-scene-photo"
        style={i(debut)}
        src="/portrait-serein.webp"
        alt=""
        width={720}
        height={760}
        decoding="async"
      />

      <div ref={ref("sommeil")} className="snow-scene-el snow-flotte snow-carte snow-carte--sommeil" style={i(debut + 1)}>
        <Moon className="snow-carte-icone" strokeWidth={1.75} aria-hidden />
        <p className="snow-carte-titre">8h de sommeil</p>
      </div>

      <div ref={ref("heures")} className="snow-scene-el snow-flotte snow-carte snow-carte--heures" style={i(debut + 2)}>
        <div>
          <p className="snow-carte-titre">+12h libérées</p>
          <p className="snow-carte-sous">par semaine</p>
        </div>
      </div>

      <div ref={ref("oubli")} className="snow-scene-el snow-flotte snow-carte snow-carte--oubli" style={i(debut + 3)}>
        <CircleCheck className="snow-carte-icone" strokeWidth={1.75} aria-hidden />
        <p className="snow-carte-titre">0 oubli de dossier</p>
      </div>

      <div ref={ref("charge")} className="snow-scene-el snow-flotte snow-carte snow-carte--charge" style={i(debut + 4)}>
        <Brain className="snow-carte-icone" strokeWidth={1.75} aria-hidden />
        <p className="snow-carte-titre">−80% de charge mentale</p>
      </div>
    </div>
  );
}
