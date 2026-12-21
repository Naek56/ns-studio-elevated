import PageLegale, { Bloc } from "@/components/site/PageLegale";
import { openCookieBanner } from "@/lib/consent";

export default function Confidentialite() {
  return (
    <PageLegale surtitre="vos données" titre="politique de confidentialité">
      <Bloc titre="Données collectées">
        <p>
          Si vous acceptez les cookies, nous mesurons la navigation sur le site à l'aide d'un outil de
          mesure d'audience interne — clics, scrolls, pages visitées et durée de visite.
        </p>
        <p>
          Si vous remplissez le formulaire de contact, nous collectons également vos données de contact —
          nom et email uniquement.
        </p>
      </Bloc>

      <Bloc titre="Finalité du traitement">
        <p>
          Ces données servent à l'amélioration de l'expérience utilisateur et à l'optimisation du site pour
          nos clients.
        </p>
      </Bloc>

      <Bloc titre="Base légale">
        <p>
          Le traitement repose sur le consentement de l'utilisateur, recueilli via la bannière cookies
          affichée lors de la première visite. Vous pouvez{" "}
          <button type="button" onClick={openCookieBanner}>
            modifier votre choix à tout moment
          </button>
          .
        </p>
      </Bloc>

      <Bloc titre="Durée de conservation">
        <p>Les données sont conservées 12 mois maximum, puis supprimées.</p>
      </Bloc>

      <Bloc titre="Destinataires">
        <p>WAY Agency uniquement. Aucune transmission à des tiers.</p>
      </Bloc>

      <Bloc titre="Vos droits">
        <p>
          Conformément au RGPD, vous disposez d'un droit d'accès, de rectification, de suppression et
          d'opposition sur vos données personnelles.
        </p>
        <p>
          Pour exercer ces droits, contactez-nous à{" "}
          <a href="mailto:contact@wayagency.fr">
            contact@wayagency.fr
          </a>
          . Nous vous répondons sous 30 jours maximum.
        </p>
      </Bloc>

      <Bloc titre="Autorité de contrôle">
        <p>
          Si vous estimez que vos droits ne sont pas respectés, vous pouvez saisir la CNIL — 3 place de
          Fontenoy, 75007 Paris —{" "}
          <a
            href="https://www.cnil.fr"
            target="_blank"
            rel="noreferrer"
           
          >
            cnil.fr
          </a>
          .
        </p>
      </Bloc>
    </PageLegale>
  );
}
