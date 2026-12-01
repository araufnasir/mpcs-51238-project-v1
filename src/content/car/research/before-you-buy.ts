import type { StepResearch } from "../../types.ts";

export const research: StepResearch = {
  step: "buy",
  facts: [
    {
      id: "ppi-cost-low",
      kind: "assumption",
      claim:
        "Cars.com, citing RepairPal, puts the low end of the typical cost of an independent pre-purchase inspection at $132.",
      value: 132,
      unit: "usd",
      source: "Cars.com, What Is a Pre-Purchase Car Inspection? (citing RepairPal)",
      url: "https://www.cars.com/articles/what-is-a-pre-purchase-car-inspection-425469/",
      asOf: "2024-10",
      status: "verified",
      checkedOn: "2026-12-01",
      checkNote:
        "Page: \"Repair Pal pegs the estimated average pre-purchase inspection cost at $132 and $200.\" Published Oct 9, 2024.",
    },
    {
      id: "ppi-cost-high",
      kind: "assumption",
      claim:
        "Cars.com, citing RepairPal, puts the high end of the typical cost of an independent pre-purchase inspection at $200.",
      value: 200,
      unit: "usd",
      source: "Cars.com, What Is a Pre-Purchase Car Inspection? (citing RepairPal)",
      url: "https://www.cars.com/articles/what-is-a-pre-purchase-car-inspection-425469/",
      asOf: "2024-10",
      status: "verified",
      checkedOn: "2026-12-01",
      checkNote:
        "Page: \"Repair Pal pegs the estimated average pre-purchase inspection cost at $132 and $200.\" Published Oct 9, 2024.",
    },
    {
      id: "ftc-no-wire-gift-card",
      kind: "fact",
      claim:
        "The FTC says scammers selling cars online want you to pay with gift cards or by wire transfer, and that if anyone tells you to pay that way, it's a scam.",
      source: "FTC Consumer Advice, Put the brakes on phony online car sales",
      url: "https://consumer.ftc.gov/consumer-alerts/2019/06/put-brakes-phony-online-car-sales",
      asOf: "2019-06",
      status: "verified",
      checkedOn: "2026-12-01",
      checkNote:
        "Page: \"If anyone tells you to pay that way, it's a scam. Every time.\"",
    },
    {
      id: "ftc-deposit-scam",
      kind: "fact",
      claim:
        "The FTC warns that scammers cloning dealership websites trick you into paying up front for a car you'll never see, and says to walk away if a dealer insists on an upfront payment by wire transfer only.",
      source:
        "FTC Consumer Advice, Scammers are spoofing car dealership websites: What you need to know",
      url: "https://consumer.ftc.gov/consumer-alerts/2026/09/scammers-are-spoofing-car-dealership-websites-what-you-need-know",
      asOf: "2026-09",
      status: "verified",
      checkedOn: "2026-12-01",
      checkNote:
        "Page: bogus dealership sites \"trick you into paying up front for a car you'll never lay hands on\"; \"walk away if the dealer insists on an upfront payment by wire transfer only.\"",
    },
    {
      id: "il-private-sale-tax",
      kind: "fact",
      claim:
        "Illinois requires a buyer who acquires a vehicle from a private party to file Form RUT-50 within 30 days; under $15,000 the tax is set by vehicle age (for example, a 2023 vehicle titled in 2026 is age 3 and owes $290), and at $15,000 or more it is a flat amount by price bracket.",
      value: 290,
      unit: "usd",
      source: "Illinois Department of Revenue, RUT-50 Private Party Vehicle Use Tax Transaction Instructions",
      url: "https://tax.illinois.gov/forms/sales/vehicleusetax/rut-50-instructions.html",
      asOf: "2026",
      status: "verified",
      checkedOn: "2026-12-01",
      checkNote:
        "Page: RUT-50 \"due within 30 days\"; Table A age = title year minus model year, 2023 vehicle titled 2026 is age 3, tax $290; Table B flat amounts from $850 at $15,000-$19,999.99.",
    },
    {
      id: "test-drive-checklist",
      kind: "fact",
      claim:
        "Kelley Blue Book's test-drive checklist says to check visibility and blind spots, listen to cabin noise with the audio off, assess acceleration and transmission shifts, check that braking is smooth without pulling or grinding, and drive on rough roads; warning lights, unusual smells or clunking sounds should be inspected by a mechanic before buying.",
      source: "Kelley Blue Book, Test-Driving a Car: A Checklist",
      url: "https://www.kbb.com/car-advice/test-driving-car-checklist/",
      asOf: "2026-06",
      status: "verified",
      checkedOn: "2026-12-01",
      checkNote:
        "Page dated 06/26/2026: \"Turn the audio system off and listen to the noise levels in the cabin\"; \"The vehicle should stop smoothly without pulling to one side, grinding, pulsing, or making unusual noises.\"",
    },
  ],
  dissent: [],
};
