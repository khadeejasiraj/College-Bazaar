import PageHeader from '../../components/common/PageHeader';
import RequestList from '../../components/requests/RequestList';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

export default function IncomingRequestsPage() {
  useDocumentTitle('Incoming Requests');
  return (
    <div>
      <PageHeader eyebrow="Selling" title="Incoming Requests" description="Requests other students sent for your products. Accept one to agree the deal, then confirm the handover once it happens." />
      <RequestList perspective="incoming" />
    </div>
  );
}
