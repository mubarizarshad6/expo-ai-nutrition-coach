import { Platform } from 'react-native';
import { LinearTransition } from 'react-native-reanimated';

/**
 * Rows slide into place when the list above them changes. Reanimated's layout animations measure
 * native views; on the web build they can flash a mid-transition frame, so the web build skips them.
 */
export const listLayout = Platform.OS === 'web' ? undefined : LinearTransition;
