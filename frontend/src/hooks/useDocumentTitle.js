import { useEffect } from 'react';

export function useDocumentTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} · College Bazaar` : 'College Bazaar — Your Campus. Your Marketplace.';
  }, [title]);
}
