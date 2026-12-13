import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Lock } from 'lucide-react';
import PageHeader from '../components/common/PageHeader';
import Alert from '../components/common/Alert';
import Button from '../components/common/Button';
import EmptyState from '../components/common/EmptyState';
import { PageLoader } from '../components/common/Spinner';
import ProductForm from '../components/products/ProductForm';
import { useOptions } from '../hooks/useOptions';
import { productService } from '../services/productService';
import { getErrorMessage } from '../services/api';
import { useToast } from '../context/ToastContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { CLOSED_STATUSES } from '../utils/format';

export default function EditProductPage() {
  useDocumentTitle('Edit listing');
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { options, loading: optLoading, error: optError, retry } = useOptions();
  const [state, setState] = useState({ product: null, isOwner: false, loading: true, error: null });

  useEffect(() => {
    productService.get(id)
      .then((r) => setState({ product: r.data.product, isOwner: r.data.isOwner, loading: false, error: null }))
      .catch((e) => setState({ product: null, loading: false, error: getErrorMessage(e) }));
  }, [id]);

  const submit = async (fd) => {
    await productService.update(id, fd);
    toast.success('Listing updated.');
    navigate(`/products/${id}`, { replace: true });
  };

  if (state.loading || optLoading) return <PageLoader />;
  if (state.error || optError) {
    return <Alert tone="error" action={<Button size="sm" variant="outline" onClick={optError ? retry : () => navigate('/my-listings')}>{optError ? 'Retry' : 'My Listings'}</Button>}>{state.error || optError}</Alert>;
  }
  if (!state.isOwner) return <EmptyState icon={Lock} title="You can't edit this listing" description="Only the student who posted a listing can edit it." action={<Button to="/my-listings">Go to My Listings</Button>} />;
  if (CLOSED_STATUSES.includes(state.product.status)) return <EmptyState icon={Lock} title="Completed listings can't be edited" description="Sold, donated and exchanged listings are kept as a record. If you marked it as sold by mistake, mark it as available again first." action={<Button to={`/products/${id}`}>Back to listing</Button>} />;

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader eyebrow="Edit listing" title={state.product.title} description="Update any details — anything you don't change stays the same." />
      <ProductForm options={options} product={state.product} onSubmit={submit} submitLabel="Save changes" onCancel={() => navigate(-1)} />
    </div>
  );
}
