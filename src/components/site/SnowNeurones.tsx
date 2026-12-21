import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";

/* LES NEURONES — une couche de traits reliés, par-dessus le fond et sous le
   titre. Des troncs partent des bords de l'écran, se ramifient en dendrites,
   croisent quelques corps cellulaires, se relient entre voisins, et viennent
   tous mourir dans le halo blanc de « find your way » : le réseau converge
   vers le titre, il ne le traverse jamais.

   Le dessin est GÉNÉRÉ, à partir d'une graine fixe : le même à chaque visite,
   et recalculé à la taille exacte de l'écran (les troncs visent le halo, où
   qu'il tombe). On ne dessine que la moitié gauche ; la droite en est le
   miroir exact autour de l'axe de la page — l'accueil reste symétrique au
   pixel près.

   Les traits sont des RUBANS EFFILÉS (des surfaces, pas des contours) :
   épais au bord de l'écran, fins en arrivant au halo — comme un axone. */

type P = [number, number];

/* mulberry32 : un aléa reproductible */
function aleas(graine: number) {
  let s = graine >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* Catmull-Rom échantillonné : une courbe douce passant par les points */
function lisse(pts: P[], pas = 7): P[] {
  if (pts.length < 3) return pts;
  const out: P[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(i - 1, 0)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(i + 2, pts.length - 1)];
    const n = Math.max(2, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / pas));
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      out.push([
        0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
        0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
      ]);
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

const f = (v: number) => v.toFixed(1);

/* un ruban effilé de largeur w0 → w1 le long de la courbe */
function ruban(pts: P[], w0: number, w1: number): string {
  const n = pts.length;
  const g: P[] = [], d: P[] = [];
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(i - 1, 0)], b = pts[Math.min(i + 1, n - 1)];
    const tx = b[0] - a[0], ty = b[1] - a[1], l = Math.hypot(tx, ty) || 1;
    const nx = -ty / l, ny = tx / l;
    const w = (w0 + (w1 - w0) * (i / (n - 1))) / 2;
    g.push([pts[i][0] + nx * w, pts[i][1] + ny * w]);
    d.push([pts[i][0] - nx * w, pts[i][1] - ny * w]);
  }
  return "M" + g.map((p) => f(p[0]) + " " + f(p[1])).join("L") + "L" + d.reverse().map((p) => f(p[0]) + " " + f(p[1])).join("L") + "Z";
}

const ligne = (pts: P[]) => "M" + pts.map((p) => f(p[0]) + " " + f(p[1])).join("L");

type Reseau = {
  troncs: string[];
  branches: string[];
  brins: string[];
  corps: { x: number; y: number; r: number }[];
  bouts: P[];
  influx: { gauche: string; droite: string; duree: number; delai: number }[];
};

function tisser(W: number, H: number, cy: number, rx: number, ry: number, mobile: boolean): Reseau {
  const rnd = aleas(0x5eed);
  const r = (a: number, b: number) => a + (b - a) * rnd();
  const cx = W / 2;
  const echelle = Math.min(1, Math.max(0.6, Math.min(W, H) / 820));
  const dans = (p: P, k: number) => ((p[0] - cx) / (rx * k)) ** 2 + ((p[1] - cy) / (ry * k)) ** 2 < 1;

  const res: Reseau = { troncs: [], branches: [], brins: [], corps: [], bouts: [], influx: [] };

  /* une dendrite : part de o dans la direction a, ondule, s'arrête au halo */
  const dendrite = (o: P, a: number, long: number, w0: number, w1: number, niveau: number) => {
    const pts: P[] = [o];
    const n = 4;
    let ang = a, p = o;
    for (let i = 0; i < n; i++) {
      ang += r(-0.32, 0.32);
      p = [p[0] + Math.cos(ang) * (long / n), p[1] + Math.sin(ang) * (long / n)];
      if (dans(p, 1.02)) break;
      pts.push(p);
    }
    if (pts.length < 2) return;
    const c = lisse(pts, 5);
    (niveau === 0 ? res.branches : res.brins).push(ruban(c, w0, w1));
    if (niveau === 0 && rnd() < 0.6 && c.length > 6) {
      const m = c[Math.floor(c.length * r(0.4, 0.7))];
      dendrite(m, ang + (rnd() < 0.5 ? -1 : 1) * r(0.5, 1.0), long * r(0.4, 0.6), w1 * 0.9, 0.25, 1);
    }
    if (niveau === 1 || rnd() < 0.5) res.bouts.push(c[c.length - 1]);
  };

  /* un corps cellulaire : un noyau, et ses dendrites en étoile */
  const cellule = (o: P, rayon: number) => {
    res.corps.push({ x: o[0], y: o[1], r: rayon });
    const k = Math.floor(r(4, 7));
    const a0 = r(0, Math.PI * 2);
    for (let i = 0; i < k; i++) {
      dendrite(o, a0 + (i / k) * Math.PI * 2 + r(-0.3, 0.3), r(26, 62) * echelle, rayon * 0.9, 0.3, 1);
    }
  };

  /* LES TRONCS. Départs répartis le long de la moitié gauche du pourtour :
     le haut (de l'axe vers le coin), le bord gauche, puis le bas (du coin
     vers l'axe). Jamais sur l'axe même : son miroir le doublerait. */
  const marge = Math.min(70, W * 0.08);
  const haut = cx - marge, cote = H, bas = cx - marge;
  const L = haut + cote + bas;
  const nb = mobile ? 5 : Math.round(Math.min(8, Math.max(5, L / 230)));
  const lignes: P[][] = [];
  for (let i = 0; i < nb; i++) {
    const s = ((i + r(0.25, 0.75)) / nb) * L;
    const dep: P = s < haut ? [cx - marge - s, -6] : s < haut + cote ? [-6, s - haut] : [s - haut - cote, H + 6];
    const th = Math.atan2(dep[1] - cy, dep[0] - cx) + r(-0.1, 0.1);
    const fin: P = [cx + Math.cos(th) * rx * 0.74, cy + Math.sin(th) * ry * 0.74];
    const dx = fin[0] - dep[0], dy = fin[1] - dep[1], lg = Math.hypot(dx, dy);
    const nx = -dy / lg, ny = dx / lg;
    const n = Math.max(4, Math.ceil(lg / 70));
    const amp = lg * r(0.04, 0.09);
    const f1 = r(1.2, 2.4), f2 = r(2.6, 4.2), p1 = r(0, 6.28), p2 = r(0, 6.28);
    const pts: P[] = [];
    for (let k = 0; k <= n; k++) {
      const t = k / n;
      const o = amp * Math.sin(t * Math.PI) * (0.65 * Math.sin(t * Math.PI * f1 + p1) + 0.35 * Math.sin(t * Math.PI * f2 + p2));
      pts.push([dep[0] + dx * t + nx * o, dep[1] + dy * t + ny * o]);
    }
    const c = lisse(pts, 6);
    lignes.push(c);
    res.troncs.push(ruban(c, 2.3 * echelle, 0.5));

    /* ses dendrites, de part et d'autre */
    const nbr = Math.floor(r(2, 4.99));
    for (let b = 0; b < nbr; b++) {
      const j = Math.floor(c.length * r(0.12, 0.72));
      const a = c[Math.max(j - 1, 0)], z = c[Math.min(j + 1, c.length - 1)];
      const tan = Math.atan2(z[1] - a[1], z[0] - a[0]);
      const t = j / c.length;
      dendrite(c[j], tan + (rnd() < 0.5 ? -1 : 1) * r(0.45, 1.15), r(50, 150) * echelle * (1 - t * 0.5), 2.3 * echelle * (1 - t) * 0.7 + 0.4, 0.3, 0);
    }
    /* parfois, un corps cellulaire sur le trajet */
    if (rnd() < 0.4) {
      const j = Math.floor(c.length * r(0.25, 0.55));
      cellule(c[j], r(2.4, 3.6) * echelle);
    }
  }

  /* LES LIAISONS : entre troncs voisins, un pont fin qui bombe vers
     l'extérieur — le réseau est relié, pas une gerbe de rayons. */
  for (let i = 0; i < lignes.length - 1; i++) {
    if (rnd() < 0.3) continue;
    const A = lignes[i], B = lignes[i + 1];
    const a = A[Math.floor(A.length * r(0.2, 0.55))], b = B[Math.floor(B.length * r(0.2, 0.55))];
    const m: P = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const ex = m[0] - cx, ey = m[1] - cy, el = Math.hypot(ex, ey) || 1;
    const bombe = Math.hypot(b[0] - a[0], b[1] - a[1]) * r(0.12, 0.25);
    const ctl: P = [m[0] + (ex / el) * bombe, m[1] + (ey / el) * bombe];
    const pts = lisse([a, [(a[0] + ctl[0]) / 2, (a[1] + ctl[1]) / 2], ctl, [(b[0] + ctl[0]) / 2, (b[1] + ctl[1]) / 2], b], 6)
      .filter((p) => !dans(p, 1.02));
    if (pts.length > 3) res.brins.push(ruban(pts, 0.7, 0.7));
  }

  /* quelques cellules isolées dans les vides, rattachées au tronc le plus
     proche par un fil */
  const libres = mobile ? 1 : 2;
  for (let i = 0; i < libres * 6 && res.corps.length < nb * 0.4 + libres + 1; i++) {
    const p: P = [r(W * 0.04, cx - marge * 1.4), r(H * 0.08, H * 0.94)];
    if (dans(p, 1.5)) continue;
    let best: P = lignes[0][0], dmin = Infinity;
    for (const c of lignes) for (const q of c) {
      const dd = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (dd < dmin && !dans(q, 1.1)) { dmin = dd; best = q; }
    }
    if (dmin < 30 || dmin > 260 * echelle) continue;
    cellule(p, r(2.2, 3.2) * echelle);
    const m: P = [(p[0] + best[0]) / 2 + r(-14, 14), (p[1] + best[1]) / 2 + r(-14, 14)];
    res.brins.push(ruban(lisse([p, m, best], 6), 0.8, 0.5));
  }

  /* LES INFLUX : un point de lumière descend de temps en temps un tronc,
     du bord vers le titre. Le même chemin, et son miroir. */
  const choix = lignes.map((_, i) => i).sort(() => rnd() - 0.5).slice(0, mobile ? 2 : 3);
  choix.forEach((i, k) => {
    const c = lignes[i];
    res.influx.push({
      gauche: ligne(c),
      droite: ligne(c.map(([x, y]) => [W - x, y] as P)),
      duree: r(7.5, 10.5),
      delai: k * 2.9 + r(0, 1.2),
    });
  });

  return res;
}

export default function SnowNeurones() {
  const ref = useRef<HTMLDivElement | null>(null);
  const [geo, setGeo] = useState<{ W: number; H: number; cy: number; rx: number; ry: number } | null>(null);

  useLayoutEffect(() => {
    const couche = ref.current;
    const hero = couche?.parentElement;
    const titre = hero?.querySelector<HTMLElement>(".snow-display");
    if (!couche || !hero || !titre) return;
    let raf = 0;
    const mesure = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const W = hero.clientWidth, H = hero.clientHeight;
        const fs = parseFloat(getComputedStyle(titre).fontSize) || 64;
        /* le halo blanc : .snow-display::before, inset -1.1em -1.6em */
        const rx = titre.offsetWidth / 2 + 1.6 * fs;
        const ry = titre.offsetHeight / 2 + 1.1 * fs;
        const cy = titre.offsetTop + titre.offsetHeight / 2;
        setGeo((g) =>
          g && g.W === W && g.H === H && Math.abs(g.cy - cy) < 0.5 && Math.abs(g.rx - rx) < 0.5 && Math.abs(g.ry - ry) < 0.5
            ? g
            : { W, H, cy, rx, ry },
        );
      });
    };
    mesure();
    const ro = new ResizeObserver(mesure);
    ro.observe(hero);
    ro.observe(titre);
    document.fonts?.ready.then(mesure);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, []);

  const res = geo ? tisser(geo.W, geo.H, geo.cy, geo.rx, geo.ry, geo.W < 640) : null;

  return (
    <div ref={ref} className="snow-neurones" aria-hidden>
      {geo && res && (
        <>
          <svg width={geo.W} height={geo.H} viewBox={`0 0 ${geo.W} ${geo.H}`}>
            <defs>
              <radialGradient id="nr-lueur">
                <stop offset="0" stopColor="rgb(96,150,245)" stopOpacity="0.42" />
                <stop offset="0.45" stopColor="rgb(96,150,245)" stopOpacity="0.14" />
                <stop offset="1" stopColor="rgb(96,150,245)" stopOpacity="0" />
              </radialGradient>
              <g id="nr-moitie">
                {res.troncs.map((d, i) => <path key={"t" + i} className="nr-tronc" d={d} />)}
                {res.branches.map((d, i) => <path key={"b" + i} className="nr-branche" d={d} />)}
                {res.brins.map((d, i) => <path key={"s" + i} className="nr-brin" d={d} />)}
                {res.bouts.map(([x, y], i) => <circle key={"e" + i} className="nr-bout" cx={f(x)} cy={f(y)} r="1.1" />)}
                {res.corps.map((c, i) => (
                  <g key={"c" + i}>
                    <circle cx={f(c.x)} cy={f(c.y)} r={f(c.r * 5)} fill="url(#nr-lueur)" />
                    <circle className="nr-corps" cx={f(c.x)} cy={f(c.y)} r={f(c.r)} />
                  </g>
                ))}
              </g>
            </defs>
            <use href="#nr-moitie" />
            <use href="#nr-moitie" transform={`translate(${geo.W} 0) scale(-1 1)`} />
          </svg>
          {res.influx.flatMap((s, i) =>
            [s.gauche, s.droite].map((d, k) => (
              <span
                key={i + "-" + k}
                className="snow-influx"
                style={{ offsetPath: `path("${d}")`, animationDuration: `${s.duree}s`, animationDelay: `${s.delai}s` } as CSSProperties}
              />
            )),
          )}
        </>
      )}
    </div>
  );
}
