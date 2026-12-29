import type { Metadata } from "next";
import DaughterApp from "@/components/daughter/DaughterApp";
import "./daughter.css";

export const metadata: Metadata = { title: "부탁 뱅킹 딸 폰" };

export default function Page() {
  return <DaughterApp />;
}
