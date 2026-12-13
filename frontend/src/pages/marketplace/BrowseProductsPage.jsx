import { PlusCircle } from 'lucide-react';
import PageHeader from '../../components/common/PageHeader';
import Button from '../../components/common/Button';
import MarketplaceBrowser from '../../components/marketplace/MarketplaceBrowser';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

export default function BrowseProductsPage() {
  useDocumentTitle('Browse Products');
  return (
    <div>
      <PageHeader eyebrow="Marketplace" title="Browse Products" description="Every available listing from verified students. Search, filter and sort to find what you need."
        actions={<Button to="/products/new" leftIcon={PlusCircle}>Add Product</Button>} />
      <MarketplaceBrowser mode="browse" />
    </div>
  );
}
