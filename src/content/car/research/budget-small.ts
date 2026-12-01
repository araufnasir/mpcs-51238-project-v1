import type { Fact, StepResearch } from "../../types.ts";

const TODAY = "2026-12-01";
const CHECKED = "2026-11-30";
const ok = (checkNote: string) => ({ status: "verified" as const, checkedOn: CHECKED, checkNote });

type Car = {
  id: string;
  name: string; // e.g. "Toyota Prius"
  make: string;
  model: string;
  awdGen: string;
  seatGen: string;
  seatsUrl: string;
  seatsSource: string;
  years: {
    y: number;
    cgUrl: string;
    price: number;
    priceExact: string;
    listings: number;
    cgAsOf: string;
    mpg: number;
    mpgDesc: string;
    mpgUrl: string;
    vid: number;
    vdesc: string;
    stars: number;
    complaints: number;
    recalls: number;
  }[];
};

const fe = (y: number, make: string, base: string) =>
  `https://www.fueleconomy.gov/feg/PowerSearch.do?action=noform&path=1&year1=${y}&year2=${y}&make=${make}&baseModel=${base}&srchtyp=ymm`;

const cars: Car[] = [
  {
    id: "prius",
    name: "Toyota Prius",
    make: "Toyota",
    model: "Prius",
    awdGen: "2011-2012",
    seatGen: "2011-2012",
    seatsUrl: "https://www.autopadre.com/seating-capacity/toyota-prius",
    seatsSource: "AutoPadre, Toyota Prius Seating Capacity",
    years: [
      { y: 2011, cgUrl: "https://www.cargurus.com/Cars/l-Used-2011-Toyota-Prius-c22757", price: 8344, priceExact: "$8,343.91", listings: 817, cgAsOf: TODAY, mpg: 48, mpgDesc: "1.8 L hybrid", mpgUrl: fe(2011, "Toyota", "Prius"), vid: 454, vdesc: "2011 Toyota Prius 4 DR FWD", stars: 5, complaints: 523, recalls: 6 },
      { y: 2012, cgUrl: "https://www.cargurus.com/Cars/l-Used-2012-Toyota-Prius-c23167", price: 8992, priceExact: "$8,992.04", listings: 772, cgAsOf: TODAY, mpg: 48, mpgDesc: "1.8 L hybrid", mpgUrl: fe(2012, "Toyota", "Prius"), vid: 6273, vdesc: "2012 Toyota Prius 5 HB FWD", stars: 5, complaints: 688, recalls: 6 },
    ],
  },
  {
    id: "mazda3",
    name: "Mazda Mazda3",
    make: "Mazda",
    model: "Mazda3",
    awdGen: "2012-2013",
    seatGen: "2012-2013",
    seatsUrl: "https://www.autopadre.com/seating-capacity/mazda-3",
    seatsSource: "AutoPadre, Mazda 3 Seating Capacity",
    years: [
      { y: 2012, cgUrl: "https://www.cargurus.com/Cars/l-Used-2012-Mazda-MAZDA3-c23118", price: 7028, priceExact: "$7,028.31", listings: 452, cgAsOf: TODAY, mpg: 27, mpgDesc: "2.0 L, 5-speed automatic", mpgUrl: fe(2012, "Mazda", "3"), vid: 6140, vdesc: "2012 Mazda Mazda3 4 DR FWD", stars: 4, complaints: 226, recalls: 1 },
      { y: 2013, cgUrl: "https://www.cargurus.com/Cars/l-Used-2013-Mazda-MAZDA3-c23717", price: 7074, priceExact: "$7,074.40", listings: 569, cgAsOf: TODAY, mpg: 27, mpgDesc: "2.0 L, 5-speed automatic", mpgUrl: fe(2013, "Mazda", "3"), vid: 7184, vdesc: "2013 Mazda Mazda3 4 DR FWD", stars: 4, complaints: 117, recalls: 1 },
    ],
  },
  {
    id: "fit",
    name: "Honda Fit",
    make: "Honda",
    model: "Fit",
    awdGen: "2012-2013",
    seatGen: "2012-2013",
    seatsUrl: "https://www.autopadre.com/seating-capacity/honda-fit",
    seatsSource: "AutoPadre, Honda Fit Seating Capacity",
    years: [
      { y: 2012, cgUrl: "https://www.cargurus.com/Cars/l-Used-2012-Honda-Fit-c23086", price: 8446, priceExact: "$8,445.92", listings: 248, cgAsOf: "2026-11-25", mpg: 31, mpgDesc: "1.5 L, 5-speed automatic", mpgUrl: fe(2012, "Honda", "Fit"), vid: 6093, vdesc: "2012 Honda Fit 5 HB FWD", stars: 4, complaints: 113, recalls: 11 },
      { y: 2013, cgUrl: "https://www.cargurus.com/Cars/l-Used-2013-Honda-Fit-c23545", price: 9048, priceExact: "$9,047.96", listings: 198, cgAsOf: "2026-11-25", mpg: 31, mpgDesc: "1.5 L, 5-speed automatic", mpgUrl: fe(2013, "Honda", "Fit"), vid: 7257, vdesc: "2013 Honda Fit 5 HB FWD", stars: 4, complaints: 176, recalls: 10 },
    ],
  },
  {
    id: "elantra",
    name: "Hyundai Elantra",
    make: "Hyundai",
    model: "Elantra",
    awdGen: "2013-2014",
    seatGen: "2013-2014",
    seatsUrl: "https://www.autopadre.com/seating-capacity/hyundai-elantra",
    seatsSource: "AutoPadre, Hyundai Elantra Seating Capacity",
    years: [
      { y: 2013, cgUrl: "https://www.cargurus.com/Cars/l-Used-2013-Hyundai-Elantra-c23304", price: 6685, priceExact: "$6,685.29", listings: 795, cgAsOf: TODAY, mpg: 32, mpgDesc: "1.8 L sedan, 6-speed automatic", mpgUrl: fe(2013, "Hyundai", "Elantra"), vid: 7032, vdesc: "2013 Hyundai Elantra 4 DR FWD", stars: 5, complaints: 1336, recalls: 4 },
      { y: 2014, cgUrl: "https://www.cargurus.com/Cars/l-Used-2014-Hyundai-Elantra-c24284", price: 7059, priceExact: "$7,059", listings: 887, cgAsOf: "2026-11-30", mpg: 31, mpgDesc: "1.8 L sedan, 6-speed automatic", mpgUrl: fe(2014, "Hyundai", "Elantra"), vid: 8124, vdesc: "2014 Hyundai Elantra 4 DR FWD", stars: 5, complaints: 388, recalls: 2 },
    ],
  },
];

const facts: Fact[] = [];
for (const c of cars) {
  for (const r of c.years) {
    const p = `b-${c.id}-${r.y}`;
    facts.push(
      {
        id: `${p}-price`,
        kind: "assumption",
        claim: `CarGurus lists the average used ${r.y} ${c.name} at about ${r.priceExact} across ${r.listings} listings.`,
        value: r.price,
        unit: "usd",
        source: `CarGurus, Used ${r.y} ${c.name} for Sale`,
        url: r.cgUrl,
        asOf: r.cgAsOf,
        ...ok(`Nationwide page ("Used ${r.y} ${c.name} for Sale Nationwide"). FAQ: average costs about ${r.priceExact}; ${r.listings} for sale on CarGurus (header count may differ by a few). Page's dealer-fee note is dated May 3, 2026.`),
      },
      {
        id: `${p}-mpg`,
        kind: "fact",
        claim: `EPA rates the ${r.y} ${c.name} (${r.mpgDesc}) at ${r.mpg} MPG combined.`,
        value: r.mpg,
        unit: "mpg",
        source: `EPA, fueleconomy.gov, ${r.y} ${c.name}`,
        url: r.mpgUrl,
        asOf: String(r.y),
        ...ok(`fueleconomy.gov row "${r.y} ${r.mpgDesc}" shows ${r.mpg} MPG combined${c.id === "mazda3" ? " (base 2.0 L automatic S5; the 2.0 L direct-injection 6-speed variants rate 31-32)" : ""}.`),
      },
      {
        id: `${p}-nhtsa`,
        kind: "fact",
        claim: `NHTSA gives the ${r.vdesc} an overall safety rating of ${r.stars} stars.`,
        value: r.stars,
        unit: "rating",
        source: "NHTSA, Safety Ratings API",
        url: `https://api.nhtsa.gov/SafetyRatings/VehicleId/${r.vid}`,
        asOf: TODAY,
        ...ok(`API returned VehicleDescription "${r.vdesc}", OverallRating ${r.stars}.`),
      },
      {
        id: `${p}-complaints`,
        kind: "fact",
        claim: `NHTSA has received ${r.complaints} complaints about the ${r.y} ${c.name}.`,
        value: r.complaints,
        unit: "count",
        source: "NHTSA, Complaints API",
        url: `https://api.nhtsa.gov/complaints/complaintsByVehicle?make=${c.make}&model=${c.model}&modelYear=${r.y}`,
        asOf: TODAY,
        ...ok(`Complaints API JSON "count" = ${r.complaints}.`),
      },
      {
        id: `${p}-recalls`,
        kind: "fact",
        claim: `NHTSA lists ${r.recalls} recalls for the ${r.y} ${c.name}.`,
        value: r.recalls,
        unit: "count",
        source: "NHTSA, Recalls API",
        url: `https://api.nhtsa.gov/recalls/recallsByVehicle?make=${c.make}&model=${c.model}&modelYear=${r.y}`,
        asOf: TODAY,
        ...ok(`Recalls API JSON "Count" = ${r.recalls}.`),
      },
    );
  }
  const first = c.years[0];
  facts.push(
    {
      id: `b-${c.id}-awd`,
      kind: "fact",
      claim: `NHTSA lists the ${first.vdesc} as front-wheel drive (FWD), so all-wheel drive is not standard on that version (0).`,
      value: 0,
      unit: "count",
      source: "NHTSA, Safety Ratings API",
      url: `https://api.nhtsa.gov/SafetyRatings/VehicleId/${first.vid}`,
      asOf: TODAY,
      ...ok(`corrected: claim narrowed to the one variant checked. VehicleDescription is "${first.vdesc}" (FWD); the page has no separate drive field and does not cover other model years or trims.`),
    },
    {
      id: `b-${c.id}-seats`,
      kind: "fact",
      claim: `The ${c.seatGen} ${c.name} seats 5 passengers.`,
      value: 5,
      unit: "count",
      source: c.seatsSource,
      url: c.seatsUrl,
      asOf: c.seatGen.slice(0, 4),
      ...ok(`Third-party source (AutoPadre, not the manufacturer). Page states "seating capacity is 5 passengers" for each model year in ${c.seatGen}.`),
    },
  );
}

facts.push(
  {
    id: "mazda3-reliability",
    kind: "assumption",
    claim: "RepairPal gives the Mazda3 a Reliability Rating of 4.0 out of 5.0 (Above Average).",
    value: 4,
    unit: "rating",
    source: "RepairPal, Mazda Mazda3 Reliability",
    url: "https://www.repairpal.com/reliability/mazda/mazda3",
    asOf: TODAY,
    ...ok('Page: "The Mazda 3 Reliability Rating is 4.0 out of 5.0", labelled Above Average.'),
  },
  {
    id: "fit-reliability",
    kind: "assumption",
    claim: "RepairPal gives the Honda Fit a Reliability Rating of 4.5 out of 5.0.",
    value: 4.5,
    unit: "rating",
    source: "RepairPal, Honda Fit Reliability",
    url: "https://www.repairpal.com/reliability/honda/fit",
    asOf: TODAY,
    ...ok('Page: "The Honda Fit Reliability Rating is 4.5 out of 5.0" (labelled Excellent).'),
  },
);

export const research: StepResearch = { step: "which", facts, dissent: [] };
