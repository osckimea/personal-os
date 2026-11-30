import { redirect } from "next/navigation";

export default function Home() {
  // The proxy sends signed-out users to /login before this runs.
  redirect("/today");
}
