import { useLocalSearchParams } from 'expo-router';
import { RecordEditor } from '@/features/records/components/RecordEditor';

export default function NewRecordScreen() {
  const { camera } = useLocalSearchParams<{ camera?: string }>();
  return <RecordEditor startWithCamera={camera === '1'} />;
}
