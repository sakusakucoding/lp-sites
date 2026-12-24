import type { Plan } from "../src/lib/types.ts";
// すべて架空の家族
const none = { children: [], events: [] };
export const FAMILIES: Record<string, Plan> = {
  独身会社員: { ...none, startYear: 2027, self: { birthYear: 1997, work: "employee", gross: 4_500_000, bonus: 700_000, retireAge: 65 }, monthlyLiving: 140_000, retiredMonthlyLiving: 140_000, housing: { monthlyRent: 75_000 }, cash: 2_000_000, invest: 500_000, monthlyInvest: 30_000 },
  共働き子2人: {
    startYear: 2027, self: { birthYear: 1989, work: "employee", gross: 7_000_000, bonus: 1_400_000, retireAge: 65, severance: { amount: 15_000_000, years: 38 } },
    spouse: { birthYear: 1990, work: "employee", gross: 4_000_000, bonus: 600_000, retireAge: 65 },
    children: [{ birthYear: 2019, college: "private-arts" }, { birthYear: 2022, college: "private-science", away: true }],
    monthlyLiving: 270_000, retiredMonthlyLiving: 260_000, housing: { monthlyRent: 130_000 }, cash: 8_000_000, invest: 3_000_000, monthlyInvest: 50_000,
    events: [{ name: "車の買い替え", year: 2030, amount: 2_500_000, every: 8, until: 2060 }],
  },
  片働き子1人: {
    startYear: 2027, self: { birthYear: 1985, work: "employee", gross: 6_000_000, bonus: 1_200_000, retireAge: 65, severance: { amount: 12_000_000, years: 40 } },
    spouse: { birthYear: 1986, work: "none", gross: 0, retireAge: 0 }, children: [{ birthYear: 2017, college: "national" }],
    monthlyLiving: 220_000, retiredMonthlyLiving: 220_000, housing: { monthlyRent: 0, loan: { balance: 28_000_000, rate: 0.008, years: 28 }, ownCost: 300_000 }, cash: 5_000_000, invest: 1_000_000, monthlyInvest: 20_000, events: [],
  },
  会社役員: {
    startYear: 2027, self: { birthYear: 1982, work: "director", gross: 12_000_000, retireAge: 70, severance: { amount: 20_000_000, years: 25 } },
    spouse: { birthYear: 1984, work: "part", gross: 1_000_000, retireAge: 60 }, children: [{ birthYear: 2014, junior: "private", high: "private", college: "private-science" }],
    monthlyLiving: 350_000, retiredMonthlyLiving: 300_000, housing: { monthlyRent: 180_000 }, cash: 15_000_000, invest: 10_000_000, monthlyInvest: 100_000, events: [],
  },
  退職間近の夫婦: {
    ...none, startYear: 2027, self: { birthYear: 1965, work: "employee", gross: 6_500_000, bonus: 1_200_000, retireAge: 65, severance: { amount: 18_000_000, years: 42 }, pension: { earnedKosei: 1_100_000 } },
    spouse: { birthYear: 1967, work: "part", gross: 1_000_000, retireAge: 62, pension: { earnedKosei: 100_000 } },
    monthlyLiving: 250_000, retiredMonthlyLiving: 240_000, housing: { monthlyRent: 0, ownCost: 350_000 }, cash: 15_000_000, invest: 5_000_000, monthlyInvest: 0,
  },
};
