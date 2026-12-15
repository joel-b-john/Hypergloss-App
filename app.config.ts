import type { ConfigContext, ExpoConfig } from 'expo/config';

type AppEnvironment = 'development' | 'staging' | 'production';

function resolveEnvironment(): AppEnvironment {
  const raw = process.env.EXPO_PUBLIC_APP_ENV;
  if (raw === 'staging' || raw === 'production') {
    return raw;
  }
  return 'development';
}

const ENV_NAME_SUFFIX: Record<AppEnvironment, string> = {
  development: ' (Dev)',
  staging: ' (Staging)',
  production: '',
};

const ENV_BUNDLE_SUFFIX: Record<AppEnvironment, string> = {
  development: '.dev',
  staging: '.staging',
  production: '',
};

export default ({ config }: ConfigContext): ExpoConfig => {
  const appEnv = resolveEnvironment();

  return {
    ...config,
    name: `Hypergloss${ENV_NAME_SUFFIX[appEnv]}`,
    slug: 'hypergloss-custom',
    owner: 'joe_7',
    version: '1.0.0',
    orientation: 'portrait',
    scheme: 'hypergloss',
    userInterfaceStyle: 'dark',
    icon: './assets/icon.png',
    ios: {
      supportsTablet: false,
      bundleIdentifier: `com.hypergloss.app${ENV_BUNDLE_SUFFIX[appEnv]}`,
    },
    android: {
      adaptiveIcon: {
        foregroundImage: './assets/adaptive-icon.png',
        backgroundColor: '#0B111E',
      },
      package: `com.hypergloss.app${ENV_BUNDLE_SUFFIX[appEnv]}`,
    },
    web: {
      bundler: 'metro',
      output: 'single',
    },
    plugins: [
      'expo-router',
      'expo-secure-store',
      [
        'expo-splash-screen',
        {
          image: './assets/splash-icon.png',
          imageWidth: 200,
          resizeMode: 'contain',
          backgroundColor: '#0B111E',
        },
      ],
    ],
    experiments: {
      typedRoutes: true,
    },
    updates: {
      url: 'https://u.expo.dev/4c4720d4-7b45-4703-b342-e38eb5c9910c',
    },
    runtimeVersion: {
      policy: 'appVersion',
    },
    extra: {
      appEnv,
      eas: {
        projectId: '4c4720d4-7b45-4703-b342-e38eb5c9910c',
      },
    },
  };
};
