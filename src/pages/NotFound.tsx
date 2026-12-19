import { Link, useLocation } from "react-router-dom";
import { useEffect } from "react";
import PageLegale from "@/components/site/PageLegale";

const NotFound = () => {
  const location = useLocation();

  useEffect(() => {
    console.error("404 Error: User attempted to access non-existent route:", location.pathname);
  }, [location.pathname]);

  return (
    <PageLegale surtitre="erreur 404" titre="cette page n'existe pas">
      <p className="way-legal-bloc-texte">
        L'adresse est peut-être mal saisie, ou la page a été déplacée.{" "}
        <Link to="/">Retourner à l'accueil</Link>.
      </p>
    </PageLegale>
  );
};

export default NotFound;
