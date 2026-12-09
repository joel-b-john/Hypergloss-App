import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { logger } from '@/core/logger/logger';
import { AppButton } from '@/shared/components/AppButton';
import { colors, spacing, typography } from '@/shared/theme/tokens';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string | null;
}

export class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  public state: ErrorBoundaryState = { hasError: false, errorMessage: null };

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, errorMessage: error?.message ?? null };
  }

  public componentDidCatch(error: Error): void {
    logger.error('unhandled_ui_error', error);
  }

  private handleReset = (): void => {
    this.setState({ hasError: false, errorMessage: null });
  };

  public render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <View style={styles.container}>
          <Text style={styles.title}>Something went wrong</Text>
          <Text style={styles.subtitle}>
            The app encountered an unexpected error. Your saved server data is safe.
          </Text>
          {__DEV__ && this.state.errorMessage ? (
            <Text style={styles.devDetail}>{this.state.errorMessage}</Text>
          ) : null}
          <AppButton title="Reload Screen" onPress={this.handleReset} />
        </View>
      );
    }

    return this.props.children;
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xxl,
    gap: spacing.md,
  },
  title: {
    ...typography.h2,
    color: colors.textPrimary,
  },
  subtitle: {
    ...typography.body,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  devDetail: {
    ...typography.caption,
    color: colors.warning,
    textAlign: 'center',
  },
});
