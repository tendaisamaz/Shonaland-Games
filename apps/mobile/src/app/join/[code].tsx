import { useLocalSearchParams } from 'expo-router';
import { JoinGameScreen } from '@/components/online/JoinGameScreen';

/** /join/CODE link: opens the Join screen with the code filled in and looks the game up. */
export default function JoinCodeRoute() {
  const params = useLocalSearchParams<{ code?: string | string[] }>();
  const code = Array.isArray(params.code) ? params.code[0] : params.code;
  return <JoinGameScreen initialCode={code} autoPreview />;
}
