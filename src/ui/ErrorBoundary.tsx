import { Component, type ReactNode } from 'react';
import { View } from 'react-native';
import { RefreshCw } from 'lucide-react-native';

import { Button } from '@/ui/Button';
import { T } from '@/ui/Text';
import { color, space } from '@/theme/tokens';

export function CrashScreen({ message, retry }: { message: string; retry: () => void }) {
  return (
    <View style={{ flex: 1, backgroundColor: color.surface, padding: space.xxl, justifyContent: 'center', gap: space.md }}>
      <T variant="headline" weight="heavy">
        This screen stopped working
      </T>
      <T tone="soft">Your log is saved on this phone. Try again, and if it keeps happening, restart Plateful.</T>
      <T variant="caption" tone="faint" selectable>
        {message}
      </T>
      <Button label="Try again" icon={RefreshCw} onPress={retry} style={{ marginTop: space.md }} />
    </View>
  );
}

/** Last line of defence for render errors anywhere in the tree. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (this.state.error) return <CrashScreen message={this.state.error.message} retry={() => this.setState({ error: null })} />;
    return this.props.children;
  }
}
