import { useLocation } from "react-router-dom";
import { useEffect } from "react";
import { PageTitle } from "@/components/layout/PageTitle";

const NotFound = () => {
  const location = useLocation();

  useEffect(() => {
    console.error("404 Error: User attempted to access non-existent route:", location.pathname);
  }, [location.pathname]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted">
      <div className="px-4 text-center">
        <PageTitle
          eyebrow="Página"
          title="Não encontramos esta página."
          description="O endereço pode estar errado ou a página mudou de lugar."
          className="mb-4 justify-center"
        />
        <a href="/" className="text-primary underline hover:text-primary/90">
          Voltar para o início
        </a>
      </div>
    </div>
  );
};

export default NotFound;
