import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MessageCircle } from 'lucide-react';
import Button from '../common/Button';
import { chatService } from '../../services/chatService';
import { getErrorMessage } from '../../services/api';
import { useToast } from '../../context/ToastContext';

/**
 * Opens (or creates) the conversation about a product or a Module 4 request and goes to it.
 * The server decides who the other participant is; nothing but the product/request id is sent.
 */
export default function ContactSellerButton({ productId, requestId, label = 'Contact Seller', variant = 'outline', size = 'lg', className = '' }) {
  const navigate = useNavigate();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const open = async () => {
    setBusy(true);
    try {
      const r = await chatService.start(requestId ? { requestId } : { productId });
      navigate(`/messages/${r.data.conversation.id}`);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Could not open the chat.'));
      setBusy(false);
    }
  };
  return (
    <Button variant={variant} size={size} className={className} leftIcon={MessageCircle} loading={busy} onClick={open}>
      {label}
    </Button>
  );
}
