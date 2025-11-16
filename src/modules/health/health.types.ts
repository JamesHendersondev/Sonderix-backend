// Response Type

import type { DependencyCheck } from '@/modules/health/health.controller';

export interface HealthResponseData {
  status: string;
  timestamp: string;
  checks: DependencyCheck[];
}
