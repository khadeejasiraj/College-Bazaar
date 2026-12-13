import { useSearchParams } from 'react-router-dom';
import PageHeader from '../../components/common/PageHeader';
import MarketplaceBrowser from '../../components/marketplace/MarketplaceBrowser';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

export default function ProductSearchResultsPage() {
  const [params] = useSearchParams();
  const q = params.get('q') || '';
  useDocumentTitle(q ? `Search: ${q}` : 'Search');
  return (
    <div>
      <PageHeader eyebrow="Search" title={q ? <>Results for <span className="text-brand-700">“{q}”</span></> : 'Search products'}
        description="Matches titles, descriptions and categories. Narrow the results with filters." />
      <MarketplaceBrowser mode="search" />
    </div>
  );
}
