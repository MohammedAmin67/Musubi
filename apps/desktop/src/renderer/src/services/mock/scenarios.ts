export type MockScenario =
  | 'normal'
  | 'first-run'
  | 'empty'
  | 'disconnected'
  | 'reauth-required'
  | 'drive-error'
  | 'storage-warning'
  | 'storage-critical'
  | 'slow'
  | 'api-failure';

export interface ScenarioInfo {
  id: MockScenario;
  label: string;
  description: string;
}

export const SCENARIOS: readonly ScenarioInfo[] = [
  { id: 'normal', label: 'Normal', description: 'Connected, with uploads in progress.' },
  { id: 'first-run', label: 'First run', description: 'No watch folder yet, so onboarding opens.' },
  { id: 'empty', label: 'Empty', description: 'Connected, nothing backed up yet.' },
  { id: 'disconnected', label: 'Drive disconnected', description: 'Google Drive is not connected.' },
  { id: 'reauth-required', label: 'Sign-in required', description: 'Google Drive needs a new sign-in; uploads wait.' },
  { id: 'drive-error', label: 'Drive error', description: 'Connection error with failed uploads.' },
  { id: 'storage-warning', label: 'Storage at 84%', description: 'Above the 80% warning threshold.' },
  { id: 'storage-critical', label: 'Storage at 97%', description: 'Above the 95% critical threshold.' },
  { id: 'slow', label: 'Slow responses', description: 'Every call takes about 1.5 seconds.' },
  { id: 'api-failure', label: 'API failure', description: 'Dashboard requests are rejected.' },
];
