import { Tiles } from "@/components/ui/tiles";

/* Le fond « neige » : la grille de lames de verre et ses deux calques de
   motifs. Partagé par l'accueil et les pages légales — la même texture
   partout, au pixel, parce que c'est le même code. Position fixe, z-index 0 :
   le contenu se pose par-dessus (z-index 1).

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
   premier passage de souris. */
export default function SnowFond() {
  return (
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
  );
}
