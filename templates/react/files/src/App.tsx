import Welcome from "./components/Welcome";

export default function App({ title }: { title: string }) {
  return (
    <main>
      <Welcome title={title} />
    </main>
  );
}
