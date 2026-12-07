import { useLocalSearchParams } from 'expo-router';
import App from '../../../App';

export default function RecordRoute() {
  const { id } = useLocalSearchParams();
  return <App page="detail" recordId={Array.isArray(id) ? id[0] : id} />;
}
