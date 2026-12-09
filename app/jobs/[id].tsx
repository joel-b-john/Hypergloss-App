import { useLocalSearchParams } from 'expo-router';
import React from 'react';
import { WashJobDetailScreen } from '@/features/wash-jobs/presentation/WashJobDetailScreen';

export default function JobDetailRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <WashJobDetailScreen jobId={id ?? ''} />;
}
