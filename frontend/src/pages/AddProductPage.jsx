import { useNavigate } from 'react-router-dom';
import PageHeader from '../components/common/PageHeader';
import Alert from '../components/common/Alert';
import Button from '../components/common/Button';
import { PageLoader } from '../components/common/Spinner';
import ProductForm from '../components/products/ProductForm';
import { useOptions } from '../hooks/useOptions';
import { productService } from '../services/productService';
import { useToast } from '../context/ToastContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

export default function AddProductPage() {
  useDocumentTitle('Add Product');
  const { options, loading, error, retry } = useOptions();
  const navigate = useNavigate();
  const toast = useToast();

  const submit = async (fd) => {
    const res = await productService.create(fd);
    toast.success('Your listing is live!');
    navigate(`/products/${res.data.product.id}`, { replace: true });
  };

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader eyebrow="New listing" title="Add a product" description="Sell, exchange or donate something to students on your campus." />
      {loading ? <PageLoader /> : error ? (
        <Alert tone="error" action={<Button size="sm" variant="outline" onClick={retry}>Retry</Button>}>{error}</Alert>
      ) : (
        <>
          {options.uploads.storage === 'LOCAL' && (
            <Alert tone="warning" className="mb-6" title="Development image storage">
              Cloudinary is not configured, so images are saved on the local server. Add Cloudinary keys to the backend <code>.env</code> to use cloud storage.
            </Alert>
          )}
          <ProductForm options={options} onSubmit={submit} submitLabel="Publish listing" onCancel={() => navigate(-1)} priceAssistant />
        </>
      )}
    </div>
  );
}
