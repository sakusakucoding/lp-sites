import type { Scenario, ScenarioName } from "./types.ts";

// 仮置き。画面の「前提の設定」で変えられるようにする
export const SCENARIOS: Record<ScenarioName, Scenario> = {
  good: { name: "good", inflation: 0.01, investReturn: 0.05, cashReturn: 0.003, pensionGap: 0, wageGap: 0.003, loanRateRise: 0 },
  base: { name: "base", inflation: 0.015, investReturn: 0.03, cashReturn: 0.002, pensionGap: -0.003, wageGap: 0, loanRateRise: 0 },
  bad: { name: "bad", inflation: 0.025, investReturn: 0.01, cashReturn: 0.001, pensionGap: -0.008, wageGap: -0.005, loanRateRise: 0.01 },
};
