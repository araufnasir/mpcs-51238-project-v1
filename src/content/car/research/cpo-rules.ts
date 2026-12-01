import type { StepResearch } from "../../types.ts";

export const research: StepResearch = {
  step: "buy",
  facts: [
    {
      id: "cpo-kia-max-years",
      kind: "fact",
      claim: "Kia says a pre-owned vehicle must be up to 6 years old to become Kia Certified Pre-Owned.",
      value: 6,
      unit: "count",
      source: "Kia USA, Certified Pre-Owned benefits and FAQ",
      url: "https://www.kia.com/us/en/cpo/benefits",
      asOf: "2026-12",
      status: "verified",
      checkedOn: "2026-12-01",
      checkNote:
        "\"To become Kia Certified, a pre-owned vehicle must be up to 6 years old and have fewer than 80,000 miles on the odometer.\" (Another sentence on the same page words it as \"6 years old or newer, or has less than 80,000 miles\".)",
    },
    {
      id: "cpo-kia-max-miles",
      kind: "fact",
      claim: "Kia says a pre-owned vehicle must have fewer than 80,000 miles on the odometer to become Kia Certified Pre-Owned.",
      value: 80000,
      unit: "count",
      source: "Kia USA, Certified Pre-Owned benefits and FAQ",
      url: "https://www.kia.com/us/en/cpo/benefits",
      asOf: "2026-12",
      status: "verified",
      checkedOn: "2026-12-01",
      checkNote:
        "\"To become Kia Certified, a pre-owned vehicle must be up to 6 years old and have fewer than 80,000 miles on the odometer.\"",
    },
    {
      id: "cpo-kia-program",
      kind: "fact",
      claim:
        "Kia Certified Pre-Owned requires a 165-point inspection and includes a 10-year/100,000-mile Certified Pre-Owned Limited Powertrain Warranty plus 1 year/12,000 miles of Platinum Coverage.",
      source: "Kia USA, Certified Pre-Owned (CPO)",
      url: "https://www.kia.com/us/en/cpo",
      asOf: "2026-12",
      status: "verified",
      checkedOn: "2026-12-01",
      checkNote:
        "\"Every vehicle must pass a 165-point inspection before it can qualify as a Kia Certified Pre-Owned vehicle.\" Warranty: \"10-year/100,000 mile Certified Pre-Owned Limited Powertrain Warranty\" and \"1-year/12,000 miles of Platinum Coverage\".",
    },
    {
      id: "cpo-ford-max-years",
      kind: "fact",
      claim: "For Ford's top Gold Certified tier, a Ford vehicle has to be less than six years old (Blue Certified allows less than ten).",
      value: 6,
      unit: "count",
      source: "Ford Blue Advantage, Frequently Asked Questions",
      url: "https://www.ford.com/used/about-certified/faq/",
      asOf: "2026-12",
      status: "verified",
      checkedOn: "2026-12-01",
      checkNote:
        "Gold: \"a Ford vehicle has to be less than six years old and have fewer than 80,000 miles on the odometer.\" Blue: \"less than ten years old and have fewer than 150,000 miles\".",
    },
    {
      id: "cpo-ford-max-miles",
      kind: "fact",
      claim: "For Ford's top Gold Certified tier, a Ford vehicle has to have fewer than 80,000 miles on the odometer (Blue Certified allows fewer than 150,000).",
      value: 80000,
      unit: "count",
      source: "Ford Blue Advantage, Frequently Asked Questions",
      url: "https://www.ford.com/used/about-certified/faq/",
      asOf: "2026-12",
      status: "verified",
      checkedOn: "2026-12-01",
      checkNote:
        "Gold: \"a Ford vehicle has to be less than six years old and have fewer than 80,000 miles on the odometer.\"",
    },
    {
      id: "cpo-ford-program",
      kind: "fact",
      claim:
        "Ford Blue Advantage Gold Certified vehicles pass a 172-point inspection and carry a 12-month/12,000-mile comprehensive limited warranty plus a 7-year/100,000-mile powertrain limited warranty.",
      source: "Ford Blue Advantage, Frequently Asked Questions",
      url: "https://www.ford.com/used/about-certified/faq/",
      asOf: "2026-12",
      status: "verified",
      checkedOn: "2026-12-01",
      checkNote:
        "\"It then has to pass a rigorous 172-point inspection.\" \"Gold Certified vehicles are covered by a 12-Month/12,000-Mile ... Comprehensive Limited Warranty\" plus \"7-Year/100,000-Mile ... Powertrain Limited Warranty.\"",
    },
    {
      id: "cpo-hyundai-program",
      kind: "fact",
      claim:
        "Hyundai Certified Used Vehicles get a 173-point inspection, a 5-year/60,000-mile comprehensive warranty and a 10-year/100,000-mile powertrain warranty; the cheaper Hyundai Select Used tier gets a 117-point inspection and a 90-day/5,000-mile powertrain warranty.",
      source: "Hyundai USA, Hyundai Certified Used Vehicles benefit (owners site)",
      url: "https://owners.hyundaiusa.com/us/en/resources/getting-started/hyundai-certified-used-vehicles",
      asOf: "2026-12",
      status: "verified",
      checkedOn: "2026-12-01",
      checkNote:
        "Comparison table: Certified Used \"173-Point Inspection\", Comprehensive \"5 years/60K miles\", Powertrain \"10 years/100K miles\"; Select Used \"117-Point Inspection\", Powertrain \"90 days/5K miles\". Page gives no age/mileage cutoffs.",
    },
    {
      id: "cpo-mazda-program",
      kind: "fact",
      claim:
        "Mazda Certified Pre-Owned vehicles must pass a 160-point inspection and get a 12-month/12,000-mile CPO Limited Vehicle Warranty and a 7-year/100,000-mile CPO Limited Powertrain Warranty.",
      source: "Mazda USA, Certified Pre-Owned",
      url: "https://www.mazdausa.com/certified-pre-owned",
      asOf: "2026-12",
      status: "verified",
      checkedOn: "2026-12-01",
      checkNote:
        "\"To be eligible, they must pass a rigorous 160-point inspection.\" \"The CPO Limited Vehicle Warranty provides coverage for another 12-Months or up to 12,000-Miles\"; \"7-Year/100,000-Mile CPO Limited Powertrain Warranty\". Page states no age/mileage cutoffs.",
    },
    {
      id: "cpo-subaru-program",
      kind: "fact",
      claim:
        "Subaru Certified Pre-Owned vehicles get a 152-point safety inspection and a factory-backed 7-year/100,000-mile powertrain vehicle service agreement with a $0 deductible.",
      source: "Subaru of America, Certified Pre-Owned Vehicles",
      url: "https://www.subaru.com/vehicle-info/certified-pre-owned.html",
      asOf: "2026-12",
      status: "verified",
      checkedOn: "2026-12-01",
      checkNote:
        "\"152-point safety inspection\"; \"Factory-backed 7-year/100,000-mile powertrain vehicle service agreement, $0 deductible\". Page states no age/mileage cutoffs.",
    },
  ],
  dissent: [],
};
