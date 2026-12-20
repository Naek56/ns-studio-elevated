import type { CSSProperties } from "react";
import { CircleCheck } from "lucide-react";

/* La scène sous le titre : un portrait détouré, en noir et blanc, et quatre
   cartes posées autour, reliées par des pointillés — ce que l'agence enlève
   des épaules du client, et ce qu'il y gagne.

   TOUT EST EN EM, et un seul em : celui de la scène (--u, voir le CSS). La
   photo, la position des cartes, leur texte et les pointillés grandissent
   ensemble ; une carte ne se détache jamais de son fil.
   Les coordonnées partent de l'axe de la page (x = 0) et du haut de la
   photo (y = 0). Les cartes extérieures sont tenues par leur bord extérieur,
   à ±22,5 em : la scène est symétrique au pixel, quelle que soit la largeur
   de leur texte. Sur mobile (< 768 px), la scène se resserre autour du
   portrait : autre jeu de coordonnées, mêmes règles.

   Chaque élément sort du flou à son tour, à la suite du descriptif : `debut`
   est l'indice qui suit le dernier mot. */

type Props = { debut: number };

const i = (n: number) => ({ "--i": n }) as CSSProperties;


export default function SceneSerenite({ debut }: Props) {
  return (
    <div className="snow-scene">
      {/* Les fils : un tracé par mise en page, dans le repère de la scène
          (1 unité = 1 em, origine au milieu du bord haut de la photo). */}
      <svg className="snow-scene-el snow-fils snow-fils--large" viewBox="-22.5 0 45 16.5" aria-hidden style={i(debut + 5)}>
        <path d="M -18.6 7.15 C -19.9 9.4, -19.2 11.1, -16.35 11.5" />
        <path d="M -11.2 9.2 C -11.2 7.7, -10.1 6.95, -8.05 6.8" />
        <path d="M 7.45 3.3 C 6.2 3.3, 5.3 3.75, 4.6 4.75" />
        <path d="M 15.45 3.3 C 17.9 3.4, 18.6 5.6, 18.3 8.3" />
      </svg>
      <svg className="snow-scene-el snow-fils snow-fils--serree" viewBox="-14 0 28 16.5" aria-hidden style={i(debut + 5)}>
        <path d="M -12.2 4.6 C -13.6 6.6, -13.6 8.6, -12.2 10.3" />
        <path d="M 12.2 4.1 C 13.6 6.6, 13.6 9.6, 12.2 12.1" />
      </svg>

      <img
        className="snow-scene-el snow-scene-photo"
        style={i(debut)}
        src="/femme-sereine.webp"
        alt=""
        width={720}
        height={859}
        decoding="async"
      />

      <div className="snow-scene-el snow-carte snow-carte--facturation" style={i(debut + 1)}>
        <CircleCheck className="snow-carte-icone" strokeWidth={1.75} aria-hidden />
        <div>
          <p className="snow-carte-titre">Facturation</p>
          <p className="snow-carte-sous">100% automatisée</p>
        </div>
      </div>

      <div className="snow-scene-el snow-carte snow-carte--heures" style={i(debut + 2)}>
        <div>
          <p className="snow-carte-titre">+12h libérées</p>
          <p className="snow-carte-sous">par semaine</p>
        </div>
      </div>

      <div className="snow-scene-el snow-carte snow-carte--relances" style={i(debut + 3)}>
        <div>
          <p className="snow-carte-titre">Relances &amp; Suivi</p>
          <p className="snow-carte-sous">Zéro action requise</p>
        </div>
      </div>

      <div className="snow-scene-el snow-carte snow-carte--flux" style={i(debut + 4)}>
        <p className="snow-carte-titre">Flux Kairos</p>
        <svg className="snow-carte-onde" viewBox="0 0 44 16" aria-hidden>
          <path d="M1.5 12.5 C 6 12.5, 8 4.5, 13 5 S 19.5 13.5, 25 12 S 32 3, 37 3.2 S 41.5 5, 42.5 6" />
        </svg>
      </div>
    </div>
  );
}
