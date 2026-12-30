import { useCallback, useState } from 'react';
import { APP_VERSION, BUNDLED_LEXICON } from '@/constants/lexicon';
import {
  checkForLexiconUpdate,
  type UpdateCheckResult,
} from '@/lib/lexicon-updates';

export interface LexiconUpdateState {
  status: UpdateCheckResult['status'];
  message: string;
  version: string;
  availableVersion: string | null;
}

const INITIAL: LexiconUpdateState = {
  status: 'idle',
  message: '',
  version: BUNDLED_LEXICON.version,
  availableVersion: null,
};

export function useLexiconUpdate() {
  const [state, setState] = useState<LexiconUpdateState>(INITIAL);

  const checkNow = useCallback(async () => {
    setState((previous) => ({ ...previous, status: 'checking', message: '' }));
    const result = await checkForLexiconUpdate(BUNDLED_LEXICON.manifestUrl, {
      currentVersion: BUNDLED_LEXICON.version,
      currentTileSetVersion: BUNDLED_LEXICON.tileSetVersion,
      appVersion: APP_VERSION,
    });
    setState({
      status: result.status,
      message: result.message,
      version: BUNDLED_LEXICON.version,
      availableVersion: result.manifest?.version ?? null,
    });
    return result;
  }, []);

  return { state, checkNow };
}
