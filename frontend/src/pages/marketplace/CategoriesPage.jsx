import { useEffect, useState } from 'react';
import PageHeader from '../../components/common/PageHeader';
import Alert from '../../components/common/Alert';
import Button from '../../components/common/Button';
import Skeleton from '../../components/common/Skeleton';
import CategoryCard from '../../components/marketplace/CategoryCard';
import { marketplaceService } from '../../services/marketplaceService';
import { getErrorMessage } from '../../services/api';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

export default function CategoriesPage() {
  useDocumentTitle('Categories');
  const [cats, setCats] = useState(null);
  const [error, setError] = useState(null);
  const [reload, setReload] = useState(0);
  useEffect(() => {
    setError(null);
    marketplaceService.categories().then((r) => setCats(r.data.categories)).catch((e) => setError(getErrorMessage(e)));
  }, [reload]);

  return (
    <div>
      <PageHeader eyebrow="Marketplace" title="Categories" description="Pick a category to see everything available in it." />
      {error ? (
        <Alert tone="error" action={<Button size="sm" variant="outline" onClick={() => setReload((x) => x + 1)}>Retry</Button>}>{error}</Alert>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {cats ? cats.map((c) => <CategoryCard key={c.slug} category={c} showDescription />) : Array.from({ length: 9 }, (_, i) => <Skeleton key={i} className="h-24 rounded-2xl" />)}
        </div>
      )}
    </div>
  );
}
