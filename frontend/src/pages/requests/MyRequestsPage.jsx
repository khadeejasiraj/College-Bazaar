import PageHeader from '../../components/common/PageHeader';
import RequestList from '../../components/requests/RequestList';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

export default function MyRequestsPage() {
  useDocumentTitle('My Requests');
  return (
    <div>
      <PageHeader eyebrow="Buying" title="My Requests" description="Purchase, exchange and donation requests you have sent, with the seller's response." />
      <RequestList perspective="mine" />
    </div>
  );
}
