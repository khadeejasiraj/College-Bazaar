import PageHeader from '../../components/common/PageHeader';
import RecommendationSection from '../../components/ai/RecommendationSection';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

export default function RecommendationsPage() {
  useDocumentTitle('Recommended For You');
  return (
    <div>
      <PageHeader
        eyebrow="AI-powered"
        title="Recommended For You"
        description="Personalised suggestions from your own activity, plus what is popular on campus. Your own listings and items that are no longer available are never shown."
      />
      <RecommendationSection limit={12} alwaysShowPopular seeAllLink={null} />
    </div>
  );
}
