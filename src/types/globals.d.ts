declare const __DEV__: boolean;

import 'react-native';

declare module 'react-native' {
  interface ViewProps {
    className?: string;
  }
}
