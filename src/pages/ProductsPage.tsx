import { useMemo, useState } from "react";
import { Plus, Search, Upload } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { PageTitle } from "@/components/layout/PageTitle";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { ErrorState } from "@/components/ErrorState";
import { ProductsTable } from "@/components/products/ProductsTable";
import { ProductFormDialog } from "@/components/products/ProductFormDialog";
import { ProductImportDialog } from "@/components/products/ProductImportDialog";
import { useProducts, type Product } from "@/hooks/useProducts";
import { KIND_LABELS, type ProductKind } from "@/lib/produtos";

const ALL = "__all__";

export default function ProductsPage() {
  const { data: products, isLoading, error } = useProducts();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>(ALL);
  const [kindFilter, setKindFilter] = useState<string>(ALL);
  const [editing, setEditing] = useState<Product | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return (products ?? []).filter((product) => {
      if (statusFilter === "active" && !product.is_active) return false;
      if (statusFilter === "inactive" && product.is_active) return false;
      if (kindFilter !== ALL && (product.kind ?? "product") !== kindFilter) return false;
      if (!term) return true;
      const haystack = [product.name, product.description].filter(Boolean).join(" ").toLowerCase();
      return haystack.includes(term);
    });
  }, [products, search, statusFilter, kindFilter]);

  const isFiltered = search.trim() !== "" || statusFilter !== ALL || kindFilter !== ALL;

  const openCreate = () => {
    setEditing(null);
    setFormOpen(true);
  };

  const openEdit = (product: Product) => {
    setEditing(product);
    setFormOpen(true);
  };

  return (
    <AppShell>
      <div className="space-y-6">
        <PageTitle
          eyebrow="CRM"
          title="Produtos/Serviços"
          description="O que você vende, com preço, para montar propostas em segundos."
          actions={
            <>
              <Button variant="outline" onClick={() => setImportOpen(true)} className="gap-1.5">
                <Upload className="h-4 w-4" strokeWidth={1.5} />
                Importar
              </Button>
              <Button
                variant={products?.length === 0 ? "outline" : "default"}
                onClick={openCreate}
                className="gap-1.5"
                data-testid="product-new"
              >
                <Plus className="h-4 w-4" strokeWidth={1.5} />
                Novo item
              </Button>
            </>
          }
        />

        {error && (
          <ErrorState
            title="Não foi possível carregar os produtos"
            error={error}
            contexto="carregar os produtos"
          />
        )}

        <div className="flex flex-wrap gap-2">
          <div className="relative min-w-64 flex-1">
            <Search
              className="absolute left-2.5 top-2.5 h-4 w-4"
              strokeWidth={1.5}
              style={{ color: "var(--via-text-muted)" }}
            />
            <Input
              className="pl-8"
              placeholder="Buscar por nome ou descrição"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-40" aria-label="Filtrar por status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Todos</SelectItem>
              <SelectItem value="active">Ativos</SelectItem>
              <SelectItem value="inactive">Inativos</SelectItem>
            </SelectContent>
          </Select>
          <Select value={kindFilter} onValueChange={setKindFilter}>
            <SelectTrigger className="w-44" aria-label="Filtrar por tipo" data-testid="product-kind-filter">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Todos os tipos</SelectItem>
              {(Object.keys(KIND_LABELS) as ProductKind[]).map((k) => <SelectItem key={k} value={k}>{KIND_LABELS[k]}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        <ProductsTable
          products={filtered}
          isLoading={isLoading}
          isFiltered={isFiltered}
          onEdit={openEdit}
          onCreate={openCreate}
        />
      </div>

      <ProductFormDialog open={formOpen} onOpenChange={setFormOpen} product={editing} />
      <ProductImportDialog open={importOpen} onOpenChange={setImportOpen} />
    </AppShell>
  );
}
