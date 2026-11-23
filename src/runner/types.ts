export type PatternId =
  | 'dialog-modal'
  | 'combobox-autocomplete'
  | 'tabs-automatic'
  | 'tabs-manual'
  | 'menu-actions'
  | 'treeview-navigation'
  | 'accordion'
  | 'pin-otp'
  | (string & {});

export type ActionType = 'click' | 'key_press' | 'focus' | 'type_text' | 'wait';

export interface Action {
  type: ActionType;
  target?: string;
  key?: string;
  text?: string;
  delayMs?: number;
}

export interface CompoundStateAssertion {
  target: string;
  focus?: boolean;
  visible?: boolean;
  hidden?: boolean;
  attributes?: Record<string, string>;
}

export interface ExpectedState {
  focus?: string;
  visible?: string;
  hidden?: string;
  attributes?: Record<string, string>;
  targetForAttributes?: string;
  inertAncestors?: string[];
  axeAudit?: boolean;
  compoundAttributes?: Record<string, Record<string, string>>;
  compoundTransitions?: CompoundStateAssertion[];
}

export interface TestSequenceStep {
  step: number;
  description?: string;
  action: Action;
  expected?: ExpectedState;
}

export interface TestCase {
  testId: string;
  title: string;
  wcagMapping?: string[];
  sequence: TestSequenceStep[];
}

export interface FixtureConfig {
  route: string;
  rootRole: string;
  selectors: Record<string, string>;
}

export interface ConformanceTestPlan {
  $schema?: string;
  patternId: PatternId;
  version: string;
  title: string;
  w3cSpec: string;
  wcagCriteria: string[];
  fixtures: FixtureConfig;
  tests: TestCase[];
}
