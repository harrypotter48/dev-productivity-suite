import { env } from "../../../config/env";
import Welcome from "../../components/Welcome";

export default function HomePage() {
  return (
    <main className="p-8">
      <Welcome title={env.appName} />
    </main>
  );
}
