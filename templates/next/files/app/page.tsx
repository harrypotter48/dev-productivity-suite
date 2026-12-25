import Welcome from "../src/components/Welcome";
import { env } from "../src/config/env";

export default function Home() {
  return (
    <main className="p-8">
      <Welcome title={env.appName} />
    </main>
  );
}
