import ResultsView from '../components/ResultsView';
import { fetchResultsData } from '../lib/publicRecords';
import { usePublicData } from '../lib/usePublicData';

export default function ResultsPage() {
  const { status, data, error, refresh } = usePublicData(fetchResultsData, 'results');
  return <ResultsView status={status} results={data} error={error} refresh={refresh} />;
}
