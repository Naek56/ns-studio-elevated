import { Link } from "react-router-dom";
import PageLegale, { Bloc } from "@/components/site/PageLegale";

export default function MentionsLegales() {
  return (
    <PageLegale surtitre="informations légales" titre="mentions légales">
      <Bloc titre="Éditeur du site">
        <p>WAY Agency</p>
        <p>Forme juridique — Micro-entreprise</p>
        <p>Représentant légal — Stéphanie Hirsch</p>
        <p>Adresse — 3 rue du Four Banal</p>
        <p>
          Email — <a href="mailto:contact@wayagency.fr">contact@wayagency.fr</a>
        </p>
        <p>
          SIRET — <span className="tabular-nums">107 191 702 00011</span>
        </p>
        <p>Code APE — 6202A</p>
      </Bloc>

      <Bloc titre="Hébergeur">
        <p>Vercel Inc</p>
        <p>440 N Barranca Ave 4133</p>
        <p>Covina CA 91723</p>
        <p>United States</p>
      </Bloc>

      <Bloc titre="Directeur de la publication">
        <p>Stéphanie Hirsch</p>
      </Bloc>

      <Bloc titre="Propriété intellectuelle">
        <p>
          L'ensemble du contenu de ce site (textes, visuels, animations, code) est la propriété exclusive de
          WAY Agency, sauf mention contraire. Toute reproduction, représentation ou diffusion, totale ou
          partielle, sans autorisation écrite préalable est interdite.
        </p>
      </Bloc>

      <Bloc titre="Données personnelles">
        <p>
          Les traitements de données réalisés sur ce site sont détaillés dans notre{" "}
          <Link to="/confidentialite">politique de confidentialité</Link>.
        </p>
      </Bloc>
    </PageLegale>
  );
}
