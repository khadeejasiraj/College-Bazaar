import { useNavigate } from 'react-router-dom';
import SearchBar from '../marketplace/SearchBar';

/** Compact marketplace search in the top bar (hidden on small screens, where the pages have their own). */
export default function HeaderSearch() {
  const navigate = useNavigate();
  return (
    <div className="hidden w-full max-w-md md:block">
      <SearchBar placeholder="Search the marketplace…" onSearch={(q) => q && navigate(`/marketplace/search?q=${encodeURIComponent(q)}`)} />
    </div>
  );
}
