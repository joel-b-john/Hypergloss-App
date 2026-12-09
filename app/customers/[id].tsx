import { useLocalSearchParams } from 'expo-router';
import React from 'react';
import { CustomerDetailScreen } from '@/features/customers/presentation/CustomerDetailScreen';

export default function CustomerDetailRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <CustomerDetailScreen customerId={id ?? ''} />;
}
