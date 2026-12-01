import { startCar, startFromLine } from "@/app/d/actions";
import { Landing } from "@/components/landing";
import { SubmitButton } from "@/components/submit-button";
import { cleanLine } from "@/content/landing";

export default async function Home({ searchParams }: PageProps<"/">) {
  const sp = await searchParams;
  return (
    <Landing
      lineAction={startFromLine}
      carAction={startCar}
      unsupported={sp.unsupported === "1"}
      q={typeof sp.q === "string" ? cleanLine(sp.q) : ""}
      Submit={SubmitButton}
    />
  );
}
